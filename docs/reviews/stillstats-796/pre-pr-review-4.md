# Pre-PR review: stillstats#796 Remove unneeded lines in thumbnail-preview re-check (adversarial)

**Branch:** `stillstats-796-thumbnail-lines` vs `origin/main` (merge-base `be51c9ed`, `Merge pull request #786 from nick-vogel/stillstats-785-shard-flag-values`)
**Reviewed at:** HEAD `344c834b` (`stillstats#796 record what the review 3 fixes changed`), working tree clean (0 uncommitted files, 0 untracked files at start), 24 files total vs merge-base (+881 / −1,527)
**Delta under review:** Re-check of [pre-pr-review-3.md](pre-pr-review-3.md) (added at `37b6a742`, `stillstats#796 pre-PR review 3, adversarial pass`). Running `git log --reverse --format='%H %s' 37b6a742..HEAD --grep "pre-PR review 3 finding"` returns two commits, matching the closure table in `pre-pr-review-3.md`:

- `8d166eaf` (`stillstats#796 pre-PR review 3 finding 1: no test caught the New badge or the conversion surviving a fresh load`): `packages/thumbnail-preview/test/slot-state.test.ts` (+8 / −0)
- `ddf4041e` (`stillstats#796 pre-PR review 3 finding 2: no test caught the New badge toggle undoing a chosen Format`): `packages/thumbnail-preview/test/slot-state.test.ts` (+1 / −0)

**Reviewed against:** [pre-pr-review-3.md](pre-pr-review-3.md) (findings 1 and 2, remediation briefs, and closure table), `packages/thumbnail-preview/src/slot-state.ts`, `packages/thumbnail-preview/test/slot-state.test.ts`, and both preserved repros under `docs/reviews/stillstats-796/repro/`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                       | Method                                                                                                                                                                                                     | Result                                                                                                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope, commits, and production diff                         | Checked `git log` since `37b6a742`, `git cat-file -t` on all cited SHAs, and `git diff 37b6a742..HEAD -- packages/thumbnail-preview/src/`                                                                  | passed (2 fix commits match the closure table; `344c834b` updates only `pre-pr-review-3.md`; 0 production lines changed)                       |
| Finding 1 preserved repro on HEAD                           | `node docs/reviews/stillstats-796/repro/slot-state-non-persistence.mjs`                                                                                                                                    | held (`PASS: slot-state.test.ts caught both newBadge and conversion persistence mutants`)                                                      |
| Finding 2 preserved repro on HEAD                           | `node docs/reviews/stillstats-796/repro/slot-state-new-badge-mode-source.mjs`                                                                                                                              | held (`PASS: test/slot-state.test.ts caught new-badge-selected overwriting modeSource`)                                                        |
| Finding 1 parent vs HEAD comparison (`8d166eaf^` vs `HEAD`) | Ran `slot-state.test.ts` from `git show 8d166eaf^:...` and `HEAD` in `mktemp -d` against clean `slot-state.ts` and against `newBadge` and `conversion` persistence mutants (full file and isolated tests)  | held (clean passed 53/53 on both sides; `newBadge` full/isolated and `conversion` isolated mutants passed on `8d166eaf^` and failed on `HEAD`) |
| Finding 2 parent vs HEAD comparison (`ddf4041e^` vs `HEAD`) | Ran `slot-state.test.ts` from `git show ddf4041e^:...` and `HEAD` in `mktemp -d` against clean `slot-state.ts` and against `new-badge-selected` resetting `modeSource: 'detected'` and `mode: 'landscape'` | held (clean passed 53/53 on both sides; both reset mutants passed on `ddf4041e^` and failed on `HEAD`)                                         |
| Changed test file and package unit suite                    | `pnpm exec vitest run packages/thumbnail-preview/test/slot-state.test.ts` and `pnpm exec vitest run packages/thumbnail-preview/test/`                                                                      | passed (1 file, 53 tests; 12 files, 150 tests)                                                                                                 |
| Repo lint and test-limits check                             | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                 | passed (exit 0, 0 errors across 2,042 files)                                                                                                   |
| Full workspace typecheck                                    | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                     | passed (exit 0, 19/19 workspace projects)                                                                                                      |
| Public repository private-terms check                       | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                             | passed (exit 0)                                                                                                                                |

**Overall:** Both MEDIUM findings from `pre-pr-review-3.md` are closed and proved by execution, with zero regressions. Each fresh-load test now dispatches a non-default choice before checking a fresh `initialToolState()`, so both `newBadge` and `conversion` persistence mutants fail on their own regardless of test order, and `changes the toggle and NOTHING else on new-badge-selected` now starts from a creator-selected `mode: 'shorts'` (`modeSource: 'selected'`), catching any toggle regression that resets Format or `modeSource`. Production code in `packages/thumbnail-preview/src/` is untouched, and the package suite, lint, typecheck, and private-terms check are all green.

## Prior-review closure

2 of 2 prior findings from [pre-pr-review-3.md](pre-pr-review-3.md) are fully closed; 0 partially fixed; 0 untouched.

| Prior finding                                                                                                            | Status                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM). Weakened `slot-state.test.ts` tests no longer catch `newBadge` or `conversion` persisting across fresh loads | **Closed** by `8d166eaf`: `packages/thumbnail-preview/test/slot-state.test.ts:905-912` and `923-927` dispatch `conversion-selected: 'red'` and `new-badge-selected: 'hide'` before asserting a fresh `initialToolState()` returns `'luminance'` and `'show'`. Both persistence mutants survived on `8d166eaf^` and fail on `HEAD`.                                                     |
| 2 (MEDIUM). Removing the reverse-direction `new-badge-selected` check left `modeSource: 'selected'` uncovered            | **Closed** by `ddf4041e`: `packages/thumbnail-preview/test/slot-state.test.ts:932` dispatches `mode-selected: 'shorts'` before snapshotting `before`, so `exceptNewBadge` verifies `mode` and `modeSource: 'selected'` stay intact on both `hide` and restored `show`. Both `modeSource: 'detected'` and `mode: 'landscape'` reset mutants survived on `ddf4041e^` and fail on `HEAD`. |

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1 (`8d166eaf`; `packages/thumbnail-preview/test/slot-state.test.ts:905-912, 923-927`) — preserved repro `docs/reviews/stillstats-796/repro/slot-state-non-persistence.mjs` passed on `HEAD`, isolated and full-file `newBadge` and `conversion` persistence mutants survived on parent `8d166eaf^` and failed on `HEAD`, and all 53 tests pass on clean `slot-state.ts`.
- held: Finding 2 (`ddf4041e`; `packages/thumbnail-preview/test/slot-state.test.ts:932`) — preserved repro `docs/reviews/stillstats-796/repro/slot-state-new-badge-mode-source.mjs` passed on `HEAD`, both `modeSource: 'detected'` and `mode: 'landscape'` reset mutants survived on parent `ddf4041e^` and failed on `HEAD`, and all 53 tests pass on clean `slot-state.ts`.
- held: No regression across changed package or repo checks — `packages/thumbnail-preview/src/` had 0 changed lines since `37b6a742`, all 150 tests across 12 files in `packages/thumbnail-preview/test/` passed, and `pnpm lint`, `pnpm typecheck`, and `pnpm check:private --range origin/main..HEAD` exited 0.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW in this re-check. No merge blocker remains from review 3.
