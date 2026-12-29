# Pre-PR review: stillstats#589 Grouped average view duration (adversarial)

**Branch:** `stillstats-589-grouped-duration-engaged-views` vs `origin/main` (merge-base `5751993d7315ce1dcedd1488dfde42c403774ad9`, Merge pull request #588 from nick-vogel/stillstats-574-phone-video-sheets)  
**Reviewed at:** HEAD `472c9c916a9f5b470bac358b9108637fd3e0b02d` (stillstats#589 Review dispositions after review 1) + 0 uncommitted files, 0 untracked files at start, 10 files total, +204 / −50  
**Reviewed against:** [stillstats#589](https://github.com/nick-vogel/stillstats/issues/589), [PR #590](https://github.com/nick-vogel/stillstats/pull/590), CONTEXT.md (Grouping and Running total), ADR 0013 and repository rules  
**Date:** 2026-12-20  
**Reviewer:** GPT-6.3-astra (high), adversarial pass

The diff covers `CONTEXT.md` (+1/−1), `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md` (+2/−2) and six files in `apps/web/src` — `MetricCharts.tsx` (+2/−2), `average-view-duration-chart.test.ts` (+29/−24), `chart-grouping.test.ts` (+14/−11), `chart-grouping.ts` (+16/−7), `metric-charts.ts` (+2/−2) and `views-chart.ts` (+3/−1). The counts include two review records under `docs/reviews/stillstats-589`, `code-review-1.md` (+128) and `end-report.md` (+7), excluded from the attack.

## What was verified and how

| Check                  | Method                                                                                                                                                                                              | Result                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Checkout and scope     | Verified origin, AGENTS.md, clean status, merge-base, both commit objects and branch diff.                                                                                                          | Matched the assigned checkout and HEAD.                                                 |
| Focused suites         | Vitest using the repository config with database setup disabled for chart-grouping, average-view-duration-chart, metric-charts, metric-plot, numbers-table, lazy-charts-grouping and chart-pairing. | 323 passed across seven files on HEAD.                                                  |
| Weighted points        | Compared the plot series against separately grouped daily seconds and counts for 405 synthetic days spanning leap day and year boundaries.                                                          | held — 59 weeks, 15 months and 6 quarters matched.                                      |
| Zero denominator       | Kept positive views and watch time with zero engaged views, then added one engaged view.                                                                                                            | held — zero, then all minutes counted in each grouping.                                 |
| Missing data           | Tried an empty range, missing duration at either end and a null duration.                                                                                                                           | held — no fabricated point or line.                                                     |
| Line and hover         | Checked fractional seconds on either side of rounding, an hour rollover and counts above signed 32-bit range.                                                                                       | held — exact series values and expected displayed times.                                |
| Day and running total  | Compared original days, daily and aggregate plot series, hover text and final watch minutes across all four groupings. Also exercised the default route in the app suite.                           | held — each duration stayed local to its point.                                         |
| Earlier range          | Compared calendar February with March in a leap year and shifted the same earlier days onto partial weeks.                                                                                          | held — earlier counts stayed separate.                                                  |
| Repeated calls         | Alternated quarter, clipped week and month on frozen input ten times.                                                                                                                               | held — identical month results.                                                         |
| Regression sensitivity | Loaded the merge-base version of chart-grouping.ts through a temporary Vitest loader with HEAD's two changed test files.                                                                            | held — six assertion failures on base arithmetic, all six green on HEAD.                |
| Table parity           | Rendered the app with sample data, checked the final plot value and keyboard hover, then inspected the newest row for Week, Month and Quarter.                                                      | broke — all three rows omitted duration. See #1.                                        |
| I/O and timing         | Traced the changed helper, callers and documentation against the no-new-reads decision.                                                                                                             | cleared — synchronous arithmetic on local sums, no asynchronous work or partial writes. |

**Overall:** The new calculation, hover and running total held on sample data. The numbers table omits the duration in every grouped view tested. PR #590 acknowledges the omission, but the second acceptance criterion still explicitly requires the table to show the figure.

## Confirmed Issues

### 1. Grouped numbers rows omit the chart's average view duration — MEDIUM

- **Location:** `apps/web/src/numbers-table.ts:58,112–119,312–358`, `apps/web/src/MetricCharts.tsx:799–818`.
- **Attribution:** Pre-existing, untouched. `git show origin/main:apps/web/src/numbers-table.ts | grep -n -A8 'averageViewDuration: \[\]'` shows the empty mapping at line 58. `git log --oneline --reverse -S'averageViewDuration: []' origin/main..HEAD -- apps/web/src/numbers-table.ts` returns nothing. Both table files are unchanged. The branch leaves an explicit ticket requirement open.
- **Real-world trigger:** A creator using the Everything layout opens a sufficiently long channel summary, chooses Week, Month or Quarter and looks up a plotted duration in the numbers table. The table has no cell for it. This is a missing display on a normal path, with the correct value still available on hover.

**Evidence** — The chart's column mapping is `averageViewDuration: []`. The cell builder also has no duration entry. The table renderer only emits the value columns it receives.

**Failure mode** — On 180 sample days starting 1 January 2026, the final week, month and quarter showed 29:00, 15:00 and 15:31 on hover, matching the series after rounding. The corresponding rows showed only engaged views, watch hours and views beside the date. All three assertions failed on the rendered cells after the plot and hover assertions passed. The PR description treats an absent column as agreement. The issue requires a visible figure and has no recorded amendment.

**Recommended fix** — Give grouped channel summaries an optional duration column that reads the same period value as the plot. Use the existing duration formatter and sort by raw seconds. Keep the window total sourced from the existing summary answer.

**Remediation brief**

- **Design intent:** The grouped chart and table share periods. A duration belongs to one period, even in running total mode. The footer represents YouTube's window total. Day and ungrouped views must stay unchanged.
- **Full surface:** Paths below are under `apps/web/src`. In `numbers-table.ts:42–87,112–159,180–182,235–272,312–358`, include duration in the value type, chart order, sortable columns and optional total. Offer its cell only under a non-Day grouping when the metric set includes it and every point carries it. Use `views-chart.ts:91–97` for availability and `retention.ts:68` for formatting as in `metric-charts.ts:483–490`. Pass the existing optional window duration through `channel-summary.ts:394–401`. Supply the heading at `MetricCharts.tsx:804–815`. Keep the visibility check at `MetricCharts.tsx:665–667` and the renderer at `NumbersTable.tsx:89–107,134–181` on the same column model. Include the effective grouping from `Placeholder.tsx:237,279` in `tableExpectedIn` for a duration-only layout. Check both summary entry points in `ChannelSummaryFigures.tsx:239–280,416–435` and the ungrouped video path at `VideoDetail.tsx:270,521`.
- **Must preserve:** Keep card order, metric filtering, hidden-sort fallback, partial labels, newest-first ties and independent footer totals. Keep zero as 0:00. If a period lacks duration, keep the column unavailable. If only the window value is absent, leave its cell blank. Cover the grouped cells and footer in `chart-grouping.test.ts`, ordering and sorting in `numbers-table.test.ts`, and placeholder parity in `lazy-charts-grouping.test.ts`. Keep `average-view-duration-chart.test.ts` green.
- **Do not touch:** Leave `views-chart.ts:37–39,67–71` and the period formula alone. Adding duration to the shared count columns would sum it in running totals. The Day and running total check below covers that behavior. No additional API read is needed.
- **Proof:** Run `pnpm exec vitest run --config docs/reviews/stillstats-589/repro/vitest.config.ts --root .` from the repo root. All three cases in `docs/reviews/stillstats-589/repro/grouped-duration.test.ts` fail at the row assertion on HEAD and should pass after the fix. The test uses happy-dom and the plot's value accessor. It checks no pixel geometry or live channel data.

**Disposition (Nick, 2026-12-20):** resolved out of scope. Acceptance criterion 2 is met, since the table shows no average view duration figure that could disagree with the line, and the column is its own ticket, #591. See [the end report](end-report.md).

## Reviewed and Dismissed

- held: Weighted points matched independent sums across all 80 sample periods, including partial boundaries.
- held: Positive watch time with zero engagement displayed 0:00 and contributed to the numerator once the period gained an engaged view.
- held: Empty and incomplete inputs kept missing durations unavailable in both the series and hover.
- held: Rounding and large-count probes matched the plot values and formatted hover times.
- held: Day and running total retained the original durations while watch minutes accumulated. The default route retained the supplied daily values.
- held: Calendar and shifted comparisons used the earlier days' own sums.
- held: Repeated grouping on frozen data produced stable results with no input mutation.
- held: The six changed regression cases detected the old denominator through assertion failures.
- cleared: `apps/web/src/chart-grouping.ts:205–215,227–242` reads local sums synchronously. No new I/O, retry or writer can race it. The remaining production edits are documentation only.

## Verdict

One MEDIUM merge blocker under the current wording of stillstats#589. Zero CRITICAL, HIGH or LOW findings. Resolve the missing grouped table value before merge, or record a scope change on the issue if the product decision is to keep that column absent.
