# Pre-PR review: stillstats#760 and #866 returning to the weekly Studio chart (adversarial)

**Branch:** `stillstats-760-866-flags-on` vs `origin/main` (merge-base `ad607043241790074ea55e59d19c3dd0d4efc1b8`, Merge pull request #918 from nick-vogel/stillstats-917-hover-card)
**Reviewed at:** HEAD `995850772d296034075deb3c99b6baad25755813` (stillstats#760 pre-PR review 7, remediation closure), clean checkout, 8 files total, +333 / −4
**Delta under review:** Re-check of [pre-pr-review-7.md](pre-pr-review-7.md), finding 1. The only matching fix was `ad6d1ed828e3f71565620707048999fc585cf2f4` (stillstats#760 pre-PR review 7 finding 1: back on 7 days, the chart line could end a day before the total), 3 files, +65 / −1.
**Reviewed against:** [stillstats#866](https://github.com/nick-vogel/stillstats/issues/866) on the [stillstats#760](https://github.com/nick-vogel/stillstats/issues/760) rollout branch and review 7's remediation brief.
**Date:** 2026-12-30
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                             | Method                                                                                                                                                                                                                                  | Result                                                                                                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                                             | Compared the commit search after review 7 with its closure table and read the fix.                                                                                                                                                      | They agree. Under `apps/extension/src/surfaces/`, `analytics.ts` +1, `chart-line.ts` +6 and `chart-line.test.ts` +58 / −1. Only the closure record changed after the fix. |
| Comparison                                        | Used Node 24.22.1. In a temporary directory, ran the same tests against the fix's parent `2a6747bc5c3fe0f37209ade9d6f58d68426b4de9` (stillstats#760 pre-PR review 7, adversarial) with the chart test file from HEAD. Repeated on HEAD. | The 129 existing cases passed on both revisions. Only the three new cases changed from failing to passing in the focused suites.                                          |
| Return after a day was processed                  | `pnpm exec vitest run --config docs/reviews/stillstats-760/repro/vitest.config.ts --root . docs/reviews/stillstats-760/repro/return-to-week.test.ts`                                                                                    | Held. Both showed 20 through Dec 26. The parent's path stopped at Dec 25 (`L400.00,50.00`). HEAD included Dec 26 (`L500.00,25.00`).                                       |
| Fresh read, pending answer and failed replacement | `pnpm exec vitest run apps/extension/src/surfaces/analytics.test.ts apps/extension/src/surfaces/analytics-hub.test.ts apps/extension/src/surfaces/chart-line.test.ts --reporter=verbose`                                                | Held. On the parent, two cases saw one request instead of two and the failure case retained the old line. All 132 passed on HEAD.                                         |
| Regression in the caller or redraw path           | Compared passing test names from the two focused runs.                                                                                                                                                                                  | Held. Redrawing at a new scale still uses one daily read. Timed retry, running totals, the disabled flag, hover cleanup and both analytics pages still passed.            |
| Extension suite                                   | `pnpm test apps/extension/src apps/extension/test` on HEAD                                                                                                                                                                              | 1,337 tests passed in 40 files.                                                                                                                                           |

**Overall:** Returning from First 24 hours now refreshes the weekly line through the same day as the figure. The saved Studio pages exercise the period change with simulated processing and plot geometry. They cannot establish when a new day appears in live Studio.

## Prior-review closure

1 fully fixed, 0 partially fixed, 0 untouched. Finding 1 (MEDIUM) is closed. At `analytics.ts:197`, a period without a chart clears the daily read and computed points before the figure is awaited. The identity check in `chart-line.ts` keeps an abandoned answer from triggering a redraw. Ordinary redraws still keep the current read.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The saved round trip through First 24 hours now ends at the sixth processed point.
- held: A late answer draws nothing. A failed replacement leaves the figure without an old line, key or hover row.
- held: Every previously passing case in the three affected suites still passed on HEAD.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Review 7's merge blocker is closed.
