# Pre-PR review: stillstats#249 group the charts and the numbers table (adversarial)

**Branch:** `stillstats-249-chart-grouping` vs `origin/main` (merge-base `eebdc4bb`, "Merge pull request #299 from nick-vogel/stillstats-276-flags-and-preferences")
**Reviewed at:** HEAD `bc018bda` (stillstats#249 Review pass 4: one history check, and the flag is grouped all the way down), no uncommitted changes, 22 files, +1165 / -140
**Reviewed against:** stillstats#249 (what to build and its acceptance criteria), `AGENTS.md`, `.claude/rules/public-repository.md`. No prior review docs read, by design.
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

| Check                                                              | Method                                                                                                                                                                                                         | Result                                                                                                    |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Setup: the branch's suites on the head                             | `pnpm exec vitest run` on `apps/web/src/{chart-grouping,numbers-table,metric-plot,route,components}.test.ts`, through a narrowed config with `globalSetup` cleared                                             | 5 files, 549 tests pass                                                                                   |
| Setup: typecheck                                                   | `pnpm -C apps/web typecheck`                                                                                                                                                                                   | clean, so every caller of `viewsTableOf`, `NumbersTable` and `ChartPoint` compiles against the new shapes |
| Setup: the worktree                                                | `git status --porcelain` and `git rev-parse HEAD` before and after                                                                                                                                             | only `docs/reviews/stillstats-249/` is new, HEAD is `bc018bda`                                            |
| 1. Sums and running totals against an independent oracle           | throwaway vitest repro: 105 cases, 7 start days by 5 lengths (14 to 800 days) by 3 groupings, random engaged views, views, minutes, three revenue amounts, impressions and CTR, with a history start and a gap | held                                                                                                      |
| 2. Calendar edges under two time zones                             | the same repro with `TZ=Pacific/Kiritimati` and `TZ=America/Los_Angeles`: Monday starts, leap February, a week and a quarter over a year end, period lengths, held counts, partial only first or last          | held                                                                                                      |
| 3. Per-period RPM and CTR at the edges                             | throwaway repro through `viewsTableOf`: revenue with no engaged views, a refund week, the ads and Premium RPM, a week with no impressions, a held day with no impressions                                      | held                                                                                                      |
| 4. Week names over a lifetime range                                | `docs/reviews/stillstats-249/repro/week-names.test.ts` through `periodsOf` and `viewsTableOf`                                                                                                                  | **broke**, finding 1                                                                                      |
| 5. History labels where the history holds none or part of a period | throwaway repro through `viewsTableOf`: a period wholly before the history start, the period it starts in, a last period after its newest day, a partial first period                                          | held                                                                                                      |
| 6. Period names in other locales                                   | throwaway repro through `periodNameOf` in en-GB, en-US, de-DE, ja-JP, ar-EG, th-TH, fa-IR and he-IL                                                                                                            | held                                                                                                      |
| 7. A failed save of a grouping                                     | throwaway happy-dom repro through `App` and `fake-api.ts`, `failNext('PUT /api/me/preferences')`                                                                                                               | held                                                                                                      |
| 8. Two choices while the first save is in flight                   | the same repro with `hold('PUT /api/me/preferences')`, released and failed                                                                                                                                     | held                                                                                                      |
| 9. The keyboard cursor past the last period                        | the same repro: End on 90 days, then Week                                                                                                                                                                      | held                                                                                                      |
| 10. Where no grouping applies                                      | the same repro: flag off with `?group=week` and a saved Month, and a video with the flag on, `?group=week` and a saved Week                                                                                    | held                                                                                                      |
| 11. The upload markers under a grouping                            | the same repro: Last 28 days, a saved Quarter that falls back to Week, then Day                                                                                                                                | held                                                                                                      |
| 12. The dashed segment in the library's scene                      | throwaway repro through `metricPlotDefinitionOf` and `createChartScene`: 1,008 patterns of held and missing points, 2 to 7 periods, each of the four partial first and last combinations                       | held                                                                                                      |
| The dashed segment and the control's place in Chrome               | `pnpm test:browser`                                                                                                                                                                                            | not run, the budget of 12 executed attacks was spent                                                      |

**Overall:** I ran 12 attacks and one broke. The sums, the calendar, the per-period RPM and CTR, the running totals, the dashed segments, the fallback, the save and the flag all held. The one break is a naming gap: a week's name carries no year, so on a range longer than a year a row or a point cannot be told from the same week of another year. The figures are right. The fix changes approved copy, so it needs Nick's word before it is made. Concurrency and failure paths do not apply to the pure units (`periodsOf`, `pointOf`, `viewsTableOf`, `metricPlotDefinitionOf`, `listRouteOf`, `searchOf`), which hold no state and call nothing that can fail, so those two angles were run against the one unit that saves, `useChartGrouping`, in attacks 7 and 8.

## Confirmed Issues

### 1. Under Week, a period's name carries no year, so rows and points of different years read alike (LOW)

- **Location:** `apps/web/src/chart-grouping.ts:33` (`chartGroupingText.weekOf`) and `apps/web/src/chart-grouping.ts:103-104` (`periodRules.week.nameOf`)
- **Attribution:** introduced. `git show eebdc4bb:apps/web/src/chart-grouping.ts` fails with "exists on disk, but not in 'eebdc4bb'", and `git log --oneline --reverse -S"weekOf" eebdc4bb..HEAD` gives `37e383de` (stillstats#249 Group the charts and the numbers table by day, week, month or quarter) alone.
- **Real-world trigger:** with `release_chart_grouping` on, a creator chooses Lifetime, or a custom range longer than a year, and Week. Past one year, nothing on a row, a hover card or the x axis says which year a week is in. From five years on, two rows carry the very same name, since a Monday falls on the same date again after five or six years. Sorting the table by a figure puts such rows side by side. The flag is off in production and in staging today (`apps/api/flags/production.json:3`, `apps/api/flags/staging.json:3`).

**Evidence**

```ts
// apps/web/src/chart-grouping.ts:99-110
  week: {
    // getUTCDay counts from Sunday, 0; a week runs Monday to Sunday.
    startOf: (day) => addDays(day, -((dateOf(day).getUTCDay() + 6) % 7)),
    lengthOf: () => 7,
    nameOf: (start, locale) =>
      chartGroupingText.weekOf(dateTextOf(start, { day: 'numeric', month: 'short' }, locale)),
  },
  month: {
    startOf: (day) => monthStartOf(day),
    lengthOf: (start) => daysFrom(start, monthStartOf(start, 1)),
    nameOf: (start, locale) => dateTextOf(start, { month: 'short', year: 'numeric' }, locale),
  },
```

**Failure mode** Over the 2,836 days from 2019-02-28 to 2026-12-03, Week gives 406 periods, and 92 names are each shared by two of them: "Week of 4 Mar" names both the week of 2019-03-04 and the week of 2024-03-04, "Week of 30 Nov" both 2020-11-30 and 2026-11-30. The numbers table sorted by engaged views shows those rows with the same name and different figures. The x axis reads "Week of 25 Feb" to "Week of 30 Nov" for a range of nearly eight years, where Day reads "28 Feb 2019" to "3 Dec 2026". The hover card's title and the slider's value text carry the same name. The row's React key is the period's first day (`apps/web/src/numbers-table.ts:266`), so nothing crashes and no figure is wrong: only the name is ambiguous. The repro's two tests fail on the head: `expected [ [ 'Week of 23 Nov', ... ], ...(91) ] to deeply equal []` and `expected [ false, false ] to deeply equal [ true, true ]`.

**Recommended fix** Give the week's date its year, as the month and the quarter names already carry theirs. This changes a string Nick approved word for word on 2026-12-07 ("Week of 1 Dec"), so ask Nick for the new wording before the edit, and make no change until Nick answers. The wording below reads "Week of 30 Nov 2026" in en-GB and "Week of Nov 30, 2026" in en-US.

```diff
--- a/apps/web/src/chart-grouping.ts
+++ b/apps/web/src/chart-grouping.ts
@@ -100,8 +100,10 @@
     startOf: (day) => addDays(day, -((dateOf(day).getUTCDay() + 6) % 7)),
     lengthOf: () => 7,
     nameOf: (start, locale) =>
-      chartGroupingText.weekOf(dateTextOf(start, { day: 'numeric', month: 'short' }, locale)),
+      chartGroupingText.weekOf(
+        dateTextOf(start, { day: 'numeric', month: 'short', year: 'numeric' }, locale),
+      ),
   },
```

The diff removes one behaviour, on purpose: a week's name no longer reads "Week of 1 Dec" on a short range such as Last 28 days. It reads "Week of 1 Dec 2026" on every range. That is the intended change, subject to Nick's approval of the words. The fix adds no catch, retry or fallback, so it has no failure path of its own.

**Remediation brief**

- **Design intent:** `periodsOf` groups a daily series into periods, and `periodNameOf` is the one place a period gets its name. The numbers table's row, the hover card's title, the slider's value text and the x axis's two labels all read it, so they always agree. A name must identify its period on its own within any range the app can show, as a day's name does (`axisLabelOf`, `dateStyle: 'medium'`, which carries the year) and as "Dec 2026" and "Q4 2026" do. Dates are in the reader's locale, their calendar fields the Pacific reporting day's own (`timeZone: 'UTC'` over a date at midnight UTC).
- **Full surface:** the name is made at `apps/web/src/chart-grouping.ts:103-104` and read through `periodNameOf` at `apps/web/src/chart-grouping.ts:215-218`, `apps/web/src/chart-grouping.ts:228` (hover title), `apps/web/src/numbers-table.ts:267` (row name) and `apps/web/src/MetricCharts.tsx:401-402` (x axis). One edit at the first site reaches all four. The approval comment at `apps/web/src/chart-grouping.ts:20` gains the date and the issue of the new approval. The tests that pin the old words change with it: `apps/web/src/chart-grouping.test.ts:265-268`, `:325`, `:345-346`, `:373`, `:383` (en-US, so "Week of Sep 21, 2026"), and `apps/web/src/numbers-table.test.ts:813` (en-GB, so "Week of 30 Nov 2026"). The doc comments that quote the name, `apps/web/src/chart-grouping.ts:212-213` and the `ViewsRow.key` comment at `apps/web/src/numbers-table.ts:124`, are updated in the same commit. The ticket's own example, "Week of 1 Dec", is copy on the issue: Nick's new approval is recorded there.
- **Must preserve:** the month and quarter names ("Dec 2026", "Q4 2026"), the day's name under Day, and the "N of M days" label after a partial period's name, all pinned by `apps/web/src/chart-grouping.test.ts` ("the numbers table under a grouping", "the charts under a grouping") and `apps/web/src/numbers-table.test.ts` ("the numbers table's row names"). The row key stays the period's first day (`apps/web/src/numbers-table.ts:266`). The name stays in the reader's locale with `timeZone: 'UTC'`.
- **Do not touch:** the "0 of 7 days" label beside the empty impressions and CTR of a period the history holds no day of. It follows the ticket's letter and is dismissed below (attack 5). The fallback that puts the saved grouping back after a failed save is dismissed below too (attack 7).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-249/repro/vitest.config.ts --root . week-names` from the repo root. Both tests of `docs/reviews/stillstats-249/repro/week-names.test.ts` fail now and must pass after the fix.

## Reviewed and Dismissed

- held: sums and running totals against an oracle that shares no code with `chart-grouping.ts`, 105 cases: every period's engaged views, views, minutes and revenue amounts are the sum of its days, its impressions the sum of its held days, its CTR their clicks over their impressions, and `metricChartsOf(points, 'aggregate')` gives the running total at each period's end.
- held: calendar edges under `TZ=Pacific/Kiritimati` and `TZ=America/Los_Angeles`: weeks start on Monday, February 2024 has 29 days, the week of 2025-12-29 and the fourth quarter cross the year end whole, and only the first and last period are ever partial.
- held: per-period RPM and CTR at the edges through `viewsTableOf`: no RPM with no engaged views, "-$1.00" for a refund week, "$1.50" with the ads and Premium switch on, no CTR with no impressions, "20.0%" from 80 clicks over 400 impressions.
- held: history labels through `viewsTableOf`: the period the history starts in reads "5 of 7 days" on impressions and CTR, a period it holds no day of reads "0 of 7 days" beside empty cells, as the ticket's sentence on a period that starts before the history start says, and a whole held week carries no label.
- held: period names through `periodNameOf` in eight locales: en-GB gives "Week of 30 Nov", "Dec 2026" and "Q4 2026" as approved, and no locale throws or gives an empty name.
- held: a failed save through `App`: with Week saved, choosing Month while the PUT fails leaves Week checked, "Numbers by week", the address without `group=month` and the saved preference unchanged. With `?group=week` in the address and Day saved, the failed choice also leaves Month off the screen.
- held: two choices while the first save is held: Week then Month ends with Month checked, in the address and saved, whether the first save lands or fails.
- held: the keyboard cursor through `App`: at the last of 90 days, choosing Week leaves the slider inside its 13 points, and End then reads the last week's name.
- held: no grouping where none applies: with the flag off, `?group=week` and a saved Month give no control and 90 daily rows, and with the flag on a video's table keeps one row per day under "Numbers by day".
- held: the upload markers through `App`: none under Week, the fallback from a saved Quarter included, and they show again under Day.
- held: the dashed segment in `createChartScene`, 1,008 patterns: every held point is painted by a line or a dot, each segment between two held points is drawn once, dashed exactly when it touches a partial period, and every period keeps a focus point.
- cleared: `apps/api/src/calendar-range.ts:91-98` and `apps/api/src/daily-series.ts:19-32`, a range the daily points do not fill cannot reach `periodsOf`: a custom range that ends after the last processed day is refused, a calendar window ends on that day, and `everyDayOf` sends every day from the range's start, so the days' own first and last are the range.
- cleared: `apps/web/src/chart-grouping.ts:60` and `apps/web/src/MetricCharts.tsx:351`, a summary with no day offers nothing, falls back to Day and draws nothing.
- cleared: `apps/web/src/CursorPlot.tsx:66-73`, a change of grouping always changes the point count (a range of 14 days or more has at most a third as many weeks as days, and so on up), and a change of count hides the card before paint.
- cleared: `apps/web/src/route.ts:468-474`, the one map from a preference to its address key now holds `chartGrouping`, and every other route helper spreads the route, so no screen drops `group` on the way to a video and back.
- cleared: `apps/web/src/MetricCharts.tsx:346-349`, the table never shows without the charts part, so the control is always reachable where the table is grouped.
- cleared: `apps/web/src/numbers-table.ts:266`, a video's rows are keyed by their day, and `packages/api-types/src/video-detail.ts:24-26` gives each a distinct date, so the key that replaced the row's name stays unique in a window after publish.
- cleared: `CONTEXT.md` and `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md`, the diff adds the **Grouping** entry, names it in **Preference**, and extends the ADR's list, as the last acceptance criterion asks.
- not run: the browser walk, `pnpm test:browser`, which shows the dashed segment and the control's place beside the chart mode in Chrome. The budget of 12 executed attacks was spent, and happy-dom lays nothing out. Attack 12 covers the dash in the library's scene, not on screen.

## Verdict

One proven break, LOW, and no merge blocker. Finding 1 is a follow-up: a week's name needs its year before `release_chart_grouping` comes off, and its wording needs Nick's approval first.
