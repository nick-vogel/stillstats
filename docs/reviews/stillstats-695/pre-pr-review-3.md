# Pre-PR review: stillstats#695 order of the metrics in the share image (re-check of review 1)

**Branch:** `stillstats-695-share-image-order` vs `origin/main` (merge-base `d9c64df8`, "Merge pull request #693 from nick-vogel/stillstats-200-flaky-tests")
**Reviewed at:** HEAD `eba5adc9` ("stillstats#695 Record the fix of pre-PR review 1 finding 1") + 0 files with uncommitted changes, 15 files total, +1137 / −58
**Delta under review:** the fixes of `docs/reviews/stillstats-695/pre-pr-review-1.md` alone. They are one commit, `1e886e96` ("stillstats#695 pre-PR review 1 finding 1: A walk check and two spoken-text rules had no test that could fail"), 2 test files, no product code.
**Reviewed against:** issue 1 of that doc, and stillstats#695
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6, one reader, no agents

The search for fix commits also finds `eba5adc9`, which only adds the closure table to review 1. The table names `1e886e96` alone, and that is right.

## What was verified and how

"Parent" is `24003912` ("stillstats#695 pre-PR review 2"), the commit before the fix. Both sides ran in scratch copies outside the repository.

| Check                                                                                                   | Method                                                                                                                                 | Parent                                      | HEAD                                                            |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------- |
| The panel's tests on the real code                                                                      | `pnpm exec vitest run apps/web/src/year-image-panel.test.ts`                                                                           | 30 passed                                   | 30 passed                                                       |
| "of 3" whatever is ticked                                                                               | `order.length` replaced with `mostImageMetrics` in `YearImageOrder.tsx`                                                                | 30 passed, so not caught                    | "each move is heard once" fails: "1 of 3" where "1 of 2" is due |
| The place not read whole                                                                                | `aria-atomic="true"` removed there                                                                                                     | 30 passed, so not caught                    | "each move is heard once" fails: nothing heard                  |
| Rules the tests held before: no live region at all, words that outlast a tick, a faded button that acts | Each broken alone                                                                                                                      | Each fails one test                         | Each fails the same test                                        |
| The walk's stillstats#695 step on the real page                                                         | That step alone in Chrome                                                                                                              | Passes, 0px sideways at 1280, 728 and 390px | The same                                                        |
| The step with a box 900px wide on the page                                                              | The box added just before `const opened =`                                                                                             | 172px at 728px, **0px at 390px**            | 172px at 728px, **510px at 390px**, and the step reports it     |
| The whole browser walk                                                                                  | `pnpm test:browser` on a clean copy                                                                                                    | not run                                     | Passes                                                          |
| Types                                                                                                   | `typecheck` of the web app and the site                                                                                                | not run                                     | Pass                                                            |
| Lint of the two changed files                                                                           | `pnpm exec biome check`                                                                                                                | 4 warnings, no error                        | 4 warnings, no error                                            |
| Private terms                                                                                           | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                       | not run                                     | Pass                                                            |
| Full suite, tooling and eval suites                                                                     | Not run here. The fix changes one unit test file, which ran, and the walk, which ran. Review 1's closure table records them as passing | not run                                     | not run                                                         |

**Overall:** Issue 1 is closed. Each of its three rules now has a check that fails when the rule is broken, and none did on the parent. The fix broke nothing that worked.

## Prior-review closure

| Finding of review 1 | Marked                             | Verdict                                   |
| ------------------- | ---------------------------------- | ----------------------------------------- |
| 1 (MEDIUM)          | fixed in `1e886e96`                | Closed, proved by execution on both sides |
| 2 (LOW)             | not worked, for a follow-up ticket | Open, not part of this re-check           |
| 3 (LOW)             | not worked                         | Open, not part of this re-check           |

Issue 1 had no preserved repro: the files in `repro/` belong to issue 2. Its brief's own proof steps were run instead.

## Confirmed Issues

None.

## Reviewed and Dismissed

- **`heard()` now listens to fewer regions:** the panel has two, the order's sentence (`aria-atomic="true"`) and the footer's `role="status"`, and it hears both. The faded-button test still fails when a faded button acts.
- **At 390px the box also fails the step on the parent:** the finger presses miss their buttons on the wider page. The old check still read 0px there, so the fix is what makes the step name the sideways scroll. Review 1's table says the same.

## Test quality

The fix adds no test. It adds two moves among two metrics to "each move is heard once, with the new place, one back and forth and one after a tick too", and narrows its helper. Both changes can go red, as the table shows.

## Before opening the PR

- **CI readiness:** GitHub lists only "Public repository" for this branch, a success on `eba5adc9`. The full suite runs there with the pull request.
- **Commit hygiene:** commit this doc.
- **Likely reviewer asks:** the follow-up ticket for issue 2 of review 1, and the VoiceOver check on staging (its item A).

## Verdict

**Ready to open a PR, with follow-ups.** Nothing from this re-check holds it. Issues 2 and 3 of review 1 stay open, both LOW.
