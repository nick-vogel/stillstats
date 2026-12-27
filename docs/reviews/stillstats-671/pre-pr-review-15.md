# Pre-PR review: stillstats#671 record a test's subscription at the time it runs (adversarial re-check)

**Branch:** `stillstats-671-dated-test` vs `origin/main` (merge-base `0ad498028328b7fad46d2e83e362bf0c11852f65`, `Merge pull request #774 from nick-vogel/stillstats-671-unknown-user-alerts-only`)
**Reviewed at:** HEAD `3ae989b3762e4fd6d29429286569f57ebd6fe5d6` (`stillstats#671 record what each finding's fix changed`) + 0 files with uncommitted changes, 4 files total, +228 / −1
**Delta under review:** Re-check of [pre-pr-review-14.md](pre-pr-review-14.md) (added at `0926784b599bb71c365917c42290064bb4528908`, `stillstats#671 pre-PR review 14`). The fix-commit list from `git log --reverse --format='%H %s' 0926784b..HEAD --grep "pre-PR review 14 finding"` differs from the closure table in `pre-pr-review-14.md` because Finding 1's formatting fix was committed inside `0926784b` (the commit that added `pre-pr-review-14.md`) rather than in a follow-up commit matching the grep pattern:

- `a76eb64c213a34c6097f6e456193a7c71fbbdb70` (`stillstats#671 pre-PR review 14 finding 2: the test followed the machine's clock`, matched by grep and closure table): 1 file changed (`packages/database/test/account-cancellations.test.ts`), +6 / −7
- `0926784b599bb71c365917c42290064bb4528908` (`stillstats#671 pre-PR review 14`, listed in closure table for Finding 1): formatted `docs/reviews/stillstats-671/pre-pr-review-13.md` (+3 / −3) alongside adding `pre-pr-review-14.md` and its repro
- `3ae989b3762e4fd6d29429286569f57ebd6fe5d6` (`stillstats#671 record what each finding's fix changed`): appended the formatted closure table and approach decision to `docs/reviews/stillstats-671/pre-pr-review-14.md`

**Reviewed against:** `docs/reviews/stillstats-671/pre-pr-review-14.md` (Findings 1 and 2 remediation briefs, closure table, Approach decisions, and preserved repro `docs/reviews/stillstats-671/repro/account-cancellations-clock-step-back.mjs`), `packages/database/test/harness.ts`, and `packages/database/test/seed.ts`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial re-check

## What was verified and how

