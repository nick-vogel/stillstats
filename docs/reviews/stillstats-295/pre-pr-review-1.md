# Pre-PR review: stillstats#295 An average view duration chart (adversarial)

**Branch:** `stillstats-295-average-view-duration-chart` vs `origin/main` (merge-base `13016166` Merge pull request #348 from nick-vogel/stillstats-294-subscribers-charts)
**Reviewed at:** HEAD `2b6dda7a30f82771649ebe8bfee7579053769dbd` (stillstats#295 review pass 1 finding P1: a Week grouping can leave the charts card with no way back to Day), clean worktree, 15 files total, +762 / −47. The branch is two commits: `9e28f18c` (stillstats#295 An average view duration chart) and the head. Source: `packages/api-types/src/preferences.ts`, and in `apps/web/src`: `cards.ts`, `chart-choice.ts`, `metric-charts.ts`, `metric-plot.ts`, `MetricCharts.tsx`, `ChannelSummaryFigures.tsx`. The other eight files are tests.
**Reviewed against:** stillstats#295 and its two acceptance criteria, with its parent stillstats#246 as the ticket quotes it; `AGENTS.md`; `.claude/rules/public-repository`, `row-level-security-tests` and `youtube-test-limits`. No prior review doc of this branch was read.
**Date:** 2026-12-10
**Reviewer:** Claude Fable 5.2 (effort level not shown to the session), adversarial pass

## What was verified and how

Every executed attack ran against the branch head, on Node 26.3.0 and vitest 5.1.2. Attacks 1 and 3 to 11 rendered `App` in happy-dom against the web app's fake API (`apps/web/src/fake-api.ts`), through a vitest config beside the tests (`docs/reviews/stillstats-295/repro/vitest.config.ts`) that reuses the repo's config with `globalSetup` cleared and `include` narrowed to the repro folder. Attacks 2 to 4 also called the real modules in the same runner. happy-dom lays nothing out, so no attack measured a height or a clipped line. The scratch tests that held are deleted; the two repros that broke are kept, with the harness they share.

| Check                                                                                               | Method                                                                                                                                                                                                                                                                                                                                              | Result                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: the suites the branch touches, on the head                                                   | `pnpm exec vitest run` on `average-view-duration-chart`, `cards`, `channel-summary`, `components`, `metric-charts`, `placeholder`, `preferences`, `chart-toggles` and `video-chart-toggles` of `apps/web/src`, with `globalSetup` cleared; then `pnpm exec vitest run apps/api/src/preferences.test.ts` with the repo's own config and its database | 638 of 638 passed in 9 files; 80 of 80 passed in the API file                                                                                                                                                                                                                |
| Setup: types and lint                                                                               | `pnpm typecheck`, `pnpm lint`                                                                                                                                                                                                                                                                                                                       | typecheck passed; lint exited 0 with no error                                                                                                                                                                                                                                |
| Setup: no private term in the commits (`.claude/rules/public-repository`)                           | `pnpm check:private --range origin/main..HEAD`, and `pnpm check:private` on the tree with this doc and its repro in it                                                                                                                                                                                                                              | both exited 0                                                                                                                                                                                                                                                                |
| Setup: the browser walk, `pnpm test:browser`                                                        | not run                                                                                                                                                                                                                                                                                                                                             | not run: it needs a build and Chrome, and no attack here depended on a measured height                                                                                                                                                                                       |
| 1. Under a Week grouping, the placeholder holds the chart places and the toggle places that land    | executed, 3 runs: the summary's read held then let go, with engaged views and average view duration chosen over 28 days, under Day, under a saved Week, and under `?group=week`                                                                                                                                                                     | **broke**: under Week it holds 2 chart places and the average view duration toggle's place; 1 chart and no such toggle land. Under Day both match. Confirmed issue 1                                                                                                         |
| 2. Edge figures on the line, the scale labels and the hover card                                    | executed, 2 runs on `metricChartsOf`, `scaleLabelsOf`, `averageViewDurationHoverOf` and `stackedSeries`: 3725, 59.6, 0 and 131 seconds as a running total; then every day 0, one day, 360,000 seconds, a negative figure, and `ar-EG`                                                                                                               | held: the line and the hover card stay each day's own ("1:02:05", "1:00", "0:00", "2:11") while watch time adds up (60, 120, 180, 240); labels "1:02:05" over "0:00"; all zero draws "0:00" over "0:00" on a domain of 0 to 1, as the views chart does; `ar-EG` reads "٢:١١" |
| 3. One day of the answer carries no figure, or carries null                                         | executed, 2 runs: `metricChartsOf` and `chartsDrawnOf` on mixed days, then the app with the chart alone chosen                                                                                                                                                                                                                                      | held: no line, the chart is not drawn, the card's label is no toggle, engaged views shows as the default                                                                                                                                                                     |
| 4. The groupings offered at their boundaries, with the chart alone in the set and with every metric | executed, 2 runs: `chartGroupingsOfferedOf` and `groupingInForceOf` at 0, 13, 14 and 200 days; then the app with a layout of the card, the charts card and the numbers table, a saved Week over 21 days and a saved Quarter over 200                                                                                                                | held: the chart alone offers Day only at every length, every metric offers Week from 14 days; the app draws by day with no "Group by" control, and turning the chart off shows the empty state                                                                               |
| 5. The flag off on a phone, with the chart in the address and the saved choice                      | executed at 375x812                                                                                                                                                                                                                                                                                                                                 | held: the engaged views and views chart shows, and the average view duration card's label is no button                                                                                                                                                                       |
| 6. Day to Week and back through the "Group by" control, with a press on another card under Week     | executed                                                                                                                                                                                                                                                                                                                                            | held: under Week the chart goes and its label is no toggle; the press saves `engagedViews, watchTime, averageViewDuration`; back under Day the chart returns, pressed                                                                                                        |
| 7. Under Week with the chart alone chosen, a press on the default chart shown in its place          | executed, 2 runs: under Day as the control, then under a saved Week                                                                                                                                                                                                                                                                                 | **broke**: the press changes nothing on screen, saves the same set and sends `chart_toggled` with `on: false`. Confirmed issue 2                                                                                                                                             |
| 8. Two presses on the card before the first save answers                                            | executed, with `PUT /api/me/preferences` held                                                                                                                                                                                                                                                                                                       | held: on, then off; the server ends with `engagedViews` alone, and the two events are on then off                                                                                                                                                                            |
| 9. Acceptance criterion 2 with a saved Running total and the chart alone shown                      | executed, with End on its plot                                                                                                                                                                                                                                                                                                                      | held: the heading and the plot's name are "Average view duration by day", the last point reads its own day's "1:42", the labels are "1:42" over "0:00". The running total note still shows under it                                                                          |
| 10. The save of a press on the card fails                                                           | executed, with the next `PUT /api/me/preferences` failed                                                                                                                                                                                                                                                                                            | held: the chart does not stay on, the server keeps the old set, the address is unchanged and the failed save notice shows                                                                                                                                                    |
| 11. A video's detail screen with the chart alone chosen, and a press there                          | executed, with a press on its watch hours toggle                                                                                                                                                                                                                                                                                                    | held: the default chart, two heading toggles, no average view duration toggle, and the press saves `watchTime, averageViewDuration`                                                                                                                                          |

**Overall:** The two acceptance criteria hold to the letter, at the edges tried and under both flags. Two breaks were proved, both LOW. The loading placeholder does not know that the average view duration chart draws by day only, so under a Week grouping it holds a chart and a toggle that never land. And a behaviour already on `main`, a press that changes nothing yet saves and sends an event, is now reachable a new way through that same by-day rule. Neither blocks the merge.

## Confirmed Issues

### 1. Under a Week, Month or Quarter grouping the charts placeholder holds the average view duration chart's place and its heading toggle's place, and neither lands — LOW

- **Location:** `apps/web/src/Placeholder.tsx:187-196`, through `chartsExpectedOf` and `chartsHeldOf` at `apps/web/src/metric-charts.ts:666` and `:685`
- **Attribution:** introduced. `git log --oneline --reverse -S'dayOnlyCharts' 13016166..HEAD` names `9e28f18c` (stillstats#295 An average view duration chart) alone. On the base, `git show 13016166:apps/web/src/metric-charts.ts | grep -n -A12 '^export function chartsDrawnOf'` shows `chartsDrawnOf` with no grouping parameter, so every chart the placeholder expected could land under any grouping. The branch gave the landed rule a grouping (`metric-charts.ts:553`, `:571`) and left the placeholder's rule without one.
- **Real-world trigger:** a creator with `release_chart_toggles` and `release_chart_grouping` on, whose saved grouping is Week (or who opens a link with `group=week`), and whose chart choice holds the average view duration chart beside another chart. Every load of the channel summary over a range of 14 days or more then holds one chart place more than lands, 6rem by `app.css`'s rule for each chart after the first, plus its heading, so the charts card shrinks when the numbers land. With any choice, the heading toggle row holds one place more than lands. LOW: a page that moves once on load, no number wrong. The height was not measured, as happy-dom lays nothing out.

**Evidence** — `apps/web/src/Placeholder.tsx:187-196`:

```ts
  const expected = toggles
    ? chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard)
    : []
  ...
  const held = toggles
    ? chartsHeldOf(chartChoiceOf(route, saved), metrics, revenueConsented, charts, subscribersCard)
    : []
```

Neither call reads the grouping, where the landed charts do (`apps/web/src/MetricCharts.tsx:520`, `apps/web/src/chart-choice.ts:138`).

**Failure mode** — saved `{ chartChoice: ['engagedViews', 'averageViewDuration'], chartGrouping: 'week' }`, 28 days that each carry the figure. The repro prints `"held":{"charts":2,"timedToggle":true},"landed":{"charts":1,"timedToggle":false}`, with the landed heading "Engaged views" alone. The same with nothing saved and `?group=week` in the address. Under Day it prints 2 and 2, so the difference is the grouping's.

**Recommended fix** — give the placeholder's rule the grouping the page expects to be in force, and leave the by-day charts out of it under any other grouping, as `chartsDrawnOf` does. This diff was not executed, as the worktree stays as found in this pass; the Proof command checks it.

```diff
--- a/apps/web/src/metric-charts.ts
+++ b/apps/web/src/metric-charts.ts
@@ export function chartsExpectedOf(
   metrics: MetricSet,
   revenueConsented: boolean,
   charts: readonly ChartCard[] = chartCards,
   subscribersCard = false,
+  grouping: ChartGrouping = 'day',
 ): ChartCard[] {
   const inSet = chartsInSetOf(metrics, subscribersCard)
   const earning = (card: ChartCard) => card === 'revenue' || card === 'rpm'
   return chartCards.filter(
-    (card) => charts.includes(card) && inSet[card] && (revenueConsented || !earning(card)),
+    (card) =>
+      charts.includes(card) &&
+      inSet[card] &&
+      (revenueConsented || !earning(card)) &&
+      (grouping === 'day' || !dayOnlyCharts.includes(card)),
   )
 }
 
+export function chartGroupingExpectedOf(
+  chosen: ChartGrouping,
+  dayCount: number | null,
+  metrics: MetricSet,
+  revenueConsented: boolean,
+  charts: readonly ChartCard[] = chartCards,
+  subscribersCard = false,
+): ChartGrouping {
+  const expectedBy = (grouping: ChartGrouping) =>
+    chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard, grouping).length > 0
+  const byDay = expectedBy('day')
+  const ranged = dayCount === null ? chartGroupings : groupingsOfferedOf(dayCount)
+  return groupingInForceOf(
+    chosen,
+    ranged.filter((grouping) => !byDay || expectedBy(grouping)),
+  )
+}
+
 export function chartsHeldOf(
   choice: readonly ChartCard[] | undefined,
   metrics: MetricSet,
   revenueConsented: boolean,
   charts: readonly ChartCard[] = chartCards,
   subscribersCard = false,
+  grouping: ChartGrouping = 'day',
 ): ChartCard[] {
-  return chartsShownOf(choice, chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard))
+  return chartsShownOf(
+    choice,
+    chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard, grouping),
+  )
 }
--- a/apps/web/src/numbers-table.ts
+++ b/apps/web/src/numbers-table.ts
+export function windowDaysOf(choice: WindowChoice): number | null {
+  if (choice.window === 'lifetime') return null
+  return choice.window === 'custom' ? rangeDaysOf(choice.range) : videoWindowDays[choice.window]
+}
+
 export function numbersTableRowsOf(choice: WindowChoice, sources: boolean): number {
   const box = numbersTableBoxRowsOf(sources)
-  if (choice.window === 'lifetime') return box
-  const days =
-    choice.window === 'custom' ? rangeDaysOf(choice.range) : videoWindowDays[choice.window]
+  const days = windowDaysOf(choice)
+  if (days === null) return box
   return box - shownBodyRows + Math.min(days, shownBodyRows)
 }
--- a/apps/web/src/Placeholder.tsx
+++ b/apps/web/src/Placeholder.tsx
@@ export function MetricChartsPlaceholder({
   charts,
   uploadMarkers = true,
   subscribersCard = false,
+  grouped = false,
 }: {
@@
   subscribersCard?: boolean
+  grouped?: boolean
 }) {
   const { saved } = usePreferences()
   const mode = chartModeOf(route, saved)
   const metrics = metricSetOf(saved)
   const engagedViewsShown = metrics.has('engagedViews')
+  const grouping = grouped
+    ? chartGroupingExpectedOf(
+        chartGroupingOf(route, saved),
+        windowDaysOf(route),
+        metrics,
+        revenueConsented,
+        charts,
+        subscribersCard,
+      )
+    : 'day'
   const expected = toggles
-    ? chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard)
+    ? chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard, grouping)
     : []
@@
   const held = toggles
-    ? chartsHeldOf(chartChoiceOf(route, saved), metrics, revenueConsented, charts, subscribersCard)
+    ? chartsHeldOf(
+        chartChoiceOf(route, saved),
+        metrics,
+        revenueConsented,
+        charts,
+        subscribersCard,
+        grouping,
+      )
     : []
```

The three summary call sites then pass `grouped`, and `ChannelSummaryPlaceholder` takes it as a prop from its one caller. `metric-charts.ts` already imports `groupingsOfferedOf` from `chart-grouping.ts` and takes `groupingInForceOf` from the same file and `chartGroupings` from `@creator-analytics/api-types`; `Placeholder.tsx` takes `chartGroupingOf` from `preferences.ts` and `windowDaysOf` from `numbers-table.ts`.

**Remediation brief**

- **Design intent:** the placeholder holds what the landed charts take, so nothing moves when the numbers land (creator-analytics#509, stillstats#333; the `describe` at `apps/web/src/chart-toggles.test.ts` "the summary placeholder holds the places the landed charts take"). It is one rule for the placeholder and the landed charts (`chartsHeldOf`'s own doc comment): the placeholder reads the route and the saved preferences, the landed charts the days too. Where only the answer tells, such as whether the days carry revenue or the stored history, the placeholder holds the place and accepts the move. The grouping is not such a case: the address and the saved preference name it, and the window names its day count, Lifetime aside. The landed rule is `chartsDrawnOf` with the grouping in force, which `chartGroupingsOfferedOf` narrows so that no grouping empties the charts card while Day draws a chart; `chartGroupingExpectedOf` mirrors that with the expected charts in place of the drawn ones.
- **Full surface:** `apps/web/src/metric-charts.ts:666` (`chartsExpectedOf`) and `:685` (`chartsHeldOf`), with the new `chartGroupingExpectedOf` beside them; `apps/web/src/numbers-table.ts:310` (`numbersTableRowsOf`, which gives up its window day count to `windowDaysOf`); `apps/web/src/Placeholder.tsx:165-196` (the prop, the grouping, `expected`, `held`) and the doc comment above it, which names what each place follows; the call sites `apps/web/src/ChannelSummaryFigures.tsx:248` (`grouped` is in scope as `SummaryFiguresView`'s prop), `:362` and `:370` inside `ChannelSummaryPlaceholder` (`:336`), which needs a `grouped` prop from its caller at `:698`, where `grouped` is in scope and already passed on at `:715`. `apps/web/src/VideoDetail.tsx:511` passes none and stays by day, as the detail screen's charts are never grouped.
- **Must preserve:** with `release_chart_grouping` off, a saved Week or a `group=week` address changes nothing, as `MetricCharts` then offers Day alone (`MetricCharts.tsx:494-498`); that is why the placeholder needs the `grouped` prop and must not read the saved grouping without it. Every default stays `'day'`, so `apps/web/src/placeholder.test.ts` keeps its nine toggle places in Everything with nothing saved, and `apps/web/src/chart-toggles.test.ts` keeps "under a saved Week grouping, with release_chart_grouping on, it holds both upload marker rows" (engaged views and watch hours, two charts held and landed). `numbersTableRowsOf` returns what it returns today for every window. The detail screen's placeholder is unchanged. The placeholder for a layout of the average view duration card and the charts card alone, under a saved Week, keeps the chart's place, as the landed charts then draw by day (`average-view-duration-chart.test.ts`, "with the average view duration card the only chart in the layout").
- **The failure of the fix itself:** the window's day count is the expected one. A channel younger than its window, or a Lifetime shorter than the saved grouping holds, lands under a smaller grouping than the placeholder assumed, down to Day, and the chart then lands with no place held. That is the cost `numbersTableRowsOf` already accepts for a young channel, and it should be stated in the placeholder's doc comment, not compensated.
- **Do not touch:** the numbers table placeholder's row count, which also takes no grouping (`apps/web/src/numbers-table.ts:310`, unchanged from the base and not attacked here). The running total note under a by-day chart (attack 9 in Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-295/repro/vitest.config.ts --root . placeholder-day-only-chart` from the repo root. Now: 2 failed, 1 passed. After: 3 passed. The repro is `docs/reviews/stillstats-295/repro/placeholder-day-only-chart.test.ts`, with `harness.ts` beside it.

### 2. Under Week with the average view duration chart alone chosen, a press on the default chart shown in its place changes nothing, but saves the same set again and sends `chart_toggled` off — LOW

- **Location:** `apps/web/src/chart-choice.ts:144-149` (`choose` in `useChartToggles`)
- **Attribution:** pre-existing, exposed: the branch widens it. `git show 13016166:apps/web/src/chart-choice.ts | grep -n -A6 'function choose(card: ChartCard) {'` shows the same four lines on the base, and `git diff 13016166 -- apps/web/src/chart-choice.ts` does not touch them. The same behaviour is finding 1 of `docs/reviews/stillstats-342/pre-pr-review-1.md`, whose repro still fails on this head (`pnpm exec vitest run --config docs/reviews/stillstats-342/repro/vitest.config.ts --root . dead-default-toggle`: 4 failed). What this branch adds is a new way in: a chart that draws under Day alone, so a change of grouping, with no change of channel, screen or layout, leaves a chosen chart the screen cannot draw.
- **Real-world trigger:** a creator with both flags on chooses the average view duration chart alone, then picks Week in "Group by" over a range of 14 days or more. The summary shows engaged views as the default, its card and heading toggle pressed. A press on either does nothing visible. LOW: nothing on screen is wrong, the saved set is unchanged, and the cost is one extra save and a `chart_toggled` event that reports a chart turned off while it still shows.

**Evidence** — `apps/web/src/chart-choice.ts:144-149`:

```ts
  function choose(card: ChartCard) {
    const next = chartChoiceToggledOf(card, chosen, drawn)
    save(chartChoiceSaveOf(next))
    navigate(routeWithChartChoice(route, next))
    track(chartToggledEvent(card, !shown.includes(card)))
  }
```

**Failure mode** — saved `{ chartChoice: ['averageViewDuration'], chartGrouping: 'week' }`, 28 days. Before and after the press on the engaged views card the repro prints the headings `["Engaged views"]` and `"pressed":"true"`, with `"saves":[{"chartChoice":["averageViewDuration"]}]` and `"events":[{"name":"chart_toggled","metric":"engagedViews","on":false}]`. Under Day, the control, the same press turns engaged views on beside the chosen chart and sends `on: true`.

**Recommended fix** — a press that leaves the chosen set as it is saves nothing, writes no address and sends no event, as the flag-off `choose` already returns early on its own no-op (`apps/web/src/chart-choice.ts:71`, `if (card === chosen) return`). This diff was not executed.

```diff
--- a/apps/web/src/chart-choice.ts
+++ b/apps/web/src/chart-choice.ts
   function choose(card: ChartCard) {
     const next = chartChoiceToggledOf(card, chosen, drawn)
+    const same =
+      chosen !== undefined &&
+      next.length === new Set(chosen).size &&
+      next.every((chart) => chosen.includes(chart))
+    if (same) return
     save(chartChoiceSaveOf(next))
     navigate(routeWithChartChoice(route, next))
     track(chartToggledEvent(card, !shown.includes(card)))
   }
```

**Remediation brief**

- **Design intent:** the channel summary and a video's detail screen share one chart choice, so a press turns only its own chart on or off, a chosen chart this screen cannot draw stays chosen, and the default shown in its place is never saved beside it (stillstats#342, `chartChoiceToggledOf` at `apps/web/src/metric-charts.ts:638`). That rule is right and stays. Its one consequence is that a press on the default returns the set unchanged; the hook should then do nothing, where today it saves, writes the address and sends an event.
- **Full surface:** `apps/web/src/chart-choice.ts:144-149` alone. Both the cards (`apps/web/src/Cards.tsx:45-75`) and the charts card's heading toggles (`apps/web/src/ChartToggles.tsx:22`) press through this `choose`, on the summary and on a video's detail screen, so the one change covers every path: the three in the stillstats#342 repro and the Week path here.
- **Must preserve:** `chartChoiceToggledOf` itself is unchanged, with its tests in `apps/web/src/metric-charts.test.ts` ("a press on the default shown in place of a chart this screen cannot draw keeps that chart chosen", "a press on the only chart shown saves the empty set"). With nothing saved (`chosen` undefined) every press still saves, as its first press writes the default's set or the empty set. `apps/web/src/chart-toggles.test.ts` and `apps/web/src/video-chart-toggles.test.ts` hold the stillstats#342 rule end to end. Dropped on purpose, for an unchanged set only: the save of the same set, the write of that set into the address (today the first such press puts `card=averageViewDuration` in an address that had none), and the `chart_toggled` event.
- **The failure of the fix itself:** it adds no catch or fallback. The pressed toggle that cannot be turned off stays; whether the default should look pressed is the maintainer's decision, as the stillstats#342 review left it, and is not part of this fix.
- **Do not touch:** `chartsShownOf` and the default it shows in place of a choice the screen cannot draw (`apps/web/src/metric-charts.ts:622`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-295/repro/vitest.config.ts --root . dead-toggle-under-week` from the repo root. Now: 1 failed, 1 passed. After: 2 passed. The repro is `docs/reviews/stillstats-295/repro/dead-toggle-under-week.test.ts`. The stillstats#342 repro named under Attribution states the same rule for the older paths and should turn green with it; that was not executed with the fix.

## Reviewed and Dismissed

- held: attack 2, the edge figures. Ran `metricChartsOf`, `scaleLabelsOf`, `averageViewDurationHoverOf` and `stackedSeries.averageViewDuration` on 3725, 59.6, 0, 131, all zero, one day, 360,000 seconds, a negative figure and `ar-EG`. A negative figure reads "0:00" in the hover card and the label, and YouTube reports none.
- held: attack 3, one day with no figure or with null. Ran the pure rules and the app; the chart is not drawn and the label is no toggle, with no partial line.
- held: attack 4, the grouping boundaries. Ran `chartGroupingsOfferedOf` at 0, 13, 14 and 200 days and the app on a layout of the card alone. A week's point does carry its first day's figure (`periodsOf` gave 100 and 100), but no chart reads it under Week, as `chartsDrawnOf` leaves the chart out (`apps/web/src/metric-charts.ts:588`).
- held: attack 5, the flag off at 375x812. Ran the app with the chart in the address and the saved choice.
- held: attack 6, Day to Week and back. Ran the app through the "Group by" control with a press under Week; the chosen chart is kept and returns.
- held: attack 8, two presses with the first save held. Ran the app; on then off, in order.
- held: attack 9, acceptance criterion 2 under a saved Running total with the chart alone shown. Ran the app. The note "The running total adds the daily numbers, so its last point can differ from the totals above." shows under a chart that adds nothing; the ticket puts the difference in the heading, which says "by day", so this is the design and no break.
- held: attack 10, a failed save of the press. Ran the app with the next save failed.
- held: attack 11, a video's detail screen sharing the choice. Ran the app with a press on its watch hours toggle.
- cleared: the two reads of the grouping in force disagree, so a card toggles a chart the charts card does not draw. `apps/web/src/chart-choice.ts:133` and `apps/web/src/ChartModes.tsx:66` are the same expression over the same days and the same offered set (`ChannelSummaryFigures.tsx:209-217`, `:229`), and attack 6 ran both through a change.
- cleared: the new chart name in a saved choice breaks the database or the API. `packages/database/drizzle/0054_preferences_chart_choice.sql:7` checks only that the column is an array, `apps/api/src/preferences.ts:29` reads `chartCards`, and the API suite passed with its database.
- cleared: the card's label, now a button stretched over the whole card (`apps/web/src/app.css:919-923`), covers another control in the card. `apps/web/src/channel-summary.ts:269-274` gives the card a label and a number only, and `apps/web/src/card-notes.ts:33-45` gives it no note.
- cleared: the heading "Average view duration by day", its heading toggle or the card's label is clipped. The only `text-overflow: ellipsis` rules are at `apps/web/src/app.css:883`, `:2348`, `:2668` and `:4010`, on `.card .card-change`, `.launch-card-title`, `.bars-name` and the sidebar's lines, and `.chart-toggles` wraps (`:3391-3393`). Not measured in a browser.
- cleared: a layout with the card but no charts card makes the label a toggle with nothing to toggle. `apps/web/src/chart-choice.ts:151` returns no choice without the charts card.
- cleared: a day YouTube reports no row for carries no figure, so one quiet day hides the chart. `apps/api/src/channel-summary.ts:45-52` and `:307` fill such a day with zeros that include the figure, unchanged by this branch.
- cleared: a non-number from the API reaches the line. JSON carries no NaN, and null or a missing key reads as a day that carries none (`apps/web/src/metric-charts.ts:198-200`), which attack 3 ran.
- cleared: concurrency and failure paths in the pure rules (`chartHeadingOf`, `averageViewDurationOf`, `metricChartsOf`, `scaleLabelsOf`, `chartsDrawnOf`, `chartGroupingsOfferedOf`, `stackedSeries`, `plotsOf`). Each is synchronous and holds no state; the only asynchronous path the branch touches is the preferences save, which attacks 8 and 10 ran.
- not run: the web app from this branch saving the new chart name to an API image from before it, as during a deploy or after a rollback. It needs two releases side by side, which the runner here does not hold.

## Verdict

Two proven breaks, both LOW, and no MEDIUM or higher break. Nothing here blocks the merge. Finding 1 is a follow-up: under a Week, Month or Quarter grouping the charts placeholder holds the average view duration chart's place and its toggle's place, and neither lands. Finding 2 is a follow-up that belongs with finding 1 of the stillstats#342 review: a press that changes no chart should save nothing and send no event, and this branch adds one more way to reach it.
