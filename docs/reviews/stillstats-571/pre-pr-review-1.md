# Pre-PR review: stillstats#571 Phone chart-first channel screen (adversarial)

**Branch:** `stillstats-571-phone-chart-first` vs `origin/main` (merge-base `ac90f21941049f202b7959a6f0dc64212913aea0`, Merge pull request #581 from nick-vogel/stillstats-570-phone-controls-bar)
**Reviewed at:** HEAD `433bab4f8443713fd1630e8eea54e09b3658e59f` (stillstats#571 code review pass 2 (Gemini re-check): converged), 0 uncommitted changes, 13 files total, +1163 / −35
**Reviewed against:** [stillstats#571](https://github.com/nick-vogel/stillstats/issues/571), parent [stillstats#568](https://github.com/nick-vogel/stillstats/issues/568), `docs/research/filters-and-controls.md` ("C. Chart first"), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-19
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                                     | Method                                                                                                                                                                                                                               | Result                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: branch and related unit suites                                                                                                                                                                                                     | `pnpm exec vitest run apps/web/src/phone-controls-bar.test.ts apps/web/src/phone-chart-first.test.ts apps/web/src/summary-grid.test.ts` at HEAD                                                                                      | 41 of 41 passed                                                                                                                                                                                                                                     |
| Setup: real browser                                                                                                                                                                                                                       | Built `@creator-analytics/web` with `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build`, served from `apps/site/test/screenshot/stub-api.ts`, drove real headless Chrome over CDP | Ran every Chrome probe below                                                                                                                                                                                                                        |
| Attack 1: Focus preservation on DOM reorder (RPM detail toggle, Subscribers toggle, turning off sole charted figure, `.chart-toggles` moving `charts` card, real mouse/touch/Space, 40rem resize across 7 controls + open card toggletip) | Real headless Chrome CDP probes at `375x812` and `720x450` <-> `375x812`                                                                                                                                                             | Held: focus stayed on the pressed or focused control (and inside open card toggletip) in every case                                                                                                                                                 |
| Attack 2: Unchartable metric cards under "Add a chart" (no revenue consent, free tier / no stored history, paid channel on 2025 with all drawable charts on)                                                                              | Real Chrome (`docs/reviews/stillstats-571/repro/add-chart-unchartable-chrome.ts`) and happy-dom (`docs/reviews/stillstats-571/repro/add-chart-unchartable.test.ts`)                                                                  | **Broke**: `"Add a chart"` (`h2.summary-add-chart`, and its placeholder `div`) renders even when zero cards under it can add a chart                                                                                                                |
| Attack 3: Placeholder vs landed layout shift and `.summary-grid > :empty` interaction                                                                                                                                                     | Real Chrome with CDP `Fetch.enable` holding `GET /api/channels/.../summary` at `375x812` and `320x568`                                                                                                                               | Held: `0.0px` vertical shift (`dTop: 0`) across every card from `engagedViews` through `numbersTable`; placeholder `.summary-add-chart` renders `display: block` at `18.9px` matching landed `h2`                                                   |
| Attack 4: 40rem breakpoint boundary (`639px` vs `640px` vs `720px` 200% zoom vs `1440px`)                                                                                                                                                 | Real Chrome at `639`, `640`, `720` (`deviceScaleFactor: 2`), `1440` with flag on                                                                                                                                                     | Held: `639px` takes chart-first; `640px`, `720px` and `1440px` keep saved order with no `"Add a chart"` and no overflow                                                                                                                             |
| Attack 5: Narrow phone widths (`320x568`, `360x640`, `375x812`), dark mode, Lifetime (compare off), `format=live`, Revenue only without consent                                                                                           | Real Chrome probes                                                                                                                                                                                                                   | Held: no overflow, no heading clipping, dark mode `h2` styles match chart headings, Revenue only without consent keeps saved order                                                                                                                  |
| Attack 6: After-publish window (`window=first7`), fallback chart active (`chartChoice: ['impressions']` on free tier), 0-day summary (`daily: []`), duplicate card types in a saved layout                                                | Real Chrome + happy-dom probes                                                                                                                                                                                                       | Held: after-publish shows launch chart with no `"Add a chart"`; fallback card stays `aria-disabled` and pressing Watch hours replaces fallback cleanly; 0-day summary keeps saved order; duplicate card types emit a single `"Add a chart"` heading |
| Attack 7: Revenue + RPM toggle matrix and `chart_toggled` tracking events (including 40rem resize)                                                                                                                                        | happy-dom unit probe with mocked `track`                                                                                                                                                                                             | Held: revenue card stays in lead while either revenue or RPM is on, returns in saved order when both turn off, sends only `chart_toggled` and zero events on resize                                                                                 |
| Attack 8: Edit mode at `1024x768` resized straight to `375x812` (crossing 48rem and 40rem)                                                                                                                                                | Real Chrome probe                                                                                                                                                                                                                    | Held: edit mode closes cleanly and chart-first order takes over with no edit controls left mounted                                                                                                                                                  |
| Attack 9: `SummaryGrid` called with `edit` and `addChart` together                                                                                                                                                                        | Code inspection of all `SummaryGrid` callers                                                                                                                                                                                         | Cleared: only `ChannelSummaryFigures` passes `addChart`, gated by `phone && !edit`                                                                                                                                                                  |
| Attack 10: `ControlsBar` regression from moving `useWideViewport` to `wide-viewport.ts`                                                                                                                                                   | `apps/web/src/phone-controls-bar.test.ts` (8 of 8 passed) + real Chrome 40rem transitions                                                                                                                                            | Held                                                                                                                                                                                                                                                |
| Attack 11: Failure paths and concurrency (`PUT /api/me/preferences` 500, refused summary read, rapid sequential card presses before save settles, browser Back/Forward)                                                                   | happy-dom + real Chrome probes                                                                                                                                                                                                       | Held: refused summary renders alert with no `"Add a chart"`; failed preference save does not crash; two presses while `PUT` is held add both charts in layout order; Back/Forward restores chart-first order cleanly                                |
| Attack 12: Scroll position and `.card-info` toggletip hit target on cards under "Add a chart"                                                                                                                                             | Real Chrome probes (scroll + click, real touch tap, click `.card-info`)                                                                                                                                                              | Held: tapping a card scrolls the moved card into view (`inView: true`); clicking `.card-info` opens the toggletip without toggling the chart                                                                                                        |

**Overall:** The phone chart-first ordering, focus preservation on DOM moves, placeholder-to-landed parity (`0.0px` shift), 40rem boundary, edit-mode exit, and event tracking hold up in real headless Chrome and happy-dom. One break: `chartFirstOrderOf` renders the `"Add a chart"` heading (and its placeholder box) whenever any uncharted metric card exists, even when none of those cards can draw a chart (no revenue consent, unmonetized or zero-revenue range, free tier without stored history, or a paid channel viewing 2025 before history starts). Pass the available charts into `chartFirstOrderOf` so `"Add a chart"` only renders when at least one remaining metric card can actually add a chart, then merge.

## Confirmed Issues

### 1. "Add a chart" renders when no remaining metric card can add a chart — MEDIUM

- **Location:** `apps/web/src/summary-grid.ts:162-175`, `apps/web/src/ChannelSummaryFigures.tsx:298`, `apps/web/src/ChannelSummaryFigures.tsx:380-391`
- **Attribution:** Introduced by `a67aaf66` (`stillstats#571 On a phone, the channel screen puts the charted figure first, with Add a chart`). On `$BASE` (`ac90f21941049f202b7959a6f0dc64212913aea0`), `git show ac90f219:apps/web/src/summary-grid.ts` has no `chartFirstOrderOf` or `addChartHeading`; `git log --oneline --reverse -S'chartFirstOrderOf' ac90f219..HEAD` names `a67aaf66`.
- **Real-world trigger:** Two common user paths on a phone below 40rem with `release_phone_controls` on:
  1. **Custom layout on first load:** A creator on a channel without revenue consent (or unmonetized, or in a zero-revenue date range) with a custom layout holding `engagedViews`, `charts` and `revenue` — or a free-tier creator (or a paid creator viewing `2025` before stored history starts) with `engagedViews`, `charts`, `impressions` and `ctr` — opens the channel screen. Every card under the `"Add a chart"` heading is a static message card (`"Revenue needs your consent."` with a consent button, or `"No stored history in this range"`) with no chart toggle; nothing under `"Add a chart"` can add a chart.
  2. **Default `Everything` layout on a free channel or on `2025`:** A creator toggles on the drawable charts (`engagedViews`, `watchTime`, `revenue`, `views`, `subscribersGained`, `averageViewDuration`, `subscribers`). Only `impressions` and `ctr` remain uncharted, both showing `"No stored history in this range"`, yet `"Add a chart"` still renders above them with zero addable charts.

**Evidence**

```ts
// apps/web/src/summary-grid.ts:162-175
export function chartFirstOrderOf<Item extends { type: CardType; key: string }>(
  items: readonly Item[],
  shown: readonly ChartCard[],
): { items: Item[]; addChartKey: string | null } | null {
  if (shown.length === 0 || !items.some(({ type }) => type === 'charts')) return null
  const charted = ({ type }: Item) => cardChartsOf(type).some((chart) => shown.includes(chart))
  const lead = items.filter(charted)
  const charts = items.filter(({ type }) => type === 'charts')
  const add = items.filter((item) => !charted(item) && isMetricCard(item.type))
  const rest = items.filter(
    (item) => !charted(item) && item.type !== 'charts' && !isMetricCard(item.type),
  )
  return { items: [...lead, ...charts, ...add, ...rest], addChartKey: add[0]?.key ?? null }
}
```

**Failure mode** — `chartFirstOrderOf` sets `addChartKey: add[0]?.key ?? null` solely from `isMetricCard(item.type)` without checking whether any card in `add` has a chart that can draw (`choice.charts` in `SummaryFiguresView`, `chartsExpectedOf(...)` in `ChannelSummaryPlaceholder`). In real headless Chrome at `375x812` (`add-chart-unchartable-chrome.ts`), both a custom layout (`engagedViews`, `charts`, `revenue`, `impressions`, `ctr`) on a free unconsented channel and the default `Everything` layout on `2025` (paid sample channel, all 7 drawable charts on) render `<h2 class="summary-add-chart">Add a chart</h2>` with `toggleableUnderHeading: 0`. In happy-dom (`add-chart-unchartable.test.ts`), the same happens on the placeholder `<div class="summary-add-chart" aria-hidden="true" />` before the summary lands for an unconsented `revenue` card as well as after landing.

**Recommended fix** — accept an optional `available?: readonly ChartCard[]` in `chartFirstOrderOf` and emit `addChartKey` only when at least one card in `add` has a chart in `available` (keeping the saved card order of `add` intact so unchartable cards do not jump around or scramble `Everything` when other metric cards remain addable). Pass `choice?.charts` from `SummaryFiguresView` and `chartsExpectedOf(...)` from `ChannelSummaryPlaceholder`.

```diff
--- a/apps/web/src/summary-grid.ts
+++ b/apps/web/src/summary-grid.ts
@@ -162,6 +162,7 @@ export const addChartHeading = 'Add a chart'
 export function chartFirstOrderOf<Item extends { type: CardType; key: string }>(
   items: readonly Item[],
   shown: readonly ChartCard[],
+  available?: readonly ChartCard[],
 ): { items: Item[]; addChartKey: string | null } | null {
   if (shown.length === 0 || !items.some(({ type }) => type === 'charts')) return null
   const charted = ({ type }: Item) => cardChartsOf(type).some((chart) => shown.includes(chart))
@@ -171,5 +172,12 @@ export function chartFirstOrderOf<Item extends { type: CardType; key: string }>(
   const rest = items.filter(
     (item) => !charted(item) && item.type !== 'charts' && !isMetricCard(item.type),
   )
-  return { items: [...lead, ...charts, ...add, ...rest], addChartKey: add[0]?.key ?? null }
+  const addable =
+    available === undefined
+      ? add.length > 0
+      : add.some(({ type }) => cardChartsOf(type).some((chart) => available.includes(chart)))
+  return {
+    items: [...lead, ...charts, ...add, ...rest],
+    addChartKey: addable ? (add[0]?.key ?? null) : null,
+  }
 }
```

```diff
--- a/apps/web/src/ChannelSummaryFigures.tsx
+++ b/apps/web/src/ChannelSummaryFigures.tsx
@@ -29,7 +29,7 @@ import { useChartToggles } from './chart-choice.ts'
 import { endedText } from './history.ts'
 import { EmptyGrid, LayoutChoice } from './LayoutChoice.tsx'
 import { loadingText } from './loading.ts'
-import { chartOrderOf, chartsHeldOf } from './metric-charts.ts'
+import { chartOrderOf, chartsExpectedOf, chartsShownOf } from './metric-charts.ts'
 import type { MetricSet } from './metric-set.ts'
```

```diff
--- a/apps/web/src/ChannelSummaryFigures.tsx
+++ b/apps/web/src/ChannelSummaryFigures.tsx
@@ -295,7 +295,7 @@ function SummaryFiguresView({
     </p>
   )
   const placed = summaryGridOf(layoutOf(saved), view, edit)
-  const chartFirst = phone && !edit ? chartFirstOrderOf(placed, shown) : null
+  const chartFirst = phone && !edit ? chartFirstOrderOf(placed, shown, choice?.charts) : null
```

```diff
--- a/apps/web/src/ChannelSummaryFigures.tsx
+++ b/apps/web/src/ChannelSummaryFigures.tsx
@@ -377,17 +377,19 @@ function ChannelSummaryPlaceholder({
   // The charts' and their toggles' places follow the layout's cards, as they land (stillstats#394).
   const chartOrder = chartOrderOf(layoutOf(saved).cards)
   const places = summaryPlacesOf(layoutOf(saved))
+  const expected = chartsExpectedOf(
+    metricSetOf(saved),
+    revenueConsented,
+    chartOrder,
+    subscribersCard,
+  )
   const chartFirst = phone
     ? chartFirstOrderOf(
         places,
-        chartsHeldOf(
-          chartChoiceOf(route, saved),
-          metricSetOf(saved),
-          revenueConsented,
-          chartOrder,
-          subscribersCard,
-        ),
+        chartsShownOf(chartChoiceOf(route, saved), expected),
+        expected,
       )
     : null
```

**Remediation brief**

- **Design intent:** Below 40rem with `release_phone_controls` on, the channel screen puts charted figures and the charts card first, then the remaining metric cards in saved layout order, then trailing non-metric cards (`subscribers`, `getMoreViews`, `numbersTable`) in saved order. The `"Add a chart"` heading introduces remaining metric cards whose chart a press can add; because trailing cards have no heading of their own, moving unchartable metric cards into `rest` would scramble saved layout order without separating them visually whenever other toggleable metric cards exist. Keeping `add` in saved layout order and suppressing `addChartKey` when none of `add` has a chart in `available` (`choice.charts` when landed, `chartsExpectedOf(...)` in the placeholder) preserves saved card order while never showing a dead `"Add a chart"` heading. Note `chartsHeldOf(choice, metrics, revenueConsented, chartOrder, subscribersCard)` in `apps/web/src/metric-charts.ts:786-794` is identically `chartsShownOf(choice, chartsExpectedOf(...))`, so computing `expected` once in `ChannelSummaryPlaceholder` keeps the placeholder's `shown` calculation identical.
- **Full surface:**
  - `apps/web/src/summary-grid.ts:162-175` (`chartFirstOrderOf`, update signature, `addChartKey` condition, and JSDoc)
  - `apps/web/src/ChannelSummaryFigures.tsx:32` (import `chartsExpectedOf` and `chartsShownOf` from `./metric-charts.ts` in place of `chartsHeldOf`)
  - `apps/web/src/ChannelSummaryFigures.tsx:298` (pass `choice?.charts` to `chartFirstOrderOf`)
  - `apps/web/src/ChannelSummaryFigures.tsx:357-391` (compute `expected` via `chartsExpectedOf`, pass `chartsShownOf(chartChoiceOf(route, saved), expected)` and `expected` to `chartFirstOrderOf`, and update the JSDoc mention of `chartsHeldOf`)
  - `apps/web/src/summary-grid.test.ts:272-357` (add unit tests for `chartFirstOrderOf` with `available` excluding all remaining metric cards vs including at least one)
  - `apps/web/src/phone-chart-first.test.ts` (port the 3 cases from `docs/reviews/stillstats-571/repro/add-chart-unchartable.test.ts`)
- **Must preserve:**
  - Saved card order of `add` and `rest` when at least one remaining metric card is addable (`apps/web/src/summary-grid.test.ts`, `apps/web/src/phone-chart-first.test.ts`, `apps/site/test/screenshot/browser-walk.ts`)
  - Default `available === undefined` behaviour in `chartFirstOrderOf` so existing `summary-grid.test.ts` callers pass unchanged
  - Zero vertical layout shift between `ChannelSummaryPlaceholder` and `SummaryFiguresView` for channels with revenue consent and stored history, and for channels without revenue consent (`revenueConsented = false`) where `chartsExpectedOf` already excludes `revenue` and `rpm`
  - Fallback behaviour when `shown` is empty or the layout has no `charts` card (`chartFirstOrderOf` still returns `null`)
  - `chartsHeldOf` in `apps/web/src/metric-charts.ts:786` (still used by `apps/web/src/Placeholder.tsx:231` and `apps/web/src/metric-charts.test.ts`)
- **Do not touch:**
  - `Subscribers` card staying in `rest` when uncharted (required by `#571`: "The Subscribers total, Get more views and the numbers table come after 'Add a chart', in the saved order")
  - `SummaryGrid`'s flatMap and key stability (Reviewed and Dismissed: focus stays on moved controls across toggles and 40rem resizes in real Chrome)
  - `.summary-grid > .summary-add-chart` CSS rules in `apps/web/src/app.css:1147-1156` (Reviewed and Dismissed: `0.0px` placeholder-to-landed height parity at `375px` and `320px`)
- **Fallback / failure case of the fix:** When `revenueConsented` is `true` on a channel/range with no stored history (for example a free channel or `2025` before history starts) and the only remaining metric cards are `impressions` and `ctr`, `ChannelSummaryPlaceholder` cannot know before the summary response lands that stored history is absent (`chartsExpectedOf` still includes `impressions` and `ctr`), so the placeholder still reserves the `18.9px` heading line and drops it on land — matching `MetricChartsPlaceholder`'s existing behaviour for stored-history charts. Separately, if a paid channel has stored history days with `impressions: 0` so `ctrCardOf` renders `"No impressions in this range"` without a card toggle while `daysCarryHistory` keeps `'ctr'` in `choice.charts`, `'ctr'` remains toggleable from the charts heading (`ChartToggles`), and leaving `available` on `ChartCard[]` matches `choice.charts`.
- **Proof:** Red against HEAD, must pass after fix:
  - Unit (happy-dom): `pnpm exec vitest run --config docs/reviews/stillstats-571/repro/vitest.config.ts --root .` (`docs/reviews/stillstats-571/repro/add-chart-unchartable.test.ts`, currently 3 of 3 failed)
  - Real browser (Chrome): `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-571/repro/add-chart-unchartable-chrome.ts` (both probes currently print `"break":true` and exit 1; must print `"break":false` and exit 0)

## Reviewed and Dismissed

- held: Focus preservation on DOM reorder across card toggles (`RPM` detail button, `Subscribers` toggle, turning off sole charted `Watch hours` card), `.chart-toggles` moving the `charts` card between index 1 and index 10, real CDP mouse click / touch tap / Space key, and `720x450` <-> `375x812` 40rem resizes on 7 controls plus an open card toggletip — real Chrome kept `document.activeElement` on the exact control (and inside the open toggletip) in every probe.
- held: Placeholder vs landed vertical alignment and `.summary-grid > :empty` CSS cascade — real Chrome with CDP `Fetch.enable` holding `/summary` measured `0.0px` `dTop` across all 13 children at `375x812` and `320x568`, with the empty placeholder `<div class="summary-add-chart" aria-hidden="true" />` computing `display: block` and `18.9px` height, matching the landed `h2`.
- held: 40rem breakpoint boundary (`639px` vs `640px` vs `720x450` at 200% zoom vs `1440x900`) — real Chrome applied chart-first at `639px` and kept saved order with no `"Add a chart"` heading and no horizontal overflow at `640px`, `720px`, and `1440px`.
- held: Narrow phone widths (`320x568`, `360x640`, `375x812`), dark mode, Lifetime (compare off), `format=live`, and Revenue only without consent — real Chrome showed no overflow, no heading clipping, matching `h2` typography/colour in dark mode, and saved order for Revenue only without consent.
- held: Edge inputs (`window=first7` after publish, fallback chart active with `chartChoice: ['impressions']` on free tier, 0-day summary `daily: []`, duplicate card types in a saved layout) — real Chrome and happy-dom kept after-publish on `LaunchChart`, kept the fallback button `aria-disabled` while allowing Watch hours to replace it cleanly, fell back to saved order on 0 days, and rendered a single `"Add a chart"` heading with duplicate cards.
- held: Revenue + RPM toggle matrix and OpenPanel event contract — happy-dom confirmed the revenue card stays in the lead group while either `revenue` or `rpm` is shown, returns to saved order between `watchTime` and `views` only once both turn off, and emits only `chart_toggled` with zero events on 40rem resize.
- held: Edit mode exited on resize from `1024x768` directly to `375x812` — real Chrome ended edit mode cleanly (`editBar: false`, `editingCards: 0`) and transitioned to phone chart-first order with no stale edit keys or `"Add a chart"` in edit mode.
- cleared: `apps/web/src/SummaryGrid.tsx:116-162` (`addChart` heading inside `if (edit)`) — `git grep` shows only `apps/web/src/ChannelSummaryFigures.tsx:298` and `:380` pass `addChart`, and `SummaryFiguresView` gates it on `phone && !edit` while `ChannelSummaryPlaceholder` never passes `edit`.
- held: `ControlsBar` refactor importing `useWideViewport` from `apps/web/src/wide-viewport.ts` — all 8 tests in `apps/web/src/phone-controls-bar.test.ts` passed and real Chrome 40rem transitions behaved identically.
- held: Failure paths and concurrency (`PUT /api/me/preferences` 500, refused summary read, two card presses while preference save is held, browser Back/Forward) — happy-dom and real Chrome rendered `<p role="alert">` with no `"Add a chart"` on refusal, kept working on failed save, applied both presses in layout order, and restored chart-first order across Back/Forward.
- held: Scroll position and `.card-info` toggletip hit target on cards under `"Add a chart"` — real Chrome scrolled the moved card into view after click and touch tap (`inView: true`), and clicking `.card-info` on Revenue opened its toggletip without toggling the chart.

## Verdict

Not ready to merge: **1 MEDIUM** break (merge blocker; 0 CRITICAL, 0 HIGH, 0 LOW). Fix finding 1 so `"Add a chart"` only renders when at least one remaining metric card can actually add a chart, verify both preserved repros turn green, and merge.

## Closure

| Finding                                                                | Verdict | Commit     | Check                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. "Add a chart" renders when no remaining metric card can add a chart | fixed   | `ceeb7cb6` | New unit and App tests red on the parent; the repros in `repro/` pass in happy-dom and headless Chrome; re-check in `pre-pr-review-2.md` found it closed with no regression |