| Check                                                           | Method                                                                                                                                                                                                 | Result                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Finding 1 repro: Biome check on `0926784b^` vs HEAD             | Ran `pnpm exec biome check` on `git show 0926784b^:docs/reviews/stillstats-671/pre-pr-review-13.md` in `mktemp -d`, then on HEAD's `pre-pr-review-13.md`, `pre-pr-review-14.md`, repro, and test file. | Failed on `0926784b^` (`7e74720f`, exit 1 on lines 66-68); **Passed on HEAD** (0/4).    |
| Finding 1 gate: full `pnpm lint` on HEAD                        | Ran `pnpm lint` (`biome check . && node lint/test-limits.mjs`) on HEAD `3ae989b3`.                                                                                                                     | **Passed** (exit 0 across 1,984 files, 0 errors).                                       |
| Finding 2 repro: backward clock step on `a76eb64c^` vs HEAD     | Ran `NODE_OPTIONS='--import ./docs/reviews/stillstats-671/repro/account-cancellations-clock-step-back.mjs' pnpm exec vitest run` on `a76eb64c^` in `mktemp -d` and on HEAD (`-t` and full file).       | Failed on `a76eb64c^` (`0926784b`, line 73); **Passed on HEAD** (1/1 targeted, 5/5).    |
| Regression check: wall-clock suite on HEAD                      | Ran `pnpm exec vitest run packages/database/test/account-cancellations.test.ts` on HEAD `3ae989b3`.                                                                                                    | **Passed** (5/5 tests).                                                                 |
| Regression check: shifted clocks (+45d, +400d, `2020-01-01`)    | Ran full `packages/database/test/account-cancellations.test.ts` on HEAD with `Date` shifted +45 days, +400 days, and frozen at `2020-01-01T00:00:00.000Z` via `mktemp -d` preload script.              | **Passed** (5/5 tests under all three clock configurations).                            |
| Regression check: callers, typecheck, and private-terms check   | Ran `git grep -n subscriptionOf`, `pnpm typecheck`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD` on HEAD `3ae989b3`.                                                       | **Passed** (2 file-local callers match 1-arg signature; 19/19 packages typecheck; ok).  |
| Regression check: `clock.set` isolation and `seedChannel` clock | Traced `packages/database/test/harness.ts:66-85,173` and `packages/database/test/seed.ts:36-141` against `packages/database/test/account-cancellations.test.ts:40-48,67-75,166-188`.                   | **Cleared** (per-test `TestClock` fixture; `seedChannel` reads `scope.now` everywhere). |

**Overall:** Both findings from `pre-pr-review-14.md` are closed and proved by execution on HEAD `3ae989b3`. Formatting `docs/reviews/stillstats-671/pre-pr-review-13.md` in `0926784b` (and keeping `pre-pr-review-14.md` formatted in `3ae989b3`) restores a green `pnpm lint`, and pinning `clock.set(pendedAt)` in `a76eb64c` passes the preserved backward-clock-step repro while keeping all five tests in `packages/database/test/account-cancellations.test.ts` green across wall-clock, past, and future clocks. No regressions were found.

## Prior-review closure

Two fixed, zero partial, zero untouched, matching `pre-pr-review-14.md`'s closure table.

| Prior finding                                                                                    | Verdict                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM). `pnpm lint` fails CI on `docs/reviews/stillstats-671/pre-pr-review-13.md`            | **Closed** by `0926784b` (and preserved by `3ae989b3`): `biome check` failed on `0926784b^` (`7e74720f`) and passes on HEAD; full `pnpm lint` exits 0 with all sections and rows in `pre-pr-review-13.md` intact. |
| 2 (LOW). Unpinned wall clock in `never pends a subscription a user holds` fails on backward step | **Closed** by `a76eb64c`: preserved repro `repro/account-cancellations-clock-step-back.mjs` failed on `a76eb64c^` (`0926784b`) at line 73 and passes on HEAD (targeted and full file).                            |

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1 Biome proof on `0926784b^` vs HEAD (`docs/reviews/stillstats-671/pre-pr-review-13.md:66-68` failed `biome check` on `7e74720f` and passed on HEAD; `git show 0926784b -- docs/reviews/stillstats-671/pre-pr-review-13.md` only aligned table whitespace; full `pnpm lint` exited 0 on HEAD including `pre-pr-review-14.md` from `3ae989b3`).
- held: Finding 2 preserved repro (`docs/reviews/stillstats-671/repro/account-cancellations-clock-step-back.mjs`) failed `never pends a subscription a user holds` at line 73 (`expected true to be false`) on `a76eb64c^` (`0926784b`) and passed on HEAD (both targeted 1/1 and full file 5/5).
- held: Shifted-clock regression checks on HEAD (`packages/database/test/account-cancellations.test.ts` passed 5/5 on wall clock, +45 days, +400 days, and frozen `2020-01-01T00:00:00.000Z`), confirming that reverting `subscriptionOf` to `eventCreated: pendedAt` while pinning `clock.set(pendedAt)` in `never pends a subscription a user holds` (matching `clock = () => pendedAt` at line 168) introduces no wall-clock regression.
- held: `pnpm typecheck` (19/19 workspace packages), `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD` all exited 0 on HEAD.
- cleared: `packages/database/test/account-cancellations.test.ts:40,71,174`, `subscriptionOf` is file-local (confirmed with `git grep -n subscriptionOf`) and both call sites pass `(subscription)` under clocks pinned to `pendedAt` (`clock.set(pendedAt)` at line 68; `const clock = () => pendedAt` at line 168).
- cleared: `packages/database/test/harness.ts:66-85,173` and `packages/database/test/seed.ts:36-141`, `clock` is a per-test fixture created fresh by `testClock()` for each test so `clock.set(pendedAt)` cannot leak to sibling tests, and `seedChannel` stamps `user_subscriptions.updated_at` and all other timestamps from `scope.now`.

## Verdict

**No proven break (ready to merge).** Both findings from `pre-pr-review-14.md` (1 MEDIUM, 1 LOW) are closed and proved by execution, and no regressions were introduced.
