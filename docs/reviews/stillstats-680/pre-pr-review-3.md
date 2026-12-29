# Pre-PR review: stillstats#680 Save the Year report as a PDF (re-check of review 1)

**Branch:** `stillstats-680-year-report-pdf` vs `origin/main` (merge-base `e7aa953f95391e242ce5214ec41248e8ec52de2f`, "Merge pull request #686 from nick-vogel/stillstats-679-year-report-checklist")
**Reviewed at:** HEAD `fcf74774f96d693abbbc7309252feff25480959e` (stillstats#680 pre-PR review 1 remediation) + 0 files with uncommitted changes, 18 files total on the branch, +1317 / −35
**Re-checked doc:** `docs/reviews/stillstats-680/pre-pr-review-1.md`
**Delta under review:** one fix commit, `98ca25f8` (stillstats#680 pre-PR review 1 finding 1: The walk's print step passed with a dark sheet, no selected bar, a cut channel name, or five metrics on two sheets), 1 file, +22 / −12. The closure table names the same commit.
**Reviewed against:** finding 1 of review 1, its brief, and the acceptance criteria of stillstats#680
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, one reader, re-check only

## What was verified and how

"Parent" is `98ca25f8^`, which is `79f5bf5a` (stillstats#680 pre-PR review 2). Each walk run is the walk's two stillstats#680 steps in a throwaway worktree, with one print rule broken.

| Check                                    | Method                                                                                          | Result                                                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| The five breaks at HEAD                  | `repro/walk-catches.sh` with `bar-gone`, `dark-page`, `dark-cards`, `five-cards` and `name-cut` | 5 of 5 turn the walk red, each on the check meant for it                                                       |
| The same five at the parent              | A scratch copy of the script that takes a commit                                                | 5 of 5 leave the walk green, so the red comes from the fix                                                     |
| The page as it stands, at HEAD           | `walk-catches.sh none`                                                                          | Green                                                                                                          |
| The control, at HEAD                     | `walk-catches.sh bars-plain`                                                                    | Red, on the ink comparison                                                                                     |
| A break the white start could newly hide | The other years' bars made transparent, fill and border, at the parent and at HEAD              | Red on both sides                                                                                              |
| The brief against the diff               | Every item under Must preserve read in the changed code                                         | All kept                                                                                                       |
| Other users of the changed code          | Search for `yearSheetChecked`, `greyOf`, `fillsOf` and `barsOf` in the walk                     | One caller, the print step. No use of the old name is left                                                     |
| Types                                    | `pnpm --filter ./apps/site typecheck`                                                           | Pass                                                                                                           |
| Lint                                     | `biome check` on the changed file                                                               | Exit 0, 4 warnings, none on a line the fix changed                                                             |
| Private terms                            | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                | Pass                                                                                                           |
| Not run                                  | The walk's other steps                                                                          | The fix changes only the print step and its one helper                                                         |
| Not run                                  | `pnpm test`, `test:tooling` and `test:evals`                                                    | The fix changes no file they run. The remediation records `pnpm test` and `test:tooling` passing at `98ca25f8` |

Local runs used Node 26.3.0, while the repository pins 24.

**Overall:** Finding 1 is closed, and its fix broke nothing found by this re-check.

## Prior-review closure

| Finding of review 1 | Verdict                                                                        |
| ------------------- | ------------------------------------------------------------------------------ |
| 1 (MEDIUM)          | Closed by `98ca25f8`, proved by running each break on both sides of the commit |
| 2, 3, 4, 5 (LOW)    | Not worked, as the closure table says, so not re-checked. They stay open       |

1 of 1 fixed findings is closed. 0 are partly closed.

## Confirmed Issues

None.

## Reviewed and Dismissed

- Painting white before each colour could hide a break the parent caught by accident: at the parent, a transparent bar of another year read as the selected bar's dark fill, and the grey comparison failed. At HEAD that comparison passes, but the walk still goes red, because `yearReportChecked` reports each such year as "not marked as the others are". Run on both sides with `@media print { tr:not(.year-selected) .year-bar { background: transparent; border-color: transparent; } }`.

## Test quality

The fix adds no test file. It strengthens one walk step, and each new check was seen red on its break and green on the page as it stands.

## Verdict

**The gate of review 1 is met.** Finding 1 was the only one that blocked the PR. Findings 2 to 5 of review 1 are LOW and can ship as follow-ups.
