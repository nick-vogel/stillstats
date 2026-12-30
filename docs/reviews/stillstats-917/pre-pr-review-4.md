# Pre-PR review: stillstats#917 Recheck of pre-PR review 3 fixes

**Branch:** `stillstats-917-hover-card` vs `origin/main` (merge-base `ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb`, `Merge pull request #912 from nick-vogel/stillstats-866-chart-line`)
**Reviewed at:** HEAD `209c184b23474b5a468cca5b07e939fe1c4abb9d` (`stillstats#917 Format the third review doc`), clean tree at start (0 uncommitted files, 0 untracked files)
**Recheck scope:** Fixes for `docs/reviews/stillstats-917/pre-pr-review-3.md` (added in `9045eae503c6c3fbbbd164e43e8af2cdcacdee6b`, `stillstats#917 pre-PR review 3`) matching `pre-PR review 3 finding` in `9045eae5..HEAD`: 1 commit, `a982e704082cc5692f3b3101ecb46e292a7df21b` (`stillstats#917 pre-PR review 3 finding 1: the top-of-window test passed with the card moved down`), touching 1 file (`apps/extension/src/surfaces/chart-line.test.ts`, +2 / -2). Matches Review 3's remediation closure table. (Post-doc commits `68789f930ac4bcb89604855a1e503d2355863412` and `209c184b23474b5a468cca5b07e939fe1c4abb9d` touched only `docs/reviews/stillstats-917/pre-pr-review-3.md`.)
**Reviewed against:** `docs/reviews/stillstats-917/pre-pr-review-3.md` (`--recheck`)
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                            | Method                                                                                                                                                                                                                                   | Result                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recheck surface and post-doc commits                             | `git log --reverse --format='%H %s' 9045eae5..HEAD --grep "pre-PR review 3 finding"`, `git show a982e704`, `git show --stat 68789f93 209c184b`                                                                                           | 1 fix commit (`a982e704`, `apps/extension/src/surfaces/chart-line.test.ts`, +2 / -2), matching Review 3's closure table; `68789f93` and `209c184b` touched only `pre-pr-review-3.md`                                                      |
| Finding 1 targeted test on HEAD                                  | `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts -t "stays at the top of the window"`                                                                                                                                | Passed (3/3: `dot at 113`, `dot at 98`, `dot at 91`)                                                                                                                                                                                      |
| Finding 1 mutation checks against `render.ts:498`                | Temp Vitest harness (`mktemp -d`, Vite `resolveId` override of `apps/extension/src/surfaces/render.ts`) with HEAD's `chart-line.test.ts`                                                                                                 | All 3 mutations fail red: dropping `room &&` fails 3/3 (`expected 30 to be 10`); dropping clamp (`room && -added`) fails 1/3 (`dot at 113`, `expected 5 to be 10`); zeroing lift (`0px`) fails 1/3 (`dot at 113`, `expected 25 to be 10`) |
| Parent (`a982e704^`) vs HEAD comparison                          | Temp Vitest harness (`mktemp -d`, `git show a982e704^:apps/extension/src/surfaces/chart-line.test.ts`) against HEAD `render.ts` and against `render.ts` without `room &&`                                                                | Parent test passed 36/36 on HEAD code and stayed green (3/3) when `room &&` was dropped; HEAD test passes 36/36 on HEAD code and fails 3/3 when `room &&` is dropped                                                                      |
| Full `chart-line.test.ts` and extension unit test suite          | `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts` and `pnpm exec vitest run apps/extension/`                                                                                                                         | Passed (36/36 in `chart-line.test.ts`; 40 files, 1,334/1,334 tests in `apps/extension/`)                                                                                                                                                  |
| Typecheck, lint, test-limits, and private-terms                  | `pnpm --filter @creator-analytics/extension typecheck`, `pnpm exec biome check apps/extension/src/surfaces/chart-line.test.ts`, `node lint/test-limits.mjs`, `pnpm check:private --range 9045eae503c6c3fbbbd164e43e8af2cdcacdee6b..HEAD` | Passed (0 type errors, 0 Biome diagnostics, 0 test-limits failures, 0 private-terms violations)                                                                                                                                           |
| Full `$BASE` worktree checkout and live Studio Chrome hand check | Not run                                                                                                                                                                                                                                  | `git worktree add` stays out of non-Claude runs (parent comparison ran via `git show` into `mktemp -d`); live Studio Chrome check (carried forward from Reviews 1 and 3) remains required before enabling `release_studio_chart_line`     |

**Overall:** Commit `a982e704` cleanly closes Finding 1 (MEDIUM) from `pre-pr-review-3.md` by tightening the top-of-window hover card test in `apps/extension/src/surfaces/chart-line.test.ts:508-515` from `.toBeGreaterThanOrEqual(10)` to `.toBe(10)` and renaming it to `'stays at the top of the window, dot at %i'`. Execution against mutated copies of `render.ts:498` confirms the fixed test now goes red whenever `room &&` is removed (3/3 fail, `expected 30 to be 10`), the top clamp is removed (1/3 fails, `expected 5 to be 10`), or the lift is zeroed (1/3 fails, `expected 25 to be 10`). Zero regressions were introduced across `chart-line.test.ts` and the full extension suite, and the branch is ready to open a PR.

