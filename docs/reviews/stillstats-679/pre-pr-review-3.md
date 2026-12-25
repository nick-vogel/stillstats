# Pre-PR review: stillstats#679 Choose the Year report's metrics (re-check of review 1)

**Branch:** `stillstats-679-year-report-checklist` vs `origin/main` (merge-base `6085947137a7fdb993f7d92fd005c93ef4e2283b`, "Merge pull request #685 from nick-vogel/stillstats-677-year-report-page")
**Reviewed at:** HEAD `10ae85a7e8db03c0223988eea28883350e16476b` (stillstats#679 pre-PR review 1 remediation) + 0 files with uncommitted changes, 27 files total, +3117 / −149
**Delta under review:** a re-check of `docs/reviews/stillstats-679/pre-pr-review-1.md` (added in `6f83eec8`, stillstats#679 pre-PR review 1). Its three fix commits, which match its closure table:

- `f503aacd` stillstats#679 pre-PR review 1 finding 1: The Metrics field lost keyboard focus when the window crossed the size that swaps panel and sheet
- `b3518808` stillstats#679 pre-PR review 1 finding 2: Both average cards showed a false fall for a year with no views
- `069d080b` stillstats#679 pre-PR review 1 finding 3: Stated rules of the metrics checklist and its saves had no test that could fail

**Reviewed against:** findings 1, 2 and 3 of that doc and their briefs. Findings 4, 5 and 6 were deferred, so they are out of scope, as is review 2.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6, one reader, re-check

"The parent" of a fix is the commit before it, exported to a temporary folder. Local runs used Node 26.3.0, while the repository pins 24.

## What was verified and how

| Check                                      | Method                                                                                                                                                                        | Result                                                                                                                    |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Finding 1: the preserved repro             | `metrics-field-focus` at HEAD                                                                                                                                                 | 2 of 2 pass                                                                                                               |
| Finding 1: in Chrome, against the stub API | 1440x900 to 720x450 and back, on HEAD and on the parent of `f503aacd`, with the checklist closed, open, and open after a tick, and the sheet opened again before the way back | HEAD: focus on the Metrics button after all 6 crossings. Parent: on the page's body after all 6                           |
| Finding 1: focus elsewhere                 | The same crossings with focus on the Year select, and with nothing focused                                                                                                    | Unmoved, the same on both sides                                                                                           |
| Finding 2: the preserved repro             | `averages-with-no-views` at HEAD                                                                                                                                              | 2 of 2 pass                                                                                                               |
| Finding 2: every card before and after     | `yearCardsOf` at HEAD and at the parent of `b3518808`, over 1,056 combinations of metric, year and totals                                                                     | 992 the same. The other 64 are all an average card of a year with no views, and only their change line differs, now empty |
| Fixes 1 and 2: their new tests             | HEAD's two test files on the code of the parent of `f503aacd`                                                                                                                 | Exactly 4 red: the two crossing tests and the two averages                                                                |
| Finding 3: the seven rules of its table    | Each broken alone in a scratch copy                                                                                                                                           | 7 of 7 turn a test red                                                                                                    |
| Finding 3: the walk's card rows            | The Year report walk steps with the four-card rule cut to one card                                                                                                            | Red at 4 and 7 metrics at 1280px, and at no other count                                                                   |
| Finding 1's guard                          | A refocus on every crossing, in a scratch copy                                                                                                                                | Red, on the Year select test alone                                                                                        |
| Types, lint, private terms                 | `pnpm typecheck`, `pnpm lint`, `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                               | Pass (94 warnings, 2 infos, as in review 1)                                                                               |
| Full suite                                 | Two parallel shards                                                                                                                                                           | 323 files, 8,288 passed, 1 expected fail                                                                                  |
| Full browser walk                          | A copy of HEAD, whose build step calls Vite directly                                                                                                                          | First run: 1 of 319 steps red, investigation A. Second run: all 319 pass, as they do on the parent of `f503aacd`          |
| CI on PR #686 at this HEAD                 | `gh pr checks 686`                                                                                                                                                            | Every check that ran passed                                                                                               |
| Not run                                    | `test:tooling` and `test:evals` locally                                                                                                                                       | Green in CI                                                                                                               |

**Overall:** All three findings are closed, and no fix broke anything that worked. Nothing needs a further fix before the merge.

## Prior-review closure

| Finding of review 1                            | Verdict                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| 1 (MEDIUM), focus lost at the crossing         | Closed                                                                   |
| 2 (MEDIUM), a false fall on both average cards | Closed                                                                   |
| 3 (MEDIUM), rules with no test that can fail   | Closed                                                                   |
| 4, 5 and 6 (LOW)                               | Deferred, not checked for closure. The repro tests of 4 and 5 still fail |

## Approach decisions

The decisions of review 1 stand, and all three fixes follow them. This re-check adds none.

## Confirmed Issues

None.

## Needs Further Investigation

### A. One browser walk step failed once, on a screen the fixes do not touch

"state: the rate charts hold their places in Running total as the numbers land at 375px" failed in the first full walk at HEAD. Under quarter, the charts and the numbers table landed 26.4px below their held places. That walk shared the machine with the full suite. The step then passed in the second full walk at HEAD, in both runs of the step alone at HEAD that started (in a third, Chrome never opened its DevTools port), and in all four runs on the parent of `f503aacd`.

The step reads the channel summary, and the fixes change only `apps/web/src/YearMetrics.tsx`, `apps/web/src/year-report.ts`, two test files and the walk's Year report step. A likely reason, not measured: timing under load. To settle it, run the step many times at `origin/main` with the suite running beside it. A failure there shows it is older than this branch.

## Reviewed and Dismissed

- With no views in either year, both average cards now show an empty change line where they showed an en dash. This follows the brief: a year with no figure of its own has nothing to compare, and `apps/web/src/channel-summary.ts` does the same.
- "Unavailable" goes from the change line of these two cards when the year has no views and the year before was refused. The brief declares it intended. The row of the year before still says it.

## Test quality

The fixes add 9 cases: 3 for finding 1, 2 for finding 2 and 4 for finding 3, which also extends two tests that were there and the walk's step. The cases of findings 1 and 2 are red without their fixes, except the Year select case, which guards the fix and is red when the fix is too broad. Those of finding 3 each turn red with their rule broken.

## Before opening the PR

PR #686 is open already. Commit this doc, and run `pnpm check:private` before the push.

## Verdict

**Ready to merge as far as review 1 goes.** Its three gating findings are closed with no regression. Findings 4, 5 and 6 stay open as the follow-ups that doc allows.
