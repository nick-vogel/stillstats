# Pre-PR review: stillstats-private-terms-wrap Find a private term when a wrap or extra white space parts its words (re-check of review 1)

**Branch:** `stillstats-private-terms-wrap` vs `origin/main` (merge-base `bde24505b1f414b5457923c206d1929836e402b7`, Merge pull request #664 from nick-vogel/stillstats-663-stale-comments-dead-code)
**Reviewed at:** HEAD `490133d706457a7e5c7dd65de654f9863ef10b67` (`stillstats-private-terms-wrap pre-PR review 1 remediation`) + 0 files with uncommitted changes, 0 untracked files at start, 4 files total, +605 / −37 vs merge-base
**Delta under review:** re-check of `docs/reviews/stillstats-private-terms-wrap/pre-pr-review-1.md` (added in `f721daad0153064a8a517ea95a0b63feaa654314`, `stillstats-private-terms-wrap pre-PR review 1`). The fix commits after it whose subject holds `pre-PR review 1 finding` are:

- `7dff6c57a3e8f0bdf0d93eb6cb749c16ebc1df24` `stillstats-private-terms-wrap pre-PR review 1 finding 1: Let only a hyphen inside a word end a line` (2 files, +34 / −2: `scripts/check-private-terms.mjs`, `scripts/check-private-terms.test.mjs`)

The closure table in `pre-pr-review-1.md` names `7dff6c57` for Finding 1 (MEDIUM), matching the commit list. Commit `490133d706457a7e5c7dd65de654f9863ef10b67` updates only `docs/reviews/stillstats-private-terms-wrap/pre-pr-review-1.md` (+18 lines) with the remediation table and approach decision, carrying no code to re-check.

**Reviewed against:** `docs/reviews/stillstats-private-terms-wrap/pre-pr-review-1.md` Finding 1, its remediation brief, and its Approach decisions; `.claude/rules/public-repository.md`
**Date:** 2026-12-23
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass (re-check)

## What was verified and how

| Check                                                                 | Method                                                                                                                                                                                                                                                                                                                                 | Result                                                                                                                                                                   |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Finding 1 closed: preserved repro at HEAD                             | `node docs/reviews/stillstats-private-terms-wrap/repro/trailing-and-spaced-hyphen.mjs`                                                                                                                                                                                                                                                 | Passed (3/3 `PASS`, exit `0`).                                                                                                                                           |
| Finding 1 closed: preserved repro at fix parent (`7dff6c57^`)         | Extracted `git show 7dff6c57^:scripts/check-private-terms.mjs` into `mktemp -d` and ran the same repro against it                                                                                                                                                                                                                      | Confirmed red on parent (3/3 `FAIL`, exit `1`; `2152.9ms` on 40,000 spaces).                                                                                             |
| Finding 1 closed: new regression tests                                | `pnpm vitest run --config vitest.tooling.config.ts scripts/check-private-terms.test.mjs -t hyphen`                                                                                                                                                                                                                                     | Passed (2/2 new tests in `scripts/check-private-terms.test.mjs:306-336`).                                                                                                |
| Finding 1 closed: remaining trigger variants and linear timing        | Scratch Node harness in `mktemp -d` comparing `7dff6c57^` vs HEAD across quoted/comment/list prefixes after trailing hyphens (`acme-`, `word:beta-`), leading-hyphen bullets (`-gamma`), spaced-hyphen blank lines (`foo- bar`, `foo - bar`), and 100,000 trailing spaces                                                              | 8/8 edge cases proved fixed (parent differed, HEAD exact); 100,000-space scans took `0.40ms` (`foo - bar`), `0.41ms` (`foo- bar`), and `0.06ms` (`acme-`).               |
| Regression check: parent (`7dff6c57^`) vs HEAD on preserved behaviour | Scratch Node harness in `mktemp -d` comparing `compileTerms` + `findTerms` match spans on `7dff6c57^` vs HEAD across 32 cases (internal hyphens, multi-hyphen wraps, escaped regex characters adjacent to hyphens, surrogate-pair terms, single-break spaced hyphens, `word:` boundaries, double hyphens, non-hyphen multi-word terms) | 32/32 byte-for-byte identical outputs, 0 divergences.                                                                                                                    |
| Tooling test suite                                                    | `pnpm test:tooling` (`vitest run --config vitest.tooling.config.ts scripts lint`)                                                                                                                                                                                                                                                      | Passed (10 files, 271 tests, including all 109 in `scripts/check-private-terms.test.mjs`).                                                                               |
| Lint                                                                  | `pnpm lint` and targeted `pnpm exec biome check scripts/check-private-terms.mjs scripts/check-private-terms.test.mjs`                                                                                                                                                                                                                  | Passed (0 errors; 0 warnings on changed files; 88 pre-existing warnings and 2 infos in untouched files).                                                                 |
| Typecheck                                                             | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                                                                                 | Passed across all 19 workspace packages.                                                                                                                                 |
| Public-repo guard                                                     | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                | Passed both with the local private terms list.                                                                                                                           |
| Full `pnpm test` (Postgres/RLS) and `pnpm test:browser`               | Not run                                                                                                                                                                                                                                                                                                                                | Fix touches only `scripts/check-private-terms.mjs` and `scripts/check-private-terms.test.mjs`; no app, database, or UI code changed, and infrastructure was not started. |

**Overall:** Finding 1 (MEDIUM) from `pre-pr-review-1.md` is closed by `7dff6c57`. The fix restricts hyphen line-break expansion in `compileTerms` to internal hyphens (`/(?<=.)-(?=.)/gu`), matching the review's remediation brief and Approach decisions. The preserved repro fails 3/3 on `7dff6c57^` and passes 3/3 at HEAD, both new regression tests and the full 271-test tooling suite pass, and a 32-case differential run against `7dff6c57^` confirms zero regressions on internal-hyphen, escaped-character, surrogate-pair, and single-break spaced-hyphen matching.

## Prior-review closure

- **Fully fixed (1 of 1):** Finding 1 (MEDIUM, `scripts/check-private-terms.mjs:91`) closed by `7dff6c57a3e8f0bdf0d93eb6cb749c16ebc1df24`.
- **Partially fixed:** 0.
- **Untouched:** 0.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Finding 1 closure (`scripts/check-private-terms.mjs:91`):** Held. Restricting replacement to `escapeRegExp(each).replace(/(?<=.)-(?=.)/gu, \`-(?:\${BREAK})?\`)` stops trailing hyphens (`acme-`, `word:beta-`) from swallowing the next line's break and prefix, stops spaced-hyphen terms (`foo - bar`, `foo- bar`) from matching across blank lines or backtracking quadratically (`0.40ms`–`0.41ms` at 100k spaces), and stops leading hyphens (`-gamma`) from matching bare Markdown bullets (`-\ngamma`). Proved by the preserved repro (red on `7dff6c57^`, green on HEAD) and an 8-case scratch closure check.
- **Regressions across internal-hyphen, escaped-punctuation, surrogate-pair, and spaced-hyphen terms (`scripts/check-private-terms.mjs:91`):** Held. `term.split(/\s+/u)` strips all line terminators before `each` is processed, so `.` with `/u` matches every remaining code point including surrogate pairs; differential execution against `7dff6c57^` returned 32/32 identical match spans across `retired-host-01`, `retired-.host`, `retired.-host`, `a(b)-c[d]`, `🎉-foo`, `foo-🎉`, `foo - bar`, `foo- bar`, `foo -bar`, `a-b-`, `-a-b`, `a--b`, and `word:` terms.
- **Reworded comment (`scripts/check-private-terms.mjs:68`):** Cleared. Changed "A hyphen in a term may end a line too." to "A hyphen inside a word may end a line too.", accurately matching the updated rule with no em-dashes or dead wording.
- **Closure-record commit (`490133d706457a7e5c7dd65de654f9863ef10b67`):** Cleared. Modifies only `docs/reviews/stillstats-private-terms-wrap/pre-pr-review-1.md`, carrying no code or test changes.

## Minor / nits

None.

## Test quality

- **Tests added in `7dff6c57`:** 2 test cases in `scripts/check-private-terms.test.mjs:306-336` covering trailing-hyphen `--range` non-attribution on added indented lines and deleted middle lines (`acme-`, `word:beta-`), single-break matching vs blank-line non-matching for spaced hyphens (`foo - bar`, `foo- bar`), leading-hyphen bullet non-matching (`-gamma`), and linear-time CLI execution on 300,000 spaces (`timeout: 4_000`).
- **Behavioural verification:** Both tests run real `check` / `checkCli` invocations against scratch git repositories and stdin, pass at HEAD (`pnpm vitest run --config vitest.tooling.config.ts scripts/check-private-terms.test.mjs -t hyphen`), and test the exact failures confirmed red on `7dff6c57^`.

## Before opening the PR

- **CI readiness:** `pnpm test:tooling` (10 files, 271 tests), `pnpm lint` (0 errors, 0 warnings on changed files), `pnpm typecheck` (19/19 workspace packages), and `pnpm check:private` (tree and `--range origin/main..HEAD`) all pass at HEAD.
- **Commit hygiene:** Working tree was clean at HEAD `490133d7` before writing this review doc; commit `docs/reviews/stillstats-private-terms-wrap/pre-pr-review-2.md` with subject `stillstats-private-terms-wrap pre-PR review 2` when ready.
- **Likely reviewer asks:** None remaining.

## Verdict

**Ready to open a PR.** Review 1's Finding 1 (MEDIUM) is closed by `7dff6c57`, proved by the preserved repro, new regression tests, and parent-vs-HEAD verification, with zero regressions and no remaining findings.