## Approach decisions

- **Hover-card vertical placement (`stillstats#917`, carried forward from Review 3):** Studio reuses `ytcp-hover-card-view-model` with the previous day's row still attached and clears `.aplos-hovercard-content` (detaching `lift`) each time it places the card. `keepHoverRow` treats `ours?.lift.isConnected && ours.body === card?.body` as the same placement, measures `placed` _before_ removing the old row when Studio re-placed the card, and offsets `lift.style.marginTop` by `room && -Math.min(added, room)` so the card stays 10 px above the dot across row/no-row transitions while remaining unmoved when clamped at `hoverCardTop` (`10px`).
- **Top-of-window test (`stillstats#917`, carried forward from Review 3):** A card clamped at the window's top is asserted at exactly `hoverCardTop` (`toBe(10)`), never as a lower bound, matching the exact assertions in the neighbouring `gap()` tests.

## Prior-review closure

Of the 3 findings in `docs/reviews/stillstats-917/pre-pr-review-3.md`:

- **Fully fixed (1 of 1 targeted):** Finding 1 (MEDIUM) is closed by `a982e704082cc5692f3b3101ecb46e292a7df21b` (`stillstats#917 pre-PR review 3 finding 1: the top-of-window test passed with the card moved down`).
- **Partially fixed:** 0.
- **Untouched / deferred (2 LOW):** Finding 2 (LOW, mid-hover `viewsChartLine.draw()` redraw) and Finding 3 (LOW, Comment hygiene at `chart-line.test.ts:476`) were intentionally deferred below MEDIUM per Review 3's closure table, alongside the open LOW follow-ups from `pre-pr-review-1.md` and `pre-pr-review-2.md`.

Finding 1 (MEDIUM) from `pre-pr-review-3.md` is closed, and commit `a982e704` introduced no regressions.

## Confirmed Issues

None.

## Needs Further Investigation

- **Carried forward from Reviews 1 and 3 (not introduced by `a982e704`):** Live Studio Chrome hand check (light/dark themes, positive `+20px` `lift` CSS on processed-to-unprocessed hover transitions, window-top placement at 100% and 125% zoom for `placed.top` around `10px`, and 365-day guide-line snapping) remains required before enabling `release_studio_chart_line`.

## Reviewed and Dismissed

- **Finding 1 closure (`apps/extension/src/surfaces/chart-line.test.ts:508-515`)** - Verified closed: `a982e704` matches Review 3's recommended diff verbatim, passes 3/3 on HEAD, and fails red on all three `render.ts:498` mutations (dropping `room &&`, dropping the top clamp, and zeroing the lift).
- **Post-doc commits `68789f93` and `209c184b`** - Cleared: both touched only `docs/reviews/stillstats-917/pre-pr-review-3.md` (appending the remediation closure table and formatting the markdown).

## Minor / nits

None.

## Test quality

Tests modified in `a982e704`: 1 `test.each` block (3 cases: `dot at 113`, `98`, `91`) in `apps/extension/src/surfaces/chart-line.test.ts:508-515` · removal tests: 0 · tautology shapes found: 0. Against `882a5e19`'s `render.ts` + `hover-card.ts`, all 3 cases still pass because `882a5e19` never applied positive `margin-top` offsets on unprocessed days; the tightened `.toBe(10)` assertion directly pins the `room &&` guard introduced in `530f090c` (3/3 fail red when `room &&` is removed) as well as the top clamp and partial lift at `dotTop = 113`.

## Before opening the PR

- **CI readiness:** `pnpm exec vitest run apps/extension/` (40 files, 1,334/1,334 tests), `pnpm --filter @creator-analytics/extension typecheck`, `pnpm exec biome check apps/extension/src/surfaces/chart-line.test.ts`, `node lint/test-limits.mjs`, and `pnpm check:private --range 9045eae503c6c3fbbbd164e43e8af2cdcacdee6b..HEAD` all pass on HEAD `209c184b`.
- **Commit hygiene:** Clean working tree at start; commit `docs/reviews/stillstats-917/pre-pr-review-4.md` with `stillstats#917 pre-PR review 4`.
- **Likely reviewer asks:** Track the deferred LOW follow-ups from Reviews 1 to 3 as follow-up tickets if desired, and complete the live Studio Chrome hand check before enabling `release_studio_chart_line`.

## Verdict

**Ready to open PR** (with previously deferred LOW items from Reviews 1 to 3 as optional follow-ups, and the live Studio Chrome hand check required before enabling `release_studio_chart_line`). **0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW** confirmed findings in this re-check: Finding 1 (MEDIUM) from `pre-pr-review-3.md` is closed and no regressions were introduced.
