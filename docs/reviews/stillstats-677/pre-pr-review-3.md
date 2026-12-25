# Pre-PR review: stillstats#677 The Year report page (re-check of review 1)

**Branch:** `stillstats-677-year-report-page` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, "Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag")
**Reviewed at:** HEAD `a3491587d2b09b19e8d9a62c080c2ca50a1d8e26` (stillstats#677 pre-PR reviews 1 and 2 remediation) + 0 files with uncommitted changes, 54 files total, +3892 / −74
**Delta under review:** a re-check of `docs/reviews/stillstats-677/pre-pr-review-1.md` (added in `b2e88694`, stillstats#677 pre-PR review 1). Its fix commits, which match its closure table:

- `77f393ba` stillstats#677 pre-PR review 1 finding 2: Rules of the Year report page and its read had no test
- `9fe499f4` stillstats#677 pre-PR review 1 finding 1: The sidebar's last row fell below the shortest window that shows it
- `e3153df0` stillstats#677 pre-PR review 1 finding 1: The walk's minimum height step did not check its Year report row

**Reviewed against:** findings 1 and 2 of that doc and their briefs. Out of scope: `d6ea0905`, which fixes review 2's finding, and review 1's findings 3, 4 and 5, which were deferred.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6, one reader, re-check

Local runs used Node 26.3.0, while the repository pins 24. Every change to the code was made in scratch copies outside the repository.

## What was verified and how

| Check                                        | Method                                                                                                    | Result                                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Finding 1: the walk's step at HEAD           | "state: sidebar column at its minimum height", run alone                                                  | Pass at 736px                                                                                                 |
| Finding 1: the same step on the parent       | HEAD's step on `sidebar-column.ts` and `app.css` from `9fe499f4^`                                         | Red: `{"bottom":729.15625,"height":704}`                                                                      |
| Finding 1: the step needs its row            | HEAD without the step's `setFlags({ release_year_report: true })`                                         | Red: `No link named "Year report" on screen`                                                                  |
| Finding 1: all eight setups                  | Chrome probe at 1280px wide: flag on and off, paid and free, one and two channels, on both sides          | The three setups the fix covers fit from 736px. Two channels on a free plan still do not: finding 1 below     |
| Finding 1: the unit test                     | `app.test.ts` with the query back at 44rem                                                                | Red: the 735px test alone                                                                                     |
| Finding 1: the two copies of the threshold   | Read                                                                                                      | 46rem in both `sidebar-column.ts` and `app.css`. No comment in `apps` still names 703px or 704px              |
| Finding 2: the preserved patch               | `git apply --check -R docs/reviews/stillstats-677/repro/test-gaps.patch`                                  | The whole patch is in the tree                                                                                |
| Finding 2: each rule broken on its own       | 14 changes to product code over the 11 rows, each against its whole test file                             | Each turned exactly one test red. The controls pass: 16 page, 19 API and 783 app tests                        |
| Regressions: the web suite                   | `vitest run apps/web`, with the flags at their defaults                                                   | 4,185 passed, 123 files                                                                                       |
| Regressions: the web suite, staging's flags  | The same and `apps/api/src/year-report.test.ts`, with staging's JSON in `STILLSTATS_SUITE_FLAGS`          | 4,204 passed, 124 files                                                                                       |
| Regressions: the whole browser walk          | `node apps/site/test/screenshot/browser-walk.ts` at HEAD, `e3153df0` included                             | Pass, 317 steps, no content security policy violation                                                         |
| Types, lint, private terms                   | `pnpm typecheck` in scratch, `pnpm lint` in the worktree, `check-private-terms.mjs` on the tree and range | Pass. Lint gives warnings and infos, no error                                                                 |
| The preserved repros                         | `pnpm exec vitest run --config docs/reviews/stillstats-677/repro/vitest.config.ts --root .`               | 5 pass. The 3 red ones belong to deferred findings: review 1's finding 3 (one) and review 2's finding 2 (two) |
| The rest of the API suite, the tooling suite | Not run                                                                                                   | No fix commit changes code they test. The closure table records both as passing                               |

**Overall:** Both fixed findings are closed, and no fix broke anything that worked. One thing outside the re-check goes to Nick: how many windows the sidebar still does not fit in for a free creator with two channels.

## Prior-review closure

| Finding                                                              | Verdict    | Why                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) The sidebar did not fit the shortest window that shows it | **Closed** | The column starts at 736px and holds the rows of every setup the brief covers. The walk's step turns red with the old threshold and without the row. The brief left two channels on a free plan as a follow-up, and the fix says so |
| 2 (MEDIUM) Stated rules of the page and its read had no test         | **Closed** | All 11 rows have a test that turns red when the rule breaks, the two hand-written ones included                                                                                                                                     |
| 3, 4, 5 (LOW)                                                        | Deferred   | Not worked, as the closure table says                                                                                                                                                                                               |

**Regressions:** none. With the flag off, windows from 704px to 735px tall now show the header and its Menu in place of the column. Review 1's brief declares that change as intended, so it is not a regression. It belongs in the pull request's body.

## Confirmed Issues

### 1. With two channels on a free plan, the sidebar's last row is below the window from 736px to 785px, where most of that range fits without the flag — LOW [outside re-check]

- **Location:** `apps/web/src/sidebar-column.ts:23`, `apps/web/src/app.css:4561`
- **Attribution:** pre-existing, exposed. Without the Year report row the setup needs 741.2px, so it already failed just above the threshold. With the row it needs 785.2px, so windows from 742px to 785px tall fail only because of this branch.
- **Real-world trigger:** `release_year_report` on, a free creator with two channels and the "Upgrade" and support items shown, in a window 736px to 785px tall. A 1024x768 window is one.

**Evidence** — Measured in headless Chrome at 1280px wide, as the bottom of "Collapse sidebar":

| Window height | Flag off      | Flag on       |
| ------------- | ------------- | ------------- |
| 736px         | 741.2px, past | 785.2px, past |
| 768px         | 768px, fits   | 785.2px, past |
| 785px         | 785px, fits   | 785.2px, past |
| 786px         | 786px, fits   | 786px, fits   |

**Failure mode** — The column is fixed and never scrolls. At 768px, 17px of the 40px button is below the window. At 736px, 49px is, so the whole button is out of reach of the mouse.

**Recommended fix** — Nick's decision, and not one for this fix round. Review 1 named the setup and set it aside as already broken on the base. That holds only up to 741px. A threshold of 50rem, 800px, holds every setup, and takes the column from windows 736px to 799px tall for everyone, flag off included. Hiding a row in that setup alone would keep the column. Decide before the flag goes on in production, where it is off today.

**Proof:** in the walk's step "state: sidebar column at its minimum height", add `stub.setTier('free')` beside `stub.listSecondChannel(true)`, and `stub.setTier('paid')` in its `finally`. The button's bottom reads 785.15625 in a 736px window.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- The walk's step leaving its flag on for later steps. Its `finally` sets the flags back to `{}`, the stub's own starting value, and the whole walk passes.
- The date range picker at 1280x720, which moves from the column's layout to the header's. Its walk step and its unit test both pass there.
- `setYearReportFlag` changing the tests that already used `installFakeApiYearReportOff`. It writes the same settings, and `app.test.ts` passes under both flag sets.

## Test quality

This pass covers only the tests the fixes added. Each was seen red with its rule broken and green with it restored. None is weak or a duplicate.

## Before opening the PR

- **CI readiness:** types, lint, the web suite, the changed API test file and the whole browser walk pass.
- **Commit hygiene:** commit this doc. Nothing else is uncommitted.
- **Likely reviewer asks:** name the 704px to 735px layout change in the pull request's body.

## Verdict

**Ready to open the PR, as far as review 1 goes.** Its two MEDIUM findings are closed with no regression. Finding 1 here is a follow-up for Nick, to decide before the flag goes on in production. This pass did not judge review 2's fix, `d6ea0905`.
