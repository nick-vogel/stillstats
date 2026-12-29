# Pre-PR review: stillstats#542 test servers bind one loopback address (adversarial)

**Branch:** `stillstats-542-test-loopback` vs `origin/main` (merge-base `7ee811cd`, "Merge pull request #549 from nick-vogel/stillstats-94-deletion-copy")
**Reviewed at:** HEAD `1cff8303` (stillstats#542 break-branch: derive test server URLs from the bound address), 0 files with uncommitted changes outside `docs/reviews/`, 8 files total, +115 / −13
**Delta under review:** `834086de..1cff8303` (4 files, +11 / −7), the fix for finding 1 of `pre-pr-review-3.md`, with the whole branch since the merge-base as context
**Reviewed against:** nick-vogel/stillstats#542 ("Fix" and "Done when"), finding 1 of `pre-pr-review-3.md` (attack pass 1), `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, global `comments-must-be-load-bearing` and `tests-can-go-red`
**Date:** 2026-12-17
**Reviewer:** Claude Opus 5.5 (high), adversarial pass 2

> **Note, added after the review:** `repro/mutation-matrix.sh`, which this pass ran, is not kept in the repository. Its database reset dropped every non-system role and every `creator_analytics_test*` database, and the review of a fix for that showed it could still reach a Postgres other than its own sidecar. The rows below are the record of the runs at `1cff8303`; to repeat them, mutate each helper's `listen` call by hand and run its guard tests.

## What was verified and how

| Check                                                                                       | Method                                                                                                                                                                   | Result                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Setup: full suite on the branch head (macOS, Node 26.3.0)                                   | `pnpm test`                                                                                                                                                              | 293 files, 8023 passed and 1 expected fail, exit 0                                                                                                                                                                                         |
| Setup: nothing private in the commits                                                       | `pnpm check:private --range origin/main..HEAD` (with the list present)                                                                                                   | exit 0                                                                                                                                                                                                                                     |
| Setup: lint and types                                                                       | `pnpm exec biome check` on the 4 delta files; `pnpm typecheck`                                                                                                           | clean; clean                                                                                                                                                                                                                               |
| Attack 1: pass 1's MEDIUM repro on Linux                                                    | `sh docs/reviews/stillstats-542/repro/linux-mutation.sh` (node:26, OpenPanel only)                                                                                       | held: all three mutants (`listen(port)`, `"0.0.0.0"`, `"::"`) red, exit 0                                                                                                                                                                  |
| Attack 2: every off-127.0.0.1 bind, all three helpers, Linux                                | `sh docs/reviews/stillstats-542/repro/mutation-matrix.sh linux` (node:24 as `.node-version`, Linux 6.10, IPv6 on, Postgres 18 sidecar through `TEST_DATABASE_ADMIN_URL`) | held: 15 of 15 mutants red (dual-stack, `0.0.0.0`, `::`, `::1`, `127.0.0.2` on each helper), exit 0                                                                                                                                        |
| Attack 3: the test API's pair on Linux with Postgres (pass 1 could not run it)              | same run, `start-api.test.ts` rows                                                                                                                                       | held: each off-127.0.0.1 mutant fails the origin test, as `expected '[::]' to be '127.0.0.1'` and so on                                                                                                                                    |
| Attack 4: control, pre-fix literal origin with a dual-stack test API, Linux                 | same run, last row                                                                                                                                                       | the pre-fix shape stays green (2 of 2 passed): the start-api half of the pass 1 MEDIUM was real, and the fix is what closes it                                                                                                             |
| Attack 5: the same matrix on macOS (Darwin 25.6, APFS clone, testcontainers)                | `sh docs/reviews/stillstats-542/repro/mutation-matrix.sh macos`                                                                                                          | held: 15 of 15 mutants red, exit 0; control red (the collision test catches it there)                                                                                                                                                      |
| Attack 6: IPv6 bracketing                                                                   | `::` and `::1` mutants in attacks 2 and 5; a plain script probing `server.address()` shapes                                                                              | held: `[::]` and `[::1]` parse, fetch works at `http://[::1]:P`, and each assertion fails cleanly rather than with an invalid URL                                                                                                          |
| Attack 7: `server.address()` returning a string, `null`, a zone ID, a v4-mapped address     | plain script in a `mktemp -d` folder (deleted)                                                                                                                           | held: string (Unix socket) throws `TypeError: Invalid URL`; `null` throws reading `family`; `fe80::1%lo0` throws `Invalid URL`; `::ffff:127.0.0.1` gives hostname `[::ffff:7f00:1]`. Every shape fails loudly, none yields a 127.0.0.1 URL |
| Attack 8: callers that relied on the old URL text                                           | baseline rows of attacks 2 and 5; the full suite                                                                                                                         | held: a 127.0.0.1 bind yields `http://127.0.0.1:<port>` byte for byte (address `127.0.0.1`, family `IPv4`), and every `startApi` suite passes on its `origin`                                                                              |
| Attack 9: an ignored port on the test API                                                   | `mutation-matrix.sh` row "test API ignores the supplied port", both platforms                                                                                            | held: the collision test goes red ("promise resolved ... instead of rejecting")                                                                                                                                                            |
| Attack 10: does the `start-api.test.ts` header state what each test guards on each platform | `mutation-matrix.sh` rows "its collision test alone", both platforms                                                                                                     | **broke** on one word: on Linux the collision test also catches a `127.0.0.2` bind, which the header says it does not (finding 1)                                                                                                          |

**Overall:** Pass 1's MEDIUM is closed on both platforms. On Linux every off-127.0.0.1 bind on any of the three helpers now turns its guard test red through the hostname assertion, which reads the address the server bound, and the test API pair, which pass 1 could not run, is confirmed by execution with a Postgres sidecar. The new URL expression is byte-identical for the real bind and fails loudly for every odd `server.address()` shape. One LOW: the header's Linux sentence says the collision test catches "only" an ignored port or a `::1` bind, and a run shows it also catches a bind to another single IPv4 address.

## Confirmed Issues

### 1. The start-api header understates what the collision test catches on Linux (LOW)

- **Location:** `apps/api/test/start-api.test.ts:5-6`
- **Attribution:** introduced by `1cff8303` ("stillstats#542 break-branch: derive test server URLs from the bound address"); `git log -S'catches only an ignored' 7ee811cd..HEAD` names only that commit.
- **Real-world trigger:** a reader of the header trusts "only" and concludes a bind to another single address slips past the collision test on CI. No user path and no wrong test result, so LOW (`comments-must-be-load-bearing`: a comment that does not match the behaviour beside it).

**Evidence**

```ts
// Linux those binds also fail with EADDRINUSE, so there the collision test catches only an ignored
// port (or a ::1 bind). The origin test reads the address the server bound, so it catches any bind
```

**Failure mode:** `mutation-matrix.sh linux`, row "test API hostname '127.0.0.2'" then "its collision test alone": the collision test fails with `promise resolved "{ ... }" instead of rejecting`, because on Linux a bind to one specific address other than 127.0.0.1 coexists with a held 127.0.0.1 port. What the collision test misses on Linux is exactly the dual-stack and wildcard binds (rows `(none: dual-stack)`, `0.0.0.0`, `::`: green). The macOS sentence and the origin-test sentence hold (all rows red on macOS; every origin test red on both).

**Recommended fix**

```diff
--- apps/api/test/start-api.test.ts
 // deployed product and loading /app/. On macOS, a dual-stack or wildcard bind coexists with a held
 // 127.0.0.1 port, so the collision test catches both an ignored port and an off-127.0.0.1 bind; on
-// Linux those binds also fail with EADDRINUSE, so there the collision test catches only an ignored
-// port (or a ::1 bind). The origin test reads the address the server bound, so it catches any bind
-// off 127.0.0.1 on both platforms.
+// Linux those binds also fail with EADDRINUSE, so there the collision test catches an ignored port
+// and a bind to one other address (::1, 127.0.0.2), but not a dual-stack or wildcard bind. The
+// origin test reads the address the server bound, so it catches any bind off 127.0.0.1 on both
+// platforms.
```

**Remediation brief**

- **Design intent:** the header states, per platform, what each of the two tests guards, so a reader knows the origin test is the one that holds the bind to 127.0.0.1 on Linux CI. The Linux gap of the collision test is wildcard and dual-stack binds, nothing wider.
- **Full surface:** `apps/api/test/start-api.test.ts:5-7` only. The other two guard tests (`apps/api/src/notification-email.test.ts:181`, `packages/event-relay/src/index.test.ts:145`) carry no platform comment and need none, since each combines both assertions in one test.
- **Must preserve:** the `// Limits:` first sentence and the human step (`youtube-test-limits`), the macOS sentence, and the origin-test sentence, all verified by the matrix. No code changes.
- **Do not touch:** the three helpers' URL expressions (attacks 6 to 8 held).
- **Proof:** `sh docs/reviews/stillstats-542/repro/mutation-matrix.sh linux` from the repo root (needs Docker): the "its collision test alone" rows must match the new text, green for dual-stack, `0.0.0.0` and `::`, red for `::1`, `127.0.0.2` and the ignored port. It reads HEAD through `git archive`, so commit the comment first. Then `pnpm test`.

## Reviewed and Dismissed

- held: pass 1's `linux-mutation.sh`, rerun at `1cff8303`: three `red (mutant caught)` lines, exit 0.
- held: Linux mutation matrix over all three helpers (`mutation-matrix.sh linux`): 15 of 15 mutants red, exit 0, baselines 2/21/12 passed.
- held: the test API pair on Linux with Postgres: every off-127.0.0.1 mutant red through the origin test; the pre-fix control stays green, so the start-api half of the old MEDIUM was real and is now closed.
- held: macOS mutation matrix (`mutation-matrix.sh macos`): 15 of 15 red, exit 0; `127.0.0.2` fails there with `EADDRNOTAVAIL`, still red.
- held: IPv6 bracketing: `[::]`, `[::1]` parse and fetch, and assertion messages name the bracketed host.
- held: `server.address()` as a string, `null`, a zone-ID or v4-mapped address: each throws or yields a non-127.0.0.1 host, never a false pass (plain script, deleted).
- held: callers relying on the old URL text: byte-identical string for a 127.0.0.1 bind; full suite 293 files green, including every `startApi` suite and Better Auth `baseURL` at `start-api.ts:240,277`.
- held: an ignored port on the test API: collision test red on both platforms.
- cleared: `bound.family` as a number: Node 18.0 to 18.3 returned `4`/`6`, but `package.json` engines require Node `>=24.22.1 <25`, where it is the string `'IPv4'`/`'IPv6'` (baseline rows, Node 24.22.3).
- cleared: a race between `listening` and `server.address()`: `start-api.ts:199-203`, `fake-cloudflare-email.ts:61-63`, `testing.ts:65-67` read the address synchronously after `await once(server, 'listening')`, and nothing closes the server in between.
- cleared: a failed listen: `once(server, 'listening')` rejects with the `listen` error before `server.address()` runs, unchanged from `834086de`.

## Verdict

No MEDIUM or higher break. Pass 1's MEDIUM is closed on Linux and macOS, proven by execution for all three helpers. One LOW follow-up (finding 1, the word "only" in the Linux sentence of the `start-api.test.ts` header), which does not block the merge.
