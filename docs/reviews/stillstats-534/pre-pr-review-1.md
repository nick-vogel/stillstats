# Pre-PR review: stillstats#534 Pair the chart's earlier line by matching date (adversarial)

**Branch:** `stillstats-534-pair-earlier-line` vs `origin/main` (merge-base `b3f38aeb` Merge pull request #535 from nick-vogel/stillstats-533-matching-comparison)
**Reviewed at:** HEAD `3b48a878` (stillstats#534 Keep no stale line in the hover card when both sides share a partial count), clean working tree, 15 files total, +1082 / −212
**Reviewed against:** `nick-vogel/stillstats#534`, `docs/research/filters-and-controls.md` ("The card and the line must agree" and "Checks for the comparison fix"), `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-16
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Pure pairing, leap-cycle, axis-tick, locale, lagging-history, edge-input, and `$BASE` flag-off differential attacks ran directly under Node (`--experimental-strip-types`) against `packages/api-types/src/index.ts`, `apps/api/src/channel-history.ts`, `apps/web/src/chart-pairing.ts`, `apps/web/src/chart-grouping.ts`, `apps/web/src/chart-axis.ts`, and `apps/web/src/metric-charts.ts`. Rendered `<App />` DOM, slider, overlay, cursor-reset, and TanStack Charts scene attacks ran via Vitest (`happy-dom` and `@tanstack/charts/scene`). Hover-card overflow, text truncation, and axis-tick layout checks ran in headless Google Chrome (CDP) at `1440x900` and `375x812` against the built web app served by `apps/site/test/screenshot/stub-api.ts`. Runs used Node v26.3.0; `package.json` specifies `>=24.22.1 <25`, and pnpm printed an engine warning on each run.

| Check                                                                                                                                                                                                                      | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Result                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: private-terms check on working tree                                                                                                                                                                                 | `pnpm check:private`                                                                                                                                                                                                                                                                                                                                                                                                                                                 | exit 0                                                                                                                                                                                                                                                                                                          |
| Setup: lint and workspace typecheck                                                                                                                                                                                        | `pnpm lint && pnpm typecheck`                                                                                                                                                                                                                                                                                                                                                                                                                                        | exit 0 (55 pre-existing Biome warnings in unrelated files; 0 errors)                                                                                                                                                                                                                                            |
| Setup: shared and web unit suites on HEAD                                                                                                                                                                                  | Vitest (`globalSetup: []`) on `packages/api-types/src/earlier-range.test.ts`, `apps/web/src/chart-pairing.test.ts`, `apps/web/src/earlier-line.test.ts`, `apps/web/src/metric-plot.test.ts`, `apps/web/src/chart-grouping.test.ts`, `apps/web/src/channel-summary.test.ts`, `apps/web/src/card-change.test.ts`, `apps/web/src/chart-colours.test.ts`, `apps/web/src/earlier-words.test.ts`, `apps/web/src/upload-markers.test.ts`, `apps/web/src/chart-axis.test.ts` | 11 files passed, 788 tests passed                                                                                                                                                                                                                                                                               |
| Setup: API summary and stored-history integration suites on HEAD                                                                                                                                                           | `pnpm exec vitest run apps/api/src/channel-history.test.ts apps/api/src/channel-summary.test.ts` (real Postgres via Testcontainers)                                                                                                                                                                                                                                                                                                                                  | 2 files passed, 163 tests passed                                                                                                                                                                                                                                                                                |
| Setup: full headless Chrome browser walk on HEAD                                                                                                                                                                           | `pnpm test:browser`                                                                                                                                                                                                                                                                                                                                                                                                                                                  | passed (284 steps, 0 CSP violations; `stillstats#534` step: `End` → `Oct 31, 2025` / `"October 2025 $4.81, No matching day in November"`, `ArrowLeft` → `Nov 30, 2025` / `"RPM $4.16, October 2025 $5.09"`)                                                                                                     |
| Attack 1: Charts drawing no earlier line (`earlierName === null`) under calendar matches (solo Impressions/Revenue/Net subscribers and stacked with Engaged views)                                                         | Vitest + happy-dom (`<App />`) and `@tanstack/charts/scene` (`01-no-earlier-line-phantom-slots.test.ts`)                                                                                                                                                                                                                                                                                                                                                             | **broke** (Finding 1: solo Impressions on 2025 vs 2024 keeps 366 stops and splits the 2025 line at `Feb 29, 2024` into `[59, 306]` segments; solo Revenue on Nov vs Oct keeps 31 stops ending on `Oct 31, 2025`; `pairedHoverOf` with `name = null` leaks `"1 of 7 days"` at an unmatched partial earlier week) |
| Attack 2: Calendar-matched week x-axis tick labels (`Dec 2026 vs Nov 2026`, `Sep 2026 vs Aug 2026`, `Apr 2025 vs Mar 2025`, `Jul 2025 vs Jun 2025`)                                                                        | Vitest + happy-dom (`02-duplicate-week-axis-label.test.ts`) + Node + headless Chrome (`1440x900` and `375x812`)                                                                                                                                                                                                                                                                                                                                                      | **broke** (Finding 2: start and end x-axis ticks render the identical label — `"Nov 30" ... "Nov 30"`, `"Aug 31" ... "Aug 31"` — whenever the earlier month ends on a Monday)                                                                                                                                   |
| Attack 3: `pairedHoverOf` explicit `locale` propagation (`de-DE`, `en-GB`) across `day`, `week`, `month`, and `quarter`                                                                                                    | Node script (`03-paired-hover-locale.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                            | **broke** (Finding 3: `periodNameOf` calls at `chart-pairing.ts:261,291` and `periodHoverOf` at `chart-pairing.ts:275` omit `locale`, yielding English `"Oct 2025"` title beside German `"14. to 31. Okt. 2024"` earlier label)                                                                                 |
| Attack 4a: 9-year leap-cycle sweep (`2020-01-01` through `2028-12-31`) across months, years, `last12months`/`last24months`, YTD, and `monthStart` under every offered grouping and mode                                    | Node script against `packages/api-types/src/index.ts`, `apps/web/src/chart-grouping.ts`, `apps/web/src/chart-pairing.ts`, `apps/web/src/metric-charts.ts`                                                                                                                                                                                                                                                                                                            | held (410 `(range, grouping)` pairs: 0 ordering, pairing, or running-total mismatches)                                                                                                                                                                                                                          |
| Attack 4b: `sameDayMonthsAfter` extreme low-year boundaries (`0000`–`0004`, `1904`, `2004`)                                                                                                                                | Node script (`04-same-day-year-zero.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                             | **broke** (Finding 4: `sameDayMonthsAfter("0000-01-01", -12)` returns `"00-1-01-01"`, and `sameDayMonthsAfter("0004-02-29", -48)` returns `null` instead of `"0000-02-29"`)                                                                                                                                     |
| Attack 5: Lagging stored history alignment (`earlierHistoryDaysOf`, `earlierDailyWithHistory`, `pairedHoverOf` on lagging November daily/weekly and 2025 across `Feb 28`/`Mar 1`)                                          | Node script + `apps/api/src/channel-history.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                 | held (running total matches `earlierCounted`, weekly partial history labels match held days `5 of 7 days` / `2 of 7 days`, leap boundary counts `2024-02-29` only from `2025-03-01`)                                                                                                                            |
| Attack 6: Headless Chrome visual/layout audit (`1440x900`, `375x812`) on 6-line `last12months` monthly hover cards (`10rem` and stacked `6rem` plots), `Nov 2025 vs Oct 2025`, `Dec 2026 vs Nov 2026` week, `2025 vs 2024` | Headless Chrome CDP against built web app + `stub-api.ts`                                                                                                                                                                                                                                                                                                                                                                                                            | held (0 clipped cards, 0 truncated `<p>` lines, 0 tick or heading overlaps)                                                                                                                                                                                                                                     |
| Attack 7: `metricPlotDefinitionOf` scene geometry (`2025 vs 2024` leap break, single-day match `2025-03-01` vs `2025-02-01`, isolated partial earlier point)                                                               | Vitest + `@tanstack/charts/scene`                                                                                                                                                                                                                                                                                                                                                                                                                                    | held (leap break splits chosen into `[59, 306]` beside continuous earlier `[366]`; single-day match draws both flat lines; isolated partial earlier point draws dot with `fillOpacity: 0.4`)                                                                                                                    |
| Attack 8: Differential check against `$BASE` (`b3f38aeb`) with `release_date_range_picker` off and equal-day windows                                                                                                       | Node differential script against `git archive b3f38aeb packages/api-types/src`                                                                                                                                                                                                                                                                                                                                                                                       | held (36 `(window, grouping, mode)` combinations: 0 diffs in ranges, hover cards, or y-scales)                                                                                                                                                                                                                  |
| Attack 9: Interactive Compare toggle OFF while cursor sits on `Oct 31`, and `HistoryStartLine` / `UploadMarkers` placement on `2025 vs 2024`                                                                               | Vitest + happy-dom (`<App />`)                                                                                                                                                                                                                                                                                                                                                                                                                                       | held (toggling Compare OFF resets cursor and live region with 0 React errors; `HistoryStartLine` and `2025-03-01` upload marker both land at `60/365 = 16.44%`, and `2024-02-29` upload renders no marker)                                                                                                      |
| Attack 10: Edge inputs (negative revenue `-50` on unmatched earlier day `2025-10-31`, empty `earlier` array)                                                                                                               | Node script                                                                                                                                                                                                                                                                                                                                                                                                                                                          | held (combined y-scale widens bottom to `-50`; empty `earlier` produces `selected.length` slots with all `earlier: null`)                                                                                                                                                                                       |
| Attacks cleared by reading                                                                                                                                                                                                 | see Reviewed and Dismissed                                                                                                                                                                                                                                                                                                                                                                                                                                           | —                                                                                                                                                                                                                                                                                                               |

**Overall:** The core pairing algorithm (`pairedSlotsOf`, `pairedPointsOf`, running totals across leap days and unequal months), lagging stored-history trimming (`earlierDailyWithHistory`), flag-off identity against `$BASE`, hover-card overflow/key stability, and overlay alignment all held under execution. Adversarial execution proved **two MEDIUM breaks** — charts that draw no earlier line (`earlierName === null`) still inherit earlier-only axis slots, splitting the chosen line mid-year at `Feb 29, 2024` when solo and leaking the undrawn earlier period's partial count when stacked; and calendar-matched months grouped by week duplicate their first and last x-axis tick labels (`Nov 30 ... Nov 30`, `Aug 31 ... Aug 31`) whenever the earlier month ends on a Monday — plus **two LOW breaks** (`pairedHoverOf` dropping its `locale` parameter on non-week titles, and `sameDayMonthsAfter` mishandling year `0000`). Fix the two MEDIUM breaks before merging; track the two LOW breaks as follow-ups.

## Confirmed Issues

### 1. Charts with no earlier line inherit phantom earlier-only axis slots, splitting chosen lines mid-year and leaking undrawn earlier partial counts — MEDIUM

- **Location:** `apps/web/src/MetricCharts.tsx:560-567,643`, `apps/web/src/chart-pairing.ts:256-268`
- **Attribution:** introduced (`git show b3f38aeb:apps/web/src/chart-pairing.ts` does not exist; `git log --oneline --reverse -S'pairedSlotsOf' b3f38aeb..HEAD` points to `5074dd38` `stillstats#534 Pair the chart's earlier line by matching date`, and `git log --oneline --reverse -S'heldOf(earlierPeriod' b3f38aeb..HEAD` points to `1f5e279f` `stillstats#534 Give each side of a paired point its own partial count and dashing`).
- **Real-world trigger:** Any Pro creator whose stored history started this year toggles on **Impressions** or **CTR** alone while viewing **2025** or **November** (no earlier history exists); any creator filtering by **Shorts**, **Videos**, or **Live** toggles on **Net subscribers** (earlier net subscribers are omitted under a format filter, `apps/web/src/channel-summary.ts:357-359`); or a creator in a Revenue-only layout hits a refused earlier daily revenue read on **2025** or **November**. When solo, the chart draws no earlier line yet still breaks its chosen 2025 line in half at `Feb 29, 2024` (or adds a trailing `Oct 31` / `Jan 31` axis stop with zero values). When stacked alongside a chart that does draw an earlier line (such as Engaged views + Net subscribers under a format filter on `Dec 2026 vs Nov 2026` by week), hovering the earlier-only slot on the chart with no earlier line leaks the undrawn earlier week's partial count (`"1 of 7 days"`) into its hover card and live region.

**Evidence** —

```ts
// apps/web/src/MetricCharts.tsx:560-567,643
const earlierPeriods = useMemo(
  () => (earlier ? earlierPeriodsOf(earlier.days, days, grouping, earlier.match) : []),
  [earlier, days, grouping],
)
const slots = useMemo(
  () => pairedSlotsOf(periods, earlierPeriods, earlier?.match),
  [periods, earlierPeriods, earlier],
)
// ...
const earlierDrawn = earlier ? drawnOf(earlier.days) : []
```

```ts
// apps/web/src/chart-pairing.ts:256-268
if (period === null || day === undefined) {
  if (earlierPeriod === null) return { title: '', values: [] }
  const title =
    match !== undefined && earlierPeriod.grouping === 'week'
      ? spanOf(earlierPeriod, locale)
      : periodNameOf(earlierPeriod)
  const figure =
    name !== null && earlier
      ? [{ label: name, value: cardOf(earlier).values[0]?.value ?? '' }]
      : []
  const unmatched = match ? [noMatchingOf(earlierPeriod, months, match, locale)] : []
  return { title, values: [...figure, ...heldOf(earlierPeriod, history), ...unmatched] }
}
```

**Failure mode** —

1. Solo **Impressions** on `2025-01-01..2025-12-31` with no 2024 stored history (`earlierDrawn` omits `'impressions'`): `aria-valuemax` is `366` (expected `365`), `metricPlotDefinitionOf` splits the chosen line into two disconnected polylines of `59` and `306` points with a gap at `i = 59`, and stop 60 displays `Feb 29, 2024` / `No matching day in 2025` with zero figures.
2. Solo **Estimated revenue** on `2025-11-01..2025-11-30` with refused earlier daily revenue: `aria-valuemax` is `31` (expected `30`) and `End` lands on `Oct 31, 2025` / `No matching day in November` with zero figures.
3. Stacked chart with `name = null` (e.g., **Net subscribers** under `format=shorts`) at slot 5 (`Nov 30, 2026`, partial 1-day earlier week) on `Dec 2026 vs Nov 2026` by week: `pairedHoverOf` returns `values: [{ label: '1 of 7 days', value: '' }, { label: 'No matching week', value: '' }]`, leaking the undrawn earlier week's `"1 of 7 days"`.

Proved by `docs/reviews/stillstats-534/repro/01-no-earlier-line-phantom-slots.test.ts` (3/3 assertions fail on HEAD).

**Recommended fix** —

```diff
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
@@ -547,6 +547,9 @@
     chartsDrawnOf(drawnDays, metrics, summaryCharts, subscribersCard)
   const drawn = drawnOf(days)
   const drawnAndShown = drawn.filter((card) => shown === null || shown.includes(card))
+  const earlierDrawn = earlier ? drawnOf(earlier.days) : []
+  const activeEarlier =
+    earlier && drawnAndShown.some((card) => earlierDrawn.includes(card)) ? earlier : null
   // While "Show numbers as" hides, the charts draw daily whatever mode is saved, so a saved Running
   // total heads no chart "by week" with no control left to leave it (stillstats#391).
   const modesShown = chartModesShownOf(drawnAndShown, ownRates)
@@ -558,25 +561,25 @@
   // The earlier line's periods, and the places of the shared x axis: one per chosen period, or with
   // an earlier range that matches by the calendar, both sides paired by date (stillstats#534).
   const earlierPeriods = useMemo(
-    () => (earlier ? earlierPeriodsOf(earlier.days, days, grouping, earlier.match) : []),
-    [earlier, days, grouping],
+    () =>
+      activeEarlier
+        ? earlierPeriodsOf(activeEarlier.days, days, grouping, activeEarlier.match)
+        : [],
+    [activeEarlier, days, grouping],
   )
   const slots = useMemo(
-    () => pairedSlotsOf(periods, earlierPeriods, earlier?.match),
-    [periods, earlierPeriods, earlier],
+    () => pairedSlotsOf(periods, earlierPeriods, activeEarlier?.match),
+    [periods, earlierPeriods, activeEarlier],
   )
   // Each side in the chart's mode over its own points, so a running total is each side's own.
   const earlierCharts = useMemo(
     () =>
-      earlier
+      activeEarlier
         ? metricChartsOf(
             earlierPeriods.map(({ point }) => point),
             chartMode,
             { adsAndPremiumOnly, ownRates },
           )
         : null,
-    [earlier, earlierPeriods, chartMode, adsAndPremiumOnly, ownRates],
+    [activeEarlier, earlierPeriods, chartMode, adsAndPremiumOnly, ownRates],
   )
@@ -638,9 +641,6 @@
   const xs = useMemo(() => points.map((_, index) => index), [points])
   // One cursor for every chart, created here so a pointer, tap or key on any plot moves them all.
   const group = useChartCursor(xs)
-  // A chart draws the earlier line only where the earlier days would draw that chart themselves,
-  // so a refused earlier revenue read draws no revenue line at zero (stillstats#281).
-  const earlierDrawn = earlier ? drawnOf(earlier.days) : []
   // With the toggles on, the upload markers sit under the first chart shown, whatever chart that
   // is, and their day lines on every chart shown (stillstats#334); without them, under the engaged
   // views chart, so they show with it.
@@ -703,8 +703,10 @@
             plot={plot}
             showDots={showDots}
             points={isRateOfSumsChart(plot.card) ? ratePoints : points}
-            earlierName={earlier && earlierDrawn.includes(plot.card) ? earlier.name : null}
-            match={earlier?.match}
+            earlierName={
+              activeEarlier && earlierDrawn.includes(plot.card) ? activeEarlier.name : null
+            }
+            match={activeEarlier?.match}
             group={group}
```

```diff
--- a/apps/web/src/chart-pairing.ts
+++ b/apps/web/src/chart-pairing.ts
@@ -261,10 +261,13 @@
         : periodNameOf(earlierPeriod)
     const figure =
       name !== null && earlier
-        ? [{ label: name, value: cardOf(earlier).values[0]?.value ?? '' }]
+        ? [
+            { label: name, value: cardOf(earlier).values[0]?.value ?? '' },
+            ...heldOf(earlierPeriod, history),
+          ]
         : []
     const unmatched = match ? [noMatchingOf(earlierPeriod, months, match, locale)] : []
-    return { title, values: [...figure, ...heldOf(earlierPeriod, history), ...unmatched] }
+    return { title, values: [...figure, ...unmatched] }
   }
```

**Remediation brief**

- **Design intent:** All stacked plots in `MetricCharts` share one x-axis (`slots`) and one `useChartCursor(xs)` so vertical alignment holds across stacked charts. Earlier-only axis slots exist solely to give an earlier line a place for dates the selected range lacks; when no visible plot draws an earlier line, no earlier-only slot should exist. When a plot with `earlierName === null` is stacked alongside another plot that _does_ draw an earlier line, it shares the stack's x-axis slots, and its hover card at an earlier-only slot must explain why it has no point without printing the undrawn earlier period's partial day count (`heldOf`).
- **Full surface:** `apps/web/src/MetricCharts.tsx:546-580,641-643,706-707` and `apps/web/src/chart-pairing.ts:256-268`. Checked all callers of `pairedHoverOf` and `pairedSlotsOf` via `git grep`: only `apps/web/src/MetricCharts.tsx` and `apps/web/src/chart-pairing.test.ts`.
- **Must preserve:**
  - When at least one shown chart is in `earlierDrawn` (including `shown === null` when `release_chart_toggles` is off), `activeEarlier` remains `earlier`, keeping all stacked plots aligned on the same `slots` and `xs` (`apps/web/src/earlier-line.test.ts`, `apps/web/src/card-change.test.ts`).
  - When a chart _does_ draw an earlier line (`name !== null && earlier`), `pairedHoverOf` at an earlier-only partial week or month still outputs `[figure, ...heldOf(earlierPeriod, history), ...unmatched]` (`apps/web/src/earlier-line.test.ts`: `"an extra earlier week names how much of its week it holds"`, `"an earlier month on the earlier line alone names how much of it the earlier range holds"`).
  - Toggling a chart with an earlier line on or off changes `xs.length`; `useChartCursor` (`apps/web/src/CursorPlot.tsx:71-77`) already clears any open cursor and live region on `count` changes.
  - `NumbersTable` continues reading `periods`, untouched.
- **Do not touch:** Do not drop earlier-only slots on individual plots when stacked with a plot that draws an earlier line — that would break shared x-axis and cursor alignment across stacked plots.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-534/repro/vitest.config.ts --root . docs/reviews/stillstats-534/repro/01-no-earlier-line-phantom-slots.test.ts` (3 tests fail on HEAD; must pass after the fix).

---

### 2. Calendar-matched months grouped by week render duplicate start and end x-axis labels whenever the earlier month ends on a Monday — MEDIUM

- **Location:** `apps/web/src/MetricCharts.tsx:623-636`, `apps/web/src/chart-pairing.ts`
- **Attribution:** introduced (`git show b3f38aeb:apps/web/src/MetricCharts.tsx | grep -n 'slotPeriods'` returns no match; `git log --oneline --reverse -S'slotPeriods' b3f38aeb..HEAD` points to `5074dd38` `stillstats#534 Pair the chart's earlier line by matching date`).
- **Real-world trigger:** Any creator selects a calendar month preceded by a month ending on a Monday — which happens 1–2 times every year, including **December 2026** (vs November 2026), **September 2026** (vs August 2026), **April 2025** (vs March 2025), and **July 2025** (vs June 2025) — and switches **Group by** to **Week**. Both the selected month's partial first week (starting Tuesday the 1st) and the earlier month's unmatched 6th week (Monday the 30th/31st alone) share the exact same calendar Monday (`period.start`), so the x-axis renders `"Nov 30 ... Dec 28 ... Nov 30"` on desktop and `"Nov 30 ... Dec 21 ... Nov 30"` on mobile.

**Evidence** —

```ts
// apps/web/src/MetricCharts.tsx:623-636
const ticks = useMemo(
  () =>
    axisTicksOf(
      slotPeriods.length,
      widthRem,
      (i, previous) =>
        axisNameOf(
          slotPeriods[i] as Period,
          previous === undefined ? undefined : slotPeriods[previous],
        ),
      { minorTicks: showDots },
    ),
  [slotPeriods, widthRem, showDots],
)
```

**Failure mode** —

- `Dec 2026 vs Nov 2026` grouped by `week`: `periods[0]` (`Dec 1–6`) has `start = '2026-11-30'`; `earlierPeriods[5]` (`Nov 30` alone, unmatched) also has `start = '2026-11-30'`. `axisNameOf` formats `period.start` for weeks, so `.metric-charts-axis` prints `["Nov 30", "Dec 7", "Dec 14", "Dec 21", "Dec 28", "Nov 30"]` at `1440x900` and `["Nov 30", "Dec 21", "Nov 30"]` at `375x812`.
- `Sep 2026 vs Aug 2026` grouped by `week`: `.metric-charts-axis` prints `"Aug 31"` at both ends.

Proved by `docs/reviews/stillstats-534/repro/02-duplicate-week-axis-label.test.ts` (2/2 assertions fail on HEAD) and confirmed in headless Chrome at `1440x900` and `375x812`.

**Recommended fix** —

```diff
--- a/apps/web/src/chart-pairing.ts
+++ b/apps/web/src/chart-pairing.ts
@@ -8,6 +8,7 @@
 import {
   earlierLaidPeriodsOf,
   type Period,
+  axisNameOf,
   periodHoverOf,
   periodNameOf,
   periodsOf,
@@ -234,6 +235,19 @@
   return periodNameOf(earlierPeriod, locale)
 }
 
+export function pairedAxisNameOf(
+  period: Period,
+  before: Period | undefined,
+  match: EarlierMatch | undefined,
+  locale?: string,
+): string {
+  if (match === undefined || period.grouping !== 'week') {
+    return axisNameOf(period, before, locale)
+  }
+  const heldStartOf = (item: Period): Period => ({ ...item, start: item.days[0] ?? item.start })
+  return axisNameOf(heldStartOf(period), before && heldStartOf(before), locale)
+}
+
 /**
  * The hover card at a place on the charts' x axis (stillstats#534): the selected point's card with
```

```diff
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
@@ -19,7 +19,6 @@
 import { axisTicksOf, periodDotsFit, placeOf } from './chart-axis.ts'
 import {
-  axisNameOf,
   chartGroupingText,
   groupingsOfferedOf,
   type Period,
   periodsOf,
 } from './chart-grouping.ts'
 import {
   earlierPeriodsOf,
   type PairedPoint,
+  pairedAxisNameOf,
   pairedHoverOf,
   pairedPointsOf,
   pairedSlotsOf,
 } from './chart-pairing.ts'
@@ -625,14 +624,15 @@
       axisTicksOf(
         slotPeriods.length,
         widthRem,
         (i, previous) =>
-          axisNameOf(
+          pairedAxisNameOf(
             slotPeriods[i] as Period,
             previous === undefined ? undefined : slotPeriods[previous],
+            activeEarlier?.match,
           ),
         { minorTicks: showDots },
       ),
-    [slotPeriods, widthRem, showDots],
+    [slotPeriods, widthRem, showDots, activeEarlier],
   )
```

**Remediation brief**

- **Design intent:** For calendar-matched weeks (`match !== undefined`), `pairedHoverOf` already labels each week by its actual held days (`spanOf`) rather than its calendar Monday (`period.start`), because selected and earlier months can share the same boundary Monday while representing different weeks (e.g. `Dec 1 to 6, 2026` vs `Nov 30, 2026`). Because every calendar-matched earlier range ends strictly before the selected range starts, every week's first held day (`period.days[0]`) is strictly distinct between the two ranges, guaranteeing distinct tick labels (`Dec 1 ... Nov 30`, `Sep 1 ... Aug 31`) while leaving non-matched views (`match === undefined`) on `axisNameOf`'s Monday rule.
- **Full surface:** `apps/web/src/chart-pairing.ts` (new `pairedAxisNameOf` helper) and `apps/web/src/MetricCharts.tsx:19-31,623-636`. Note: if Finding 1 is fixed in the same remediation pass, pass `activeEarlier?.match`; otherwise `earlier?.match`. Do not alter `axisNameOf` in `apps/web/src/chart-grouping.ts`, which other views and tests rely on.
- **Must preserve:**
  - Non-calendar-matched ranges (`match === undefined`, such as `Last 28 days` under `Week` or comparison off) keep Monday week ticks (`apps/web/src/chart-grouping.test.ts` `"uses short dates, Monday for a week, and full month and quarter names"` and `apps/site/test/screenshot/browser-walk.ts` `"state: under Week on Last 28 days, each upload marker sits on its week"`).
  - Day, Month, and Quarter ticks keep their exact `axisNameOf` output (including `Nov 1 ... Oct 31` and `Feb 2020 ... Feb 2024`).
  - Fallback `?? period.start` protects against an empty `period.days` array.
- **Do not touch:** `axisNameOf` in `apps/web/src/chart-grouping.ts` and `axisTicksOf` in `apps/web/src/chart-axis.ts`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-534/repro/vitest.config.ts --root . docs/reviews/stillstats-534/repro/02-duplicate-week-axis-label.test.ts` (2 tests fail on HEAD; must pass after the fix).

---

### 3. `pairedHoverOf` drops its `locale` parameter on non-week titles, producing mixed-locale hover cards — LOW

- **Location:** `apps/web/src/chart-pairing.ts:261,275,291`, `apps/web/src/chart-grouping.ts:376-382`
- **Attribution:** introduced (`git show b3f38aeb:apps/web/src/chart-pairing.ts` does not exist; `git log --oneline --reverse -S'pairedHoverOf' b3f38aeb..HEAD` points to `5074dd38` `stillstats#534 Pair the chart's earlier line by matching date`).
- **Real-world trigger:** None in the current UI — `apps/web/src/MetricCharts.tsx:351` calls `pairedHoverOf(point, plot.cardOf, earlierName, match, history)` without an explicit `locale`, so the browser runtime locale is used uniformly. Any caller passing an explicit `locale` (such as `'de-DE'` or `'en-GB'`) receives a system-locale title (`"Oct 2025"`, `"Nov 1, 2025"`) alongside a `locale`-formatted earlier label (`"14. to 31. Okt. 2024"`). **LOW, capped:** no live UI path passes an explicit `locale`; upgrade to MEDIUM if a user-chosen locale or SSR explicit locale is wired into `MetricCharts.tsx` (check via `git grep 'pairedHoverOf'`).

**Evidence** —

```ts
// apps/web/src/chart-pairing.ts:258-261,275,290-292
const title =
  match !== undefined && earlierPeriod.grouping === 'week'
    ? spanOf(earlierPeriod, locale)
    : periodNameOf(earlierPeriod)
// ...
return periodHoverOf(withEarlier, period, history)
// ...
return {
  title: period.grouping === 'week' ? spanOf(period, locale) : periodNameOf(period),
  values: [...card.values, ...heldOf(period, history), ...earlierFigure, ...unmatched],
}
```

**Failure mode** — Calling `pairedHoverOf(firstPoint, (day) => viewsCardOf(day, 'de-DE'), 'Previous 12 months', { by: 'months', months: 12 }, false, 'de-DE')` on `last12months` grouped by `month` returns `title: "Oct 2025"` (host `en-US`) while `values[3].label` is `"14. to 31. Okt. 2024"` (`de-DE`). Proved by `docs/reviews/stillstats-534/repro/03-paired-hover-locale.ts` (exits 1 on HEAD).

**Recommended fix** —

```diff
--- a/apps/web/src/chart-grouping.ts
+++ b/apps/web/src/chart-grouping.ts
@@ -373,10 +373,15 @@
  * of the period it holds when it holds only part of it. The impressions and CTR charts (`history`)
  * say how much the stored history holds when it holds less than the range does.
  */
-export function periodHoverOf(card: HoverCard, period: Period, history = false): HoverCard {
+export function periodHoverOf(
+  card: HoverCard,
+  period: Period,
+  history = false,
+  locale?: string,
+): HoverCard {
   const held = (history && period.historyPartial) || period.partial
   return {
-    title: periodNameOf(period),
+    title: periodNameOf(period, locale),
     values: held ? [...card.values, { label: held, value: '' }] : card.values,
   }
 }
```

```diff
--- a/apps/web/src/chart-pairing.ts
+++ b/apps/web/src/chart-pairing.ts
@@ -258,7 +258,7 @@
     const title =
       match !== undefined && earlierPeriod.grouping === 'week'
         ? spanOf(earlierPeriod, locale)
-        : periodNameOf(earlierPeriod)
+        : periodNameOf(earlierPeriod, locale)
     const figure =
       name !== null && earlier
         ? [{ label: name, value: cardOf(earlier).values[0]?.value ?? '' }]
@@ -272,7 +272,7 @@
       name !== null && earlier && earlierPeriod
         ? withEarlierHoverOf(card, cardOf(earlier), name)
         : card
-    return periodHoverOf(withEarlier, period, history)
+    return periodHoverOf(withEarlier, period, history, locale)
   }
   const earlierFigure =
     name !== null && earlier && earlierPeriod
@@ -288,7 +288,7 @@
   const unmatched =
     earlierPeriod === null && name !== null ? [noMatchingOf(period, -months, match, locale)] : []
   return {
-    title: period.grouping === 'week' ? spanOf(period, locale) : periodNameOf(period),
+    title: period.grouping === 'week' ? spanOf(period, locale) : periodNameOf(period, locale),
     values: [...card.values, ...heldOf(period, history), ...earlierFigure, ...unmatched],
   }
 }
```

**Remediation brief**

- **Design intent:** `pairedHoverOf` exposes an optional `locale?: string` parameter and forwards it to `spanOf`, `earlierLabelOf`, and `noMatchingOf`. Every formatted date string returned by `pairedHoverOf` should honour that `locale` parameter consistently, including non-week titles via `periodNameOf` and `periodHoverOf`.
- **Full surface:** `apps/web/src/chart-pairing.ts:261,275,291` and `apps/web/src/chart-grouping.ts:376-382`.
- **Must preserve:** Calling `pairedHoverOf` or `periodHoverOf` without `locale` continues passing `undefined` to `periodNameOf` (default runtime locale), preserving all tests in `apps/web/src/chart-pairing.test.ts`, `apps/web/src/earlier-line.test.ts`, and `apps/web/src/chart-grouping.test.ts`.
- **Do not touch:** Do not change `MetricCharts.tsx:351` unless an explicit locale preference is introduced.
- **Proof:** `node --experimental-strip-types docs/reviews/stillstats-534/repro/03-paired-hover-locale.ts` (exits 1 on HEAD; must exit 0 after the fix).

---

### 4. `sameDayMonthsAfter` emits malformed `"00-1-01-01"` across year `0000` and drops `0000-02-29` — LOW

- **Location:** `packages/api-types/src/earlier-range.ts:33-44,194-200`
- **Attribution:** pre-existing, exposed (`git show b3f38aeb:packages/api-types/src/earlier-range.ts` already holds `daysInMonth` using `Date.UTC(year, month, 0)` and `dayOf` using `String(year).padStart(4, '0')` at lines 33–44 from `stillstats#533`; this branch exposes both through the newly exported `sameDayMonthsAfter` added in `5074dd38` `stillstats#534 Pair the chart's earlier line by matching date`).
- **Real-world trigger:** None in normal product use — YouTube channels start in 2005 or later; only a direct call or hand-crafted URL targeting years `0000`–`0099` hits it. **LOW, capped:** no plausible user path; upgrade to MEDIUM if `sameDayMonthsAfter` is called on pre-0100 historical dates (check via `git grep 'sameDayMonthsAfter'`).

**Evidence** —

```ts
// packages/api-types/src/earlier-range.ts:33-44,194-200
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}
function dayOf(year: number, month: number, date: number): string {
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(date).padStart(2, '0'),
  ].join('-')
}
// ...
export function sameDayMonthsAfter(day: string, months: number): string | null {
  const [year, month, date] = partsOf(day)
  const total = year * 12 + (month - 1) + months
  const targetYear = Math.floor(total / 12)
  const targetMonth = (((total % 12) + 12) % 12) + 1
  return date > daysInMonth(targetYear, targetMonth) ? null : dayOf(targetYear, targetMonth, date)
}
```

**Failure mode** — `sameDayMonthsAfter('0000-01-01', -12)` computes `targetYear = -1`, which `String(-1).padStart(4, '0')` formats as `"00-1"`, returning `"00-1-01-01"` (an invalid ISO date). `sameDayMonthsAfter('0004-02-29', -48)` computes `targetYear = 0`, where `Date.UTC(0, 2, 0)` resolves as year `1900` (28 days) instead of leap year `0000` (29 days), returning `null`. Proved by `docs/reviews/stillstats-534/repro/04-same-day-year-zero.ts` (exits 1 on HEAD).

**Recommended fix** —

```diff
--- a/packages/api-types/src/earlier-range.ts
+++ b/packages/api-types/src/earlier-range.ts
@@ -31,7 +31,9 @@
 
 /** How many days a month of a year has, the month 1 to 12. */
 function daysInMonth(year: number, month: number): number {
-  return new Date(Date.UTC(year, month, 0)).getUTCDate()
+  const date = new Date(0)
+  date.setUTCFullYear(year, month, 0)
+  return date.getUTCDate()
 }
 
 /** A YYYY-MM-DD day from its parts. */
@@ -195,6 +197,7 @@
   const [year, month, date] = partsOf(day)
   const total = year * 12 + (month - 1) + months
   const targetYear = Math.floor(total / 12)
+  if (targetYear < 0 || targetYear > 9999) return null
   const targetMonth = (((total % 12) + 12) % 12) + 1
   return date > daysInMonth(targetYear, targetMonth) ? null : dayOf(targetYear, targetMonth, date)
 }
```

**Remediation brief**

- **Design intent:** `sameDayMonthsAfter` returns either a valid 4-digit `YYYY-MM-DD` calendar day in `[0000, 9999]` or `null` when the target month has no such day. Using `setUTCFullYear` avoids JS `Date.UTC`'s 0–99 → 1900–1999 remapping, and returning `null` outside four-digit years prevents malformed strings like `"00-1-01-01"`.
- **Full surface:** `packages/api-types/src/earlier-range.ts:33-35,194-200`. Note: `daysInMonth` is also called by `monthsBefore` and `shapeOf` in the same file; fixing `daysInMonth` with `setUTCFullYear` preserves all years `>= 100` identically while fixing years `0000`–`0099`.
- **Must preserve:** Every `packages/api-types/src/earlier-range.test.ts` test and every leap-year rule across 1900 (non-leap), 2000 (leap), and 2100 (non-leap).
- **Do not touch:** Do not change `monthsBefore` unless addressing `stillstats#533`'s year-zero follow-up separately.
- **Proof:** `node --experimental-strip-types docs/reviews/stillstats-534/repro/04-same-day-year-zero.ts` (exits 1 on HEAD; must exit 0 after the fix).

## Reviewed and Dismissed

- held: Attack 4a — 9-year leap-cycle sweep (`2020-01-01` through `2028-12-31`, 410 `(range, grouping)` pairs covering every calendar month, whole year, `last12months`/`last24months` leap endpoints, YTD, and `monthStart` across `day`/`week`/`month`/`quarter`): every selected and earlier period appeared once in order, every paired day matched `sameDayMonthsAfter(start, -months)`, and every running total matched the exact raw sum of its side.
- held: Attack 5 — Lagging stored history alignment (`earlierHistoryDaysOf`, `earlierDailyWithHistory`, and `pairedHoverOf` on lagging November daily/weekly and 2025 across `Feb 28`/`Mar 1`, plus `apps/api/src/channel-history.test.ts` 32/32 passing): earlier running totals stop on `earlierCounted`, weekly partial history labels match held days (`5 of 7 days` / `2 of 7 days`), and `2024-02-29` enters `earlierCounted` only once `2025-03-01` is held.
- held: Attack 6 — Headless Chrome visual/layout audit (`1440x900` and `375x812`) across 6-line `last12months` monthly hover cards on both `10rem` Engaged views and `6rem` stacked Watch hours / Estimated revenue plots, `Nov 2025 vs Oct 2025` at `Oct 31`, `Dec 2026 vs Nov 2026` by week, and `2025 vs 2024`: 0 clipped hover cards, 0 truncated lines, and 0 overlapping ticks or chart headings.
- held: Attack 7 — `metricPlotDefinitionOf` scene geometry (`createChartScene`): `2025 vs 2024` cleanly splits the chosen line into `[59, 306]` segments beside one continuous `[366]` earlier line; single-day calendar match (`2025-03-01` vs `2025-02-01`) draws flat horizontal lines on both sides; an isolated partial earlier point renders its decorative dot (`fillOpacity: 0.4`).
- held: Attack 8 — Differential check against `$BASE` (`b3f38aeb`) with `release_date_range_picker` off and equal-day windows across 36 `(window, grouping, mode)` combinations: 0 diffs in `earlierRangeOf`, hover cards, or y-axis scales.
- held: Attack 9 — Interactive concurrency and overlay placement in happy-dom (`<App />`): toggling Compare OFF while cursor sits on slot 31 (`Oct 31`) resets the cursor and live region with 0 React errors; `HistoryStartLine` on `2025-03-01` in `2025 vs 2024` sits at slot `60/365` (`16.44%`), and an earlier-year upload (`2024-02-29`) produces no upload marker.
- held: Attack 10 — Edge inputs: negative estimated revenue (`-50`) on an unmatched earlier-only day (`2025-10-31`) widens the combined y-scale bottom to `-50`; an empty `earlier` array yields `selected.length` slots with all `earlier: null`.
- cleared: `apps/web/src/chart-pairing.ts:59-86` (`laidInOrder` termination) — every branch increments `s` or `e` (or both) while bounded by `selected.length` and `earlier.length`, so the loop always terminates in at most `selected.length + earlier.length` steps.
- cleared: `apps/api/src/channel-summary.ts:243-267` (`earlierDailyWithHistory` failure isolation and empty `countedDays`) — a failed read is caught, reported, and returns `days` unchanged without refusing the summary or earlier totals; empty `countedDays` returns early in `withHistoryOf` at `apps/api/src/channel-history.ts:103-105`.
- cleared: `apps/web/src/MetricCharts.tsx:747-748` (`NumbersTable` isolation) — `<NumbersTable>` receives `periods`, never `slotPeriods`, so unmatched earlier days never enter the numbers table.
- cleared: `apps/web/src/CursorPlot.tsx:30-41` (`HoverCardValues` key collision) — keys use `` `${index}-${label}` ``, preventing stale DOM lines when both sides share a partial count such as `"18 of 31 days"`.
- cleared: `apps/api/src/channel-summary.ts:456-486` (`earlierCounted` on `too_new` channels) — when `earlierPlan` carries `tooNew`, `earlierDays` is `undefined`, leaving `earlierCounted = null` and skipping both earlier history reads.

## Verdict

**Not ready to merge:** 2 MEDIUM breaks (merge blockers) and 2 LOW breaks (follow-ups).

- **Merge blockers (MEDIUM):**
  - Finding 1 (`MetricCharts.tsx`, `chart-pairing.ts`): gate `earlierPeriods` / `slots` / `earlierCharts` on whether any shown chart draws an earlier line, and stop leaking `heldOf(earlierPeriod, history)` when `pairedHoverOf` runs with `name === null`.
  - Finding 2 (`MetricCharts.tsx`, `chart-pairing.ts`): label calendar-matched week x-axis ticks from each week's first held day so months preceded by a Monday-ending month never repeat the same date at both ends of the axis.
- **Follow-ups (LOW):**
  - Finding 3 (`chart-pairing.ts`, `chart-grouping.ts`): forward `locale` to `periodNameOf` and `periodHoverOf`.
  - Finding 4 (`packages/api-types/src/earlier-range.ts`): guard `sameDayMonthsAfter` and `daysInMonth` around year `0000`.

## Remediation, 2026-12-17

| Finding    | Commit                                                                                      | Proof                                                                                                                                                                                                                                                                                                                                                                                                                        | Comments added                                                                                                                                                                                         | Verify verdict                               |
| ---------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| 1 (MEDIUM) | `30bf1706` Keep a chart's own points when no chart shown draws the earlier line             | red→green: `pnpm exec vitest run apps/web/src/earlier-line.test.ts -t "draws no earlier line under a calendar"` (3 tests: revenue alone on November against October and impressions alone on 2025 against 2024 each equal their comparison-off points; revenue stacked under engaged views on December 2026 by week reads no earlier partial count at 30 November), and `repro/01-no-earlier-line-phantom-slots.test.ts` 3/3 | 0 in production: the 2 comment lines in the diff are the existing stillstats#281 note on `earlierDrawn`, moved with its line. 3 JSDoc lines on the new test helpers, as the file documents each helper | fixed (one `pr-review-finder` disprove pass) |
| 2 (MEDIUM) | `ff470f7a` Name each matched week's tick by its first day, so the axis never repeats a date | red→green: `pnpm exec vitest run apps/web/src/earlier-line.test.ts -t "by week"` (December 2026 against November 2026 and September 2026 against August 2026: every tick names a different date; the comparison-off guard keeps the first tick on Monday 30 November), and `repro/02-duplicate-week-axis-label.test.ts` 2/2                                                                                                  | 4 JSDoc lines on the exported `pairedAxisNameOf`, as every export in `chart-pairing.ts` has one, stating why a matched week moves off its Monday. 1 on the test helper                                 | fixed (same pass)                            |
| 3 (LOW)    | not worked                                                                                  | none                                                                                                                                                                                                                                                                                                                                                                                                                         | none                                                                                                                                                                                                   | deferred: LOW tail, per the skill            |
| 4 (LOW)    | not worked                                                                                  | none                                                                                                                                                                                                                                                                                                                                                                                                                         | none                                                                                                                                                                                                   | deferred: LOW tail, per the skill            |

Full checks before each commit, both green: `pnpm lint && pnpm typecheck && pnpm build && pnpm test`, `pnpm test:browser` (284 steps), `pnpm flags check`, and `pnpm test` with `STILLSTATS_SUITE_FLAGS` set to `apps/api/flags/production.json` and to `staging.json`.

The verify pass ran the two fixes against a matrix of 785 calendar-matched ranges under every grouping (3,140 cases, 2020 to 2045, including a 54-week year): no repeated week tick, and no difference from `axisNameOf` without a match or under Day, Month and Quarter. It raised two notes it did not count as defects:

- The `activeEarlier` gate reads `drawnAndShown`, while `plotsOf` can still drop a card (revenue also needs `total.currency`). A card in both lists that drew no plot would keep the earlier-only places for a stacked chart with no earlier line. No route was found where revenue days arrive without a currency. Gating on the plots themselves is circular, since the plots need the earlier scales.
- Pre-existing: on January 2030 against December 2029 by week, the earlier-only last tick reads `Dec 31` with no year, as that period's `acrossYears` comes from the earlier range alone. The axis before this round had the same missing year.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Finding 1, solo charts: the charts pair with the earlier range only while at least one chart shown draws the earlier line (`activeEarlier` in `MetricCharts.tsx`), so with none every place, earlier period and earlier scale is the comparison-off one. This follows the review's recommended diff and the existing stillstats#281 rule that a chart draws the earlier line only where the earlier days draw that chart.
- Finding 1, stacked charts: the smallest honest fix keeps one shared axis and cursor for every plot. A chart with no earlier line keeps the earlier-only places, its own line has a gap there as every chosen line does, and its card keeps the place's date and "No matching ..." but not the earlier side's partial count, which now follows only the earlier figure it describes (`pairedHoverOf`). Dropping the places per plot was rejected: its points would sit under other dates than the plot above.
- Finding 2: matched week ticks are named by the first held day, as `spanOf` already titles the hover card, through a new `pairedAxisNameOf` in `chart-pairing.ts`. `axisNameOf` and `axisTicksOf` are untouched, so non-matched views keep the Monday rule.
- The repros under `repro/` stay as the reviewer wrote them; the new tests in `earlier-line.test.ts` are their suite form.
