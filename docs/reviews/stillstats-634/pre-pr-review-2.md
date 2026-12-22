# Pre-PR review: stillstats#634 Average viewed on the channel summary

**Branch:** `stillstats-634-average-viewed-card` vs `origin/main` (merge-base `b7ad6f66`, Merge pull request #639 from nick-vogel/stillstats-633-average-viewed-flag)

**Reviewed at:** HEAD `5646ca6391080cbcc17bfe3daeaadd1555bcf5ca` (stillstats#634 pre-PR review 1 remediation closure). No uncommitted tracked changes. Two untracked proofs were present at the start and used unchanged, `repro/layout.config.mts` and `repro/reset.mjs`.

**Reviewed against:** [Pre-PR review 1](pre-pr-review-1.md), its remediation table and its preserved proofs. Re-check only.

**Delta under review:** The three fix commits after `53780422` (stillstats#634 pre-PR review 1) match the closure table. Together they changed five files, +199 / −13.

- `07bd624e` stillstats#634 pre-PR review 1 finding 1: a save made with the flag off dropped the hidden Average viewed card
- `58cf7669` stillstats#634 pre-PR review 1 finding 2: a layout of only the hidden card was replaced with no question
- `5f4a83ab` stillstats#634 pre-PR review 1 finding 3: twenty web tests and one API test assumed release_average_viewed off

**Date:** 2026-12-21

**Reviewer:** Codex (gpt-6.3-astra) + verify pass

## What was verified and how

| Check               | Method                                                                                                                                                                                                                  | Result                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix scope           | Read each fix with `git show` and traced its callers. Compared the same App inputs using parent sources from `git show` in a temporary directory.                                                                       | Discarded an initial comparison that reused transformed modules across revisions. Repeated the comparisons with `--no-fsModuleCache`.                                                           |
| Persistence         | Two saved App repros, four new tests and temporary checks for leaving the screen and saving copies with different hidden card positions and widths                                                                      | All eight failed on the parent of fix 1 and passed on the parent of fix 2 and HEAD. The current and named copies each retained their own card.                                                  |
| Replacement         | Two saved repros and both new decline-then-accept cases, through the dialog and the empty grid                                                                                                                          | All four failed on the parent of fix 2 and passed on HEAD. Declining saved nothing. Accepting wrote the chosen layout once.                                                                     |
| Unaffected behavior | Six existing cases covering navigation, first run, a blank layout, built-in and named replacements, and cancellation                                                                                                    | All six passed on both runtime parents and HEAD.                                                                                                                                                |
| Web suite           | `pnpm exec vitest run --config docs/reviews/stillstats-634/repro/layout.config.mts apps/web/src/app.test.ts apps/web/src/preferences.test.ts` with `STILLSTATS_SUITE_FLAGS` set from staging, production and then unset | 838 passed per run, including the four preserved repros. With the parent of fix 3's App test under staging, 20 failed and 730 passed, excluding the four repros.                                |
| API reset           | `node docs/reviews/stillstats-634/repro/reset.mjs`, then a temporary copy using the changed fixture's actual `productionWithFlags({ release_average_viewed: false })`                                                   | The route returned 12 cards for production and 13 for staging. With the override the full layout matched the 12-card expectation in all three configurations. Other flag values were unchanged. |
| Database suite      | `apps/api/src/preferences.test.ts`                                                                                                                                                                                      | Not rerun. No test database was supplied and global setup would start PostgreSQL. Round 1's closure records 85 passing cases with staging flags. The in-process check covers the response only. |
| Static checks       | API and web typechecks, Biome on the five files, `git diff --check` on the fixes and `pnpm check:private --range 53780422..HEAD`                                                                                        | Passed. Local Node 26.3.0 is outside the declared 24.x range.                                                                                                                                   |

**Overall:** All three fixes close their reported failures. No regression was found in the changed paths. The deferred wording cleanup can follow separately.

## Approach decisions

- Keep the editor's visible card indices. Pair `withCardsShown` with `withHiddenCardsKept` at save time, taking hidden cards from the destination of each write.
- Let both pickers use App's complete card count and the existing `applyLayoutQuestionOf` prompt. First run and genuinely empty layouts retain immediate application.
- Pin the old catalog only in tests that expect it. The web fake and API fixture merge the one override with the suite's flags.

## Prior-review closure

| Finding    | Verdict  | Evidence                                                                                                                        |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1 (HIGH)   | Fixed    | Done, automatic exit, Save layout, Save as new and Start blank preserve hidden work. Re-enabling the flag shows the saved card. |
| 2 (MEDIUM) | Fixed    | Both entry points ask before replacing a hidden-only layout and remain usable after cancellation.                               |
| 3 (MEDIUM) | Fixed    | The 20 staging failures cleared. The API test now supplies the flag value its reset assertion requires.                         |
| 4 (LOW)    | Deferred | Comment hygiene was explicitly left for follow-up. No fix commit to re-check.                                                   |

Three fully fixed, zero partial, one untouched. No finding was closed through documentation alone.

## Confirmed Issues

None in the three fixes.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Save as new passes the visible copy to the finish handler. This keeps the current write from inserting a second hidden card after the named copy has already been saved.
- Choosing a replacement after confirmation deliberately installs the selected layout. A cancelled choice leaves the original intact.

## Minor / nits

No new items.

## Test quality

All six new App cases failed on their respective fix parents and passed on HEAD. The flag changes preserve the old layout and menu assertions and leave the explicit on and off cases in place.

## Before opening the PR

- **CI readiness:** Keep the database-backed reset test in CI. The re-check ran the web suites and the API handler in process.
- **Commit hygiene:** Preserve both untracked round 1 proofs with the review records. No application files changed during this review.
- **Likely reviewer asks:** Include the numbered draft strings and recommendation requested in #634, as recorded in round 1.

## Verdict

**Ready to open a PR with follow-up.** 0 CRITICAL, 0 HIGH, 0 MEDIUM and 0 LOW in this re-check. Round 1 finding 4 remains a non-blocking LOW.
