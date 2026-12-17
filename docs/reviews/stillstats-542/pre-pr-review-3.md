# Pre-PR review: stillstats#542 test servers bind one loopback address (adversarial)

**Branch:** `stillstats-542-test-loopback` vs `origin/main` (merge-base `7ee811cd`, "Merge pull request #549 from nick-vogel/stillstats-94-deletion-copy")
**Reviewed at:** HEAD `834086de` (stillstats#542 code review 1: require EADDRINUSE in the loopback collision tests), 0 files with uncommitted changes outside `docs/reviews/`, 8 files total, +111 / −13
**Reviewed against:** nick-vogel/stillstats#542 (its "Fix" and "Done when"), the goal stated by the asking session (no test server reachable or shadowable by another listener, every URL names 127.0.0.1, each collision test goes red on its own when its helper regresses), `.claude/rules/testing.md`, `.claude/rules/youtube-test-limits.md`, global `tests-can-go-red`
**Date:** 2026-12-17
**Reviewer:** Claude Opus 5.5 (high), adversarial pass

## What was verified and how

| Check                                                                                                                                | Method                                                                                                                                                                                      | Result                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the touched suites on the branch head (macOS)                                                                                 | `pnpm exec vitest run apps/api/test/start-api.test.ts apps/api/src/notification-email.test.ts packages/event-relay/src/index.test.ts apps/web/src/api.test.ts apps/api/src/sign-in.test.ts` | 5 files, 75 tests passed                                                                                                                                       |
| Setup: nothing private in the commits                                                                                                | `pnpm check:private --range origin/main..HEAD` (with the list)                                                                                                                              | exit 0                                                                                                                                                         |
| Setup: PR #556 CI at the time of the pass                                                                                            | `gh pr checks 556`                                                                                                                                                                          | test shards 1 to 4 pass; "Production flag values" fails and "Lint, type check and test" was pending; not investigated, outside this pass                       |
| Attack 1: regressed helper binds vs a held 127.0.0.1:P, macOS                                                                        | `node docs/reviews/stillstats-542/repro/collision-bind.mjs` part 1                                                                                                                          | held: dual-stack, `localhost`, `0.0.0.0` and `::` binds all succeed beside the bystander, so each collision test goes red                                      |
| Attack 2: the same binds on Linux (CI's platform)                                                                                    | the same script in `docker run node:26` with IPv6 on, `bindv6only=0`                                                                                                                        | **broke**: dual-stack, `0.0.0.0` and `::` binds get `EADDRINUSE`, which is exactly what the collision tests require, so they stay green (finding 1)            |
| Attack 3: the real OpenPanel collision test on Linux with its helper's bind mutated                                                  | `sh docs/reviews/stillstats-542/repro/linux-mutation.sh`                                                                                                                                    | **broke**: all three mutants (`listen(port)`, `listen(port, "0.0.0.0")`, `listen(port, "::")`) pass the test; exit 1 (finding 1)                               |
| Attack 4: helper ignores the supplied port, Linux                                                                                    | real OpenPanel test with `listen(0, '127.0.0.1')` in a Docker copy                                                                                                                          | held: red, "promise resolved instead of rejecting"                                                                                                             |
| Attack 5: shadowing on macOS: another process binds P (dual-stack, `0.0.0.0`, `::`, `::1`, `localhost`) after ours holds 127.0.0.1:P | `collision-bind.mjs` part 2                                                                                                                                                                 | held: every intruder binds, and `http://127.0.0.1:P` is answered by ours every time                                                                            |
| Attack 6: the same shadowing attempts on Linux                                                                                       | `collision-bind.mjs` part 2 in Docker                                                                                                                                                       | held: wildcard intruders get `EADDRINUSE`, `::1` intruders bind, and 127.0.0.1:P is answered by ours                                                           |
| Attack 7: flake under parallel load                                                                                                  | 4 rounds of 3 concurrent `vitest run` of the four touched test files (12 runs) on macOS                                                                                                     | held: 12 of 12 runs, 38 of 38 tests each                                                                                                                       |
| Fix check for finding 1                                                                                                              | OpenPanel helper building `apiUrl` from `server.address().address`, in a Docker copy                                                                                                        | intact bind: 12 of 12 pass; dual-stack mutant: red (the whole file, the URL no longer resolves); `0.0.0.0` mutant: red, `expected '0.0.0.0' to be '127.0.0.1'` |

**Overall:** The binds hold: nothing on either platform can shadow a 127.0.0.1-bound test server, every URL the branch's helpers hand out names 127.0.0.1, and the collision tests are stable under concurrent runs. The guard does not hold on CI. On Linux a dual-stack or wildcard bind on a held 127.0.0.1 port already fails with `EADDRINUSE`, so all three collision tests stay green when the bind regresses, and the "binds 127.0.0.1" hostname assertions read a string literal the helper writes, not the bind. One MEDIUM, which blocks the merge.

## Confirmed Issues

### 1. On Linux CI, no test goes red when a helper's bind regresses off 127.0.0.1 (MEDIUM)

- **Location:** `packages/event-relay/test/testing.ts:68`, `apps/api/test/fake-cloudflare-email.ts:64`, `apps/api/test/start-api.ts:203`, and the claim in `apps/api/test/start-api.test.ts:1-6`
- **Attribution:** introduced. The three collision tests and the hostname assertions are new on this branch (`dffecfd7` "stillstats#542 Bind test servers to 127.0.0.1 instead of dual-stack localhost", tightened to `EADDRINUSE` in `834086de`); `git show 7ee811cd:apps/api/test/start-api.test.ts` does not exist. The literal-host URL shape predates the branch (`git show 7ee811cd:packages/event-relay/test/testing.ts` has `` `http://localhost:${...port}` ``), and the branch swaps its literal and then asserts on it.
- **Real-world trigger:** someone drops `'127.0.0.1'` from one of these binds (a refactor to a shared server helper, a copy of `serve({ port })` from `apps/api/src/server.ts`) and keeps the URL literal. CI (`.github/workflows/ci.yml:38`, `ubuntu-latest`) stays green, and the Tailscale collision this issue fixed is back for every Mac run. A macOS run of `pnpm test` does catch it, so the gap closes only when that local run happens before merge. No user path, since this is test coverage; MEDIUM per `tautology-audit.md` (a claim of coverage the branch does not have) and the global `tests-can-go-red`.

**Evidence**

```ts
// packages/event-relay/test/testing.ts:65-68
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const fake: FakeOpenPanel = {
    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
// packages/event-relay/src/index.test.ts:147,161
  expect(new URL(openPanel.apiUrl).hostname).toBe('127.0.0.1')
  await expect(startFakeOpenPanel({ port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
```
The hostname assertion reads back the literal the helper wrote, so it holds whatever the bind is. The collision assertion holds on Linux for any bind that covers 127.0.0.1.

**Failure mode:** `collision-bind.mjs` on Linux: with 127.0.0.1:P held, `listen(P)` (what `serve({ port })` does, `@hono/node-server` dist line 1373 passes `options.hostname` straight to `server.listen`), `listen(P, '0.0.0.0')` and `listen(P, '::')` each fail with `EADDRINUSE`, the outcome every collision test requires. `linux-mutation.sh` runs the real OpenPanel test against those three mutated helpers on Linux: all three pass. The start-api pair has the same shape: its collision test needs `EADDRINUSE`, and its origin test (`start-api.test.ts:36`) asserts the hostname of the `origin` literal at `start-api.ts:203`. That pair was not run on Linux (it needs the Postgres testcontainer); the conclusion follows from the same `serve` to `listen` path, read, not executed. The `localhost` mutant and the ignore-the-port mutant are caught on Linux too; only off-loopback binds slip.

**Recommended fix:** build each URL from the address the server actually bound, so the existing hostname assertions observe the bind on any platform:

```diff
--- packages/event-relay/test/testing.ts
   server.listen(port, '127.0.0.1')
   await once(server, 'listening')
+  const bound = server.address() as AddressInfo
   const fake: FakeOpenPanel = {
-    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
+    apiUrl: `http://${bound.family === 'IPv6' ? `[${bound.address}]` : bound.address}:${bound.port}`,
```
```diff
--- apps/api/test/fake-cloudflare-email.ts
   server.listen(port, '127.0.0.1')
   await once(server, 'listening')
+  const bound = server.address() as AddressInfo
   const fake: FakeCloudflareEmail = {
-    apiRoot: `http://127.0.0.1:${(server.address() as AddressInfo).port}/client/v4`,
+    apiRoot: `http://${bound.family === 'IPv6' ? `[${bound.address}]` : bound.address}:${bound.port}/client/v4`,
```
```diff
--- apps/api/test/start-api.ts
   onTestFinished(() => {
     server.close()
   })
-  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
+  const bound = server.address() as AddressInfo
+  const origin = `http://${bound.family === 'IPv6' ? `[${bound.address}]` : bound.address}:${bound.port}`
```
```diff
--- apps/api/test/start-api.test.ts
 // Limits: startApi starts the fake Google server beside the API, so these tests cannot show
 // Google's real sign-in, consent screen or quota; the human step is Nick signing in on the
-// deployed product and loading /app/. On Linux with default IPV6_V6ONLY=0 a dual-stack bind on a
-// held 127.0.0.1 port already fails with EADDRINUSE, whereas on macOS it coexists instead of
-// failing; both the collision test and the 127.0.0.1 origin test guard against regressing to
-// dual-stack localhost binds.
+// deployed product and loading /app/. On Linux a dual-stack or wildcard bind on a held 127.0.0.1
+// port also fails with EADDRINUSE, so there the collision test catches only a helper that ignores
+// the port; the origin test, which reads the address the server bound, catches any bind off
+// 127.0.0.1 on both platforms.
```
With an IPv6 bind the URL host is `[::]` or `[::1]`, so the assertion fails as `expected '[::]' to be '127.0.0.1'` rather than with an invalid URL. Verified: the bracketed form parses (`new URL('http://[::]:5').hostname === '[::]'`), and the unbracketed variant of this fix already turns the dual-stack and `0.0.0.0` mutants red on Linux (table, "Fix check").

**Remediation brief**

- **Design intent:** each test server binds 127.0.0.1 only, and every client reaches it through the URL its helper returns. That URL must be derived from `server.address()` so that a test asserting its hostname is a real check on the bind, on Linux and macOS alike. The collision tests stay: they are the guard that the helper honours the supplied port, and on macOS a second guard on the bind.
- **Full surface:** `packages/event-relay/test/testing.ts:68`; `apps/api/test/fake-cloudflare-email.ts:64`; `apps/api/test/start-api.ts:203`; the comment `apps/api/test/start-api.test.ts:1-6`. The assertions that become real checks are `packages/event-relay/src/index.test.ts:147`, `apps/api/src/notification-email.test.ts:183`, `apps/api/test/start-api.test.ts:36`; they need no edit.
- **Must preserve:** every URL string is byte-identical when the bind is 127.0.0.1 (`http://127.0.0.1:<port>` plus the `/client/v4` suffix for Cloudflare), since `startApi` passes `origin` to `createTestAuth` as Better Auth's `baseURL` and every API suite fetches through it; the `// Limits:` header's first sentence and human step (`youtube-test-limits`); `onTestFinished(() => server.close())` registered after `listening` in `start-api.ts`; the `EADDRINUSE` collision tests unchanged. Suites that pin it: `apps/api` (all of it goes through `startApi`), `packages/event-relay/src/index.test.ts`, `apps/api/src/notification-email.test.ts`.
- **Do not touch:** `apps/web/src/api.test.ts:15` and `scripts/benchmark-first-data.ts:282`: their servers bind 127.0.0.1 correctly and nothing asserts on their URL, so deriving there changes nothing observable (see dismissal "web api.test.ts serving()"). `packages/fake-google/src/index.ts:918` has the same literal-host shape but is not on this branch's surface.
- **Proof:** `sh docs/reviews/stillstats-542/repro/linux-mutation.sh` from the repo root (needs Docker). Now: three `GREEN (mutant undetected)` lines, exit 1. After the fix: three `red (mutant caught)` lines, exit 0. It copies the working tree's `packages/event-relay/test/testing.ts` and `src/index.test.ts` over HEAD in a `mktemp -d` folder, so it checks the fix before it is committed. Then `pnpm test` on macOS, green.

## Reviewed and Dismissed

- held: macOS regressed binds (`collision-bind.mjs` part 1): dual-stack, `localhost`, `0.0.0.0` and `::` all bind beside a 127.0.0.1 bystander, so every collision test goes red on a Mac.
- held: ignore-the-port mutant on Linux: the real OpenPanel collision test goes red ("promise resolved instead of rejecting").
- held: shadowing on macOS (`collision-bind.mjs` part 2): an intruder process on dual-stack, `0.0.0.0`, `::`, `::1` or `localhost` binds P, and `http://127.0.0.1:P` still reaches ours.
- held: shadowing on Linux: wildcard intruders get `EADDRINUSE`, `::1` intruders bind, and 127.0.0.1:P reaches ours.
- held: parallel flake: 12 runs in 3-way concurrency, 38 of 38 each; the bystander holds P for the whole test, so no other worker's port-0 bind can take it.
- cleared: missed servers: every `listen(`/`serve(` under `apps`, `packages`, `scripts` binds 127.0.0.1 (`fake-google/src/index.ts:918`, `fake-stripe/src/index.ts:1144`, `reporter/src/traces.test.ts:28`, `reporter/test/testing.ts:38`, `risc-configuration.test.ts:16,34,60`, `site/test/screenshot/stub-api.ts:1449`, `benchmark-first-data.ts:95,279`), the Vite dev servers in `site/test/site.test.ts:1129` and `web/test/web.test.ts:559` pass `host: '127.0.0.1'`, and `apps/api/src/server.ts:82` is production, never started by the default suite.
- cleared: remaining `localhost` URLs: `createTestAuth`'s default `baseURL` (`start-api.ts:72`, used bare only by `sign-in.test.ts:606`, where Google is closed and nothing is fetched at it), the `localhost:3000` CLI targets in `cold-cache-walk.test.ts` and `perf-pull.test.ts` (URL parsing only), the extension and Vite proxy configs, and the `new URL(input, 'http://localhost')` bases in the web app's in-process fake fetch: none reaches a test server over the network.
- cleared: `startApi` on `EADDRINUSE` (`start-api.ts:189-200`): `once(server, 'listening')` rejects with the error, fake Google is already closed by its `onTestFinished`, and `server.close` is registered only after a successful listen.
- cleared: the fakes' first instance in each combined test is never closed by the test: both helpers register `onTestFinished(() => fake.close())` (`fake-cloudflare-email.ts:78`, `testing.ts:91`).
- cleared: web `api.test.ts` `serving()` has no guard test of its own: its bind and URL live inline in the test file with no other callers, so there is no helper to regress separately.
- cleared: `scripts/benchmark-first-data.ts`: its API now binds 127.0.0.1, its origin was already 127.0.0.1, and its fake YouTube server binds 127.0.0.1; no `localhost` remains in the file.
- not run: Postgres from `@testcontainers/postgresql` (`packages/database/test/global-setup.ts:4`) is reached at the container's host, typically `localhost`, on a Docker-published wildcard port, which could in principle coexist with another process's 127.0.0.1 listener on macOS. Outside the five servers this issue names, pre-existing, and a wrong endpoint would fail the Postgres handshake loudly rather than return a wrong answer; reproducing it needs control of Docker's host-port choice, which the budget did not cover.

## Verdict

One proven break: finding 1, MEDIUM, a merge blocker. The binds themselves hold on both platforms; what fails is the claim that the tests guard them, which holds on macOS and not on Linux CI. Fix by deriving each helper's URL from the bound address and correcting the `start-api.test.ts` header, then rerun `linux-mutation.sh` to exit 0.
