# Pre-PR review: stillstats#866 Draw engaged views as a line on Studio's Views chart (adversarial)

**Branch:** `stillstats-866-chart-line` vs `origin/main` (merge-base `cecb5bcb841fcad832a55f670a6a872d642339e9`)
**Reviewed at:** HEAD `1e8d7da7e887ad8c7bc7bee50d62a8775e938ade` (`stillstats#866 pre-PR review 2, re-check`), 0 uncommitted changes at start, 30 files changed vs merge-base, +2332 / -47
**Reviewed against:** `nick-vogel/stillstats#866`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                                                                                                            | Method                                                                                   | Result                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Setup: extension and api-types suites                                                                                                                                            | `pnpm exec vitest run apps/extension packages/api-types`                                 | Passed (50 test files)                                 |
| Setup: extension typecheck                                                                                                                                                       | `pnpm --filter @creator-analytics/extension typecheck`                                   | Passed                                                 |
| Setup: flag registry and values files                                                                                                                                            | `pnpm flags check`                                                                       | Passed (all 3 flags present in staging and production) |
| Setup: public repository private-terms check                                                                                                                                     | `pnpm check:private`                                                                     | Passed                                                 |
| Attack 1: `scaleTopOf` and `withAsciiDigits` across all 770 Unicode `\p{Nd}` digits, 29 locales, and non-scale labels                                                            | Node module script + vitest harness (`scaleTopOf`, `withAsciiDigits`)                    | Held                                                   |
| Attack 2: `spanSincePublish` and `runningPoints` across DST spring-forward/fall-back, year boundaries, future/null `publishedAt`, `to <= from`, and 28 locales                   | Node module script + vitest harness (`spanSincePublish`, `runningPoints`)                | Held                                                   |
| Attack 3: `lastDayOn` and `linePoints` across year boundaries, leap-year 365-day spans, Pacific day rollover, and out-of-window days                                             | Node module script + vitest harness (`lastDayOn`, `linePoints`)                          | Held                                                   |
| Attack 4: `linePoints` / `runningPoints` with `length = 1`, negative `engagedViews`, or malformed `day` string                                                                   | Code trace of callers (`chart-line.ts:17-22`, `apps/api/src/daily-series.ts:10-24`)      | Cleared                                                |
| Attack 5: Switching `"Since published"` to `"First 24 hours"` while `placeRow` awaits `readVideos`                                                                               | Vitest repro `docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts` (test 1) | Broke (Confirmed Issue 1)                              |
| Attack 6: Slow local clock on `"Since published"` caching `worked.points = undefined` after clock catches up                                                                     | Vitest repro `docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts` (test 2) | Broke (Confirmed Issue 2)                              |
| Attack 7: Shifting a non-positioned chart holder relative to `host` containing block while `drawnFor` uses `chart.holder`                                                        | Vitest repro `docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts` (test 3) | Broke (Confirmed Issue 3)                              |
| Attack 8: Leaving `hub_overview` while Studio keeps `up.section` connected leaving `ResizeObserver` attached                                                                     | Vitest repro `docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts` (test 4) | Broke (Confirmed Issue 4)                              |
| Attack 9: In-flight `read-video-days` race across period switches (`7 days` -> `28 days` -> `First 24 hours`) and normal `ResizeObserver` resize (`600 -> 300`)                  | Vitest harness on `watchPage` + `videoAnalyticsPage`                                     | Held                                                   |
| Attack 10: `hubWindowOf` / `isSincePublish` More-menu month digits (`7月`) and month words (`December`), plus `hubViewsChartIn` truncated `<title>` ticks and inverted gridlines | Vitest harness on `watchPage` + `videoAnalyticsPage`                                     | Held                                                   |
| Attack 11: `readVideoDays` (`401` cache clearing, malformed `days`, unknown channel), `backgroundAnswerer` `www.youtube.com` isolation, and `releaseOf` synchronous throw        | Vitest harness on `createProductApi`, `backgroundAnswerer`, `releaseOf`                  | Held                                                   |
| Attack 12: Promise checks (`page-boundary.test.ts`, release flag default `false`, zero em-dashes in shipped copy, `#eb6834` contrast on `#ffffff` and `#0f0f0f`)                 | Vitest + Node check on `first-run.ts`, `surfaces/text.ts`, `privacy.html`, `render.ts`   | Held                                                   |

**Overall:** The chart scale math, date/time label verification, period parsing, API isolation, and page-boundary guard all held under adversarial testing across 29 locales, DST transitions, and in-flight days-read races. Four LOW-severity breaks were proved by execution in the surface lifecycle and caching layer: a stale `charted` guard when switching from `"Since published"` to an uncharted lifetime period during an async figure read, a sticky `undefined` memo in `pointsOf` when the local clock lags behind Studio's minute label, a mismatch between `drawnFor` measuring `chart.holder` and `renderChartLine` measuring `host`, and a `ResizeObserver` leak in `sweep()` if Studio keeps the Overview section connected when switching tabs. None is a merge blocker; all four are follow-up items.

## Confirmed Issues

### 1. Switching from `"Since published"` to `"First 24 hours"` during `readVideos` runs `chartLine.draw` on the uncharted period — LOW

- **Location:** `apps/extension/src/surfaces/analytics.ts:201-204`, `apps/extension/src/surfaces/analytics.ts:240-250`
- **Attribution:** Introduced by `02a13459` (`stillstats#866 Draw engaged views as a line on Studio's Views chart`); `git show cecb5bcb841fcad832a55f670a6a872d642339e9:apps/extension/src/surfaces/analytics.ts` has no `charted` or `chartLine`.
- **Real-world trigger:** Creator opens Studio's new video analytics page (`hub_overview`), selects `"Since published"` (triggering an async `readVideos({ window: 'lifetime' })`), and opens the `"More"` menu to pick `"First 24 hours"`, `"2026"`, or a month before `readVideos` returns.

**Evidence**

```ts
const stillOnPeriod = () => {
  const now = keyMetricsIn(document, url)?.period
  return now ? now.window === window && now.label === label : !header.isConnected
}
...
const isShown = typeof placement !== 'string' && placement.placement === 'shown'
if (isShown && charted && figureHost?.isConnected && stillOnPeriod())
  chartLine.draw({
    document,
    section: charted,
```

**Failure mode** — Both `"Since published"` (`charted = section`) and uncharted periods like `"First 24 hours"`, `"2026"`, and `"December"` (`charted = undefined`) map to the same `{ window: 'lifetime', label: 'Lifetime' }` in `periodOf(hubWindowOf(selected))`. When a pass starts on `"Since published"` and awaits `placeRow`, switching to `"First 24 hours"` before `readVideos` resolves still satisfies `stillOnPeriod()`, so line 240 invokes `chartLine.draw` with the stale `charted` section. On a cold lifetime days read this reads chart labels and fires a `read-video-days` request while `"First 24 hours"` is selected (expected `0`, received `1` in repro test 1). When `lifetime` days are already held in `viewsChartLine` (e.g., after a `viewsNumberRow` redraw on `"Since published"`), it immediately draws the `"Since published"` line onto `"First 24 hours"`, sets `data-chart-line` on the figure, and records `up.words = "First 24 hours"` so `sweep()` does not clear it until the next scheduled `place()` pass up to `250ms` later.

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/analytics.ts
+++ b/apps/extension/src/surfaces/analytics.ts
@@ -237,7 +237,13 @@ export function videoAnalyticsPage(options: SurfaceOptions): Surface {
             : undefined,
       })
       const isShown = typeof placement !== 'string' && placement.placement === 'shown'
-      if (isShown && charted && figureHost?.isConnected && stillOnPeriod())
+      if (
+        isShown &&
+        charted &&
+        keyMetricsIn(document, url)?.charted === charted &&
+        figureHost?.isConnected &&
+        stillOnPeriod()
+      )
         chartLine.draw({
           document,
           section: charted,
```

**Remediation brief**

- **Design intent:** `videoAnalyticsPage.place` places the engaged views figure for `period` (`window` + `label`) via `placeRow` and then, only when the currently selected period is one with daily points (`charted`), draws the chart line via `chartLine.draw`. Because `"Since published"` and uncharted More-menu periods share `{ window: 'lifetime', label: 'Lifetime' }`, the figure stays valid across the switch while chart drawing must re-check that the page is still on the charted period after `await placeRow(...)`.
- **Full surface:** `apps/extension/src/surfaces/analytics.ts:240` (the only call site of `chartLine.draw`).
- **Must preserve:** Keep `stillOnPeriod()` unchanged for `placeRow`'s `current` predicate (`apps/extension/src/surfaces/analytics.ts:201-208`) so the `"Lifetime"` figure still places immediately when switching between `"Since published"` and `"First 24 hours"`. Preserve all tests in `apps/extension/src/surfaces/analytics.test.ts` and `apps/extension/src/surfaces/chart-line.test.ts`.
- **Do not touch:** `hubWindowOf` and `isSincePublish` in `apps/extension/src/surfaces/analytics.ts:53-69` (cleared/held in Attack 10).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts -t "1\\."` (fails now: `expected 1 to be +0` for `read-video-days` on `"First 24 hours"`, and draws 1 line with `keyed = true` on the cached-days path; must pass after fix).

---

### 2. `pointsOf` caches `undefined` in `worked` without a time boundary, keeping `"Since published"` blank after a slow local clock catches up — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:49`, `apps/extension/src/surfaces/chart-line.ts:91-113`
- **Attribution:** Introduced by `02a13459` (`stillstats#866 Draw engaged views as a line on Studio's Views chart`); `chart-line.ts` did not exist at `cecb5bcb841fcad832a55f670a6a872d642339e9`.
- **Real-world trigger:** Creator opens `"Since published"` while their OS clock lags YouTube's server clock by 1–59 seconds across a minute boundary (normal NTP skew), so Studio's end-time label (e.g. `5:20 PM`) is one minute ahead of `Math.floor(Date.now() / 60_000)` (`5:19 PM`).

**Evidence**

```ts
let worked: { from: string; answer: VideoDaysRead; points: ChartPoint[] | undefined } | undefined
...
function pointsOf(
  { scaleLabels, dateLabels }: ViewsChart,
  answer: VideoDaysRead,
  { window, language }: { window: VideoWindow; language: string },
): ChartPoint[] | undefined {
  const from = JSON.stringify([scaleLabels, dateLabels, window, language])
  if (worked?.from === from && worked.answer === answer) return worked.points
```

**Failure mode** — When `Date.now()` is `2026-12-28T22:19:30Z` (`5:19 PM` local) and Studio's `"Since published"` chart ends at `"Dec 28, 2026, 5:20 PM"`, `spanSincePublish` returns `undefined` and `pointsOf` caches `{ from, answer, points: undefined }` with no timestamp. Two minutes later (`2026-12-28T22:21:30Z`), when `Date.now()` is past `5:20 PM` and DOM mutations or resizes invoke `draw()`, `worked.from === from && worked.answer === answer` still hits and returns `undefined`, so the line never draws (`lines().length === 0`, expected `1` in repro test 2) until Studio changes the chart labels or the creator switches periods. The same applies to `lastDayOn` across Pacific midnight.

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/chart-line.ts
+++ b/apps/extension/src/surfaces/chart-line.ts
@@ -46,7 +46,9 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
   /** The days last asked for: kept while the page stays on them, a failed read for a line's time. */
   let read: { key: string; at: number; answer?: VideoDaysRead } | undefined
   /** The points last worked out, and the labels and days they came from. */
-  let worked: { from: string; answer: VideoDaysRead; points: ChartPoint[] | undefined } | undefined
+  let worked:
+    | { from: string; answer: VideoDaysRead; points: ChartPoint[] | undefined; minute: number }
+    | undefined
   let up:
     | {
         host: HTMLElement
@@ -94,7 +96,12 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
     { window, language }: { window: VideoWindow; language: string },
   ): ChartPoint[] | undefined {
     const from = JSON.stringify([scaleLabels, dateLabels, window, language])
-    if (worked?.from === from && worked.answer === answer) return worked.points
+    const minute = Math.floor(Date.now() / 60_000)
+    if (
+      worked?.from === from &&
+      worked.answer === answer &&
+      (worked.points !== undefined || worked.minute === minute)
+    )
+      return worked.points
     const points = (() => {
       const top = scaleTopOf(scaleLabels, language)
       if (answer.state !== 'read' || top === undefined) return undefined
@@ -108,7 +115,7 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
       const lastDay = lastDayOn({ labels: dateLabels, length, now, language })
       return lastDay === undefined ? undefined : linePoints({ days, lastDay, length, top })
     })()
-    worked = { from, answer, points }
+    worked = { from, answer, points, minute }
     return points
   }
```

**Remediation brief**

- **Design intent:** `pointsOf` memoizes label parsing and point computation so repeated mutation passes do not re-run `Intl` formatting (especially `spanSincePublish`'s up to 1,440-minute scan, ~21ms on a miss). Valid `points` remain cached for the same labels and `answer`; an `undefined` miss must expire once the clock advances to a new minute so a time-boundary miss can recover without re-scanning on every mutation within the same minute.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:49`, `apps/extension/src/surfaces/chart-line.ts:91-113`.
- **Must preserve:** Do not drop memoization for `points === undefined` within the same minute, or a permanently unmatched `"Since published"` chart will re-run the 1,440-minute scan on every DOM mutation tick. Preserve `apps/extension/src/surfaces/chart-line.test.ts` and `apps/extension/src/surfaces/chart-scale.test.ts`.
- **Do not touch:** `spanSincePublish` backward-only window in `apps/extension/src/surfaces/chart-scale.ts:184-187` (held in Attack 2).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts -t "2\\."` (fails now: `expected [] to have a length of 1`; must pass after fix).

---

### 3. `drawnFor` measures offsets from `chart.holder`, while `renderChartLine` positions the SVG from `host` — HIGH, raised from LOW by the implementer

- **Raised on evidence (implementer, 2026-12-29):** the condition below is met. On full saves of Studio's page with Studio's own styles, in headless Chrome, `.aplos-chart-container` computes to `position: static`, and so does its parent; the nearest positioned ancestor is `ytcp-aplos-line-chart`. A 40px block put above the container moved the chart and left the line 40px too high, on "7 days" and "Since published". A shift of the whole component moves both, so only a shift inside it shows the defect.
- **Location:** `apps/extension/src/surfaces/chart-line.ts:162-178` (paired with `apps/extension/src/surfaces/render.ts:403-404, 435-438`)
- **Attribution:** Introduced by `02a13459` (`stillstats#866 Draw engaged views as a line on Studio's Views chart`); `chart-line.ts` did not exist at `cecb5bcb841fcad832a55f670a6a872d642339e9`.
- **Real-world trigger:** Unproven on live Studio because `studio.css` is not in the repository and Aplos `.aplos-chart-container` normally sets `position: relative` (in which case `host` moves with `chart.holder`). Capped at LOW: upgrade to HIGH if `getComputedStyle(document.querySelector('.aplos-chart-container')).position === 'static'` in real Studio during #866's hand check, because a shifted chart would then show the engaged views line at the wrong vertical height.

**Evidence**

```ts
// apps/extension/src/surfaces/render.ts:435-438
holder.append(host)
const origin = host.getBoundingClientRect()
svg.style.left = `${box.left - origin.left}px`
svg.style.top = `${box.top - origin.top}px`

// apps/extension/src/surfaces/chart-line.ts:162-168
const place = chart.holder.getBoundingClientRect()
const drawnFor = JSON.stringify([
  points,
  words,
  ...[box.left - place.left, box.top - place.top, box.width, box.height].map(Math.round),
])
if (up?.host.isConnected && up.figure === figure && up.drawnFor === drawnFor) return
```

**Failure mode** — `renderChartLine` explicitly computes `svg.style.left`/`top` relative to `host.getBoundingClientRect()` ("so it does not rest on how Studio lays the holder out"), whereas `viewsChartLine.draw` builds `drawnFor` relative to `chart.holder.getBoundingClientRect()`. When `chart.holder` does not establish a containing block (`host` lands at `(0, 0)` while `chart.holder` is at `(100, 400)`) and the chart shifts down by 80px (e.g., banner or card reflow), `box.top - place.top` stays `10`, `drawnFor` stays identical, and `draw()` skips redrawing, leaving `svg.style.top` stuck at `410px` instead of `490px` (repro test 3).

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/chart-line.ts
+++ b/apps/extension/src/surfaces/chart-line.ts
@@ -159,13 +159,18 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
         takeDown()
         return
       }
-      const place = chart.holder.getBoundingClientRect()
-      const drawnFor = JSON.stringify([
-        points,
-        words,
-        ...[box.left - place.left, box.top - place.top, box.width, box.height].map(Math.round),
-      ])
-      if (up?.host.isConnected && up.figure === figure && up.drawnFor === drawnFor) return
+      const drawnForOf = (origin: DOMRect) =>
+        JSON.stringify([
+          points,
+          words,
+          ...[box.left - origin.left, box.top - origin.top, box.width, box.height].map(Math.round),
+        ])
+      if (
+        up?.host.isConnected &&
+        up.figure === figure &&
+        up.drawnFor === drawnForOf(up.host.getBoundingClientRect())
+      )
+        return
       takeDown()
       const host = renderChartLine({
         document,
@@ -175,7 +180,7 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
         points,
       })
       keyChartLine(figure, true)
-      up = { host, figure, section, words, drawnFor }
+      up = { host, figure, section, words, drawnFor: drawnForOf(host.getBoundingClientRect()) }
       if (typeof ResizeObserver !== 'undefined') {
         // Studio may move its chart with no change to the page's elements, as a window resize does.
         resized = new ResizeObserver(() => passAgain())
```

**Remediation brief**

- **Design intent:** `renderChartLine` positions the SVG at `(box.left - origin.left, box.top - origin.top)` using the appended host's own bounding rect, so `viewsChartLine.draw`'s idempotency check (`drawnFor`) must measure against the same `host` bounding rect. That preserves scroll invariance (both `box` and `host` translate together when scrolling) while also detecting shifts whenever `chart.holder` moves relative to `host`.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:162-178` (only site that computes `drawnFor`).
- **Must preserve:** Scrolling the page without resizing or reflowing must still keep the existing line host without redrawing (`apps/extension/src/surfaces/chart-line.test.ts` test `"a change of page that leaves the chart as it is keeps the same line"`). Preserve `renderChartLine` in `apps/extension/src/surfaces/render.ts:406-439`.
- **Do not touch:** `renderChartLine` itself (`apps/extension/src/surfaces/render.ts:406-439`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts -t "3\\."` (fails now: `expected '410px' to be '490px'`; must pass after fix).

---

### 4. `sweep()` does not check `up.host.isConnected`, leaking `ResizeObserver` when leaving Overview if Studio keeps the section connected — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:119-123`
- **Attribution:** Introduced by `02a13459` (`stillstats#866 Draw engaged views as a line on Studio's Views chart`); `chart-line.ts` did not exist at `cecb5bcb841fcad832a55f670a6a872d642339e9`.
- **Real-world trigger:** Creator navigates from Overview (`hub_overview`) to another analytics tab (such as Reach, `hub_reach`) in Studio while Studio keeps the Overview section element connected in the DOM (e.g., hidden via CSS rather than removed).

**Evidence**

```ts
sweep(): void {
  if (!up) return
  const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
  if (!stands) takeDown()
},
```

**Failure mode** — When the URL leaves `hub_overview`, `watchPage` removes all `data-stillstats-surface="analytics"` hosts via `removeSurface(document, 'analytics')` without calling `surface.place`. On the scheduled tick, `sweep()` checks only `up.section.isConnected && hubPeriodIn(up.section)?.words === up.words`. If `up.section` stays connected in the DOM, `stands` remains `true`, `takeDown()` never runs, and `resized` (`ResizeObserver`) remains attached to `chart.holder` firing `passAgain()` on resizes (`observer.disconnected === false`, expected `true` in repro test 4).

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/chart-line.ts
+++ b/apps/extension/src/surfaces/chart-line.ts
@@ -118,7 +118,10 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
     /** Takes the line down once Studio shows another period or draws the section anew. */
     sweep(): void {
       if (!up) return
-      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
+      const stands =
+        up.host.isConnected &&
+        up.section.isConnected &&
+        hubPeriodIn(up.section)?.words === up.words
       if (!stands) takeDown()
     },
```

**Remediation brief**

- **Design intent:** `viewsChartLine` tracks its live overlay in `up` alongside a `ResizeObserver` on `chart.holder`, and `sweep()` is the off-lock cleanup hook that `watchPage` invokes on every page (including after leaving `hub_overview`). Once `up.host` has been removed from the document (whether by `removeSurface` on navigation or by Studio removing the chart container), `up` no longer stands and `takeDown()` must clear state and disconnect `resized`.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:119-123` (and `watchPage` calls `surface.sweep` in `apps/extension/src/surfaces/page-watcher.ts:446`).
- **Must preserve:** Keep `sweep()` synchronous and cheap; keep `up.section.isConnected && hubPeriodIn(up.section)?.words === up.words` so period changes and section redraws still tear down immediately outside the pass lock. Preserve `apps/extension/src/surfaces/chart-line.test.ts` and `apps/extension/src/surfaces/analytics.test.ts`.
- **Do not touch:** `watchPage`'s `removeSurface` calls in `apps/extension/src/surfaces/page-watcher.ts:255,444,506`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts -t "4\\."` (fails now: `expected false to be true` for `observer.disconnected`; must pass after fix).

## Reviewed and Dismissed

- held: Attack 1 (`scaleTopOf`, `withAsciiDigits`) — all 770 Unicode `\p{Nd}` codepoints decoded to ASCII `0`–`9`, exact 3-step scales across 29 locales matched their true top, and currency (`$6`), sign-prefixed (`+6`, `-6`), zero-only (`0`), ascending (`0..6`), decimal (`1.5`, `3.00`), and empty-language (`""`) inputs all returned `undefined`.
- held: Attack 2 (`spanSincePublish`, `runningPoints`) — spring-forward and fall-back Pacific DST days (23h and 25h), midnight/noon, year boundary, non-zero seconds on `publishedAt`, future/invalid/null `publishedAt`, `to <= from`, and 28 locales all produced the expected span and cumulative points (with fall-back repeated wall-clock hour inherently indistinguishable from a label without timezone offset).
- held: Attack 3 (`lastDayOn`, `linePoints`) — year boundaries, leap-year 365-day spans across Feb 29, Pacific-vs-UTC rollover, days outside the window, and stopping at the last processed day all matched across 28 locales.
- cleared: Attack 4 (`linePoints` with `length = 1` returning `x: NaN`, negative `engagedViews` passing `y <= 1`, and `runningPoints` throwing `RangeError` on invalid `day`) — `apps/extension/src/surfaces/chart-line.ts:17-22` only passes `length` in `{7, 28, 90, 365}`, and `apps/api/src/daily-series.ts:10-24` / YouTube Analytics only emit valid `YYYY-MM-DD` strings and non-negative `engagedViews`.
- held: Attack 9 (in-flight `read-video-days` races across `7 days` -> `28 days` -> `First 24 hours` and `ResizeObserver` resize `600 -> 300`) — stale responses never drew on the new period (`lines().length === 0`), and normal resize redrew cleanly to one line with the updated path (`M0.00,75.00L50.00,0.00`).
- held: Attack 10 (`hubWindowOf` / `isSincePublish` More-menu edge inputs and `hubViewsChartIn` malformed DOM) — More-menu `"7月"` and `"December"` requested no days and drew no line; truncated x-axis `<tspan>` + `<title>` ticks and inverted gridlines (`height < 0`) drew no line.
- held: Attack 11 (`readVideoDays`, `backgroundAnswerer`, `releaseOf`) — `401` on `readVideoDays` cleared `keptChannels` and returned `{ state: 'failed' }`, malformed `days: [null]` failed cleanly, `www.youtube.com` tabs were refused `read-video-days`, and synchronous throws in `releaseOf` stayed `'off'` without notifying.
- held: Attack 12 (issue #866 promises and repo copy rules) — `page-boundary.test.ts` passed permitting only the selected period and chart edge labels, `release_studio_chart_line` defaults to `false` in registry, staging, and production, shipped copy (`first-run.ts`, `surfaces/text.ts`, `privacy.html`) contains zero em-dashes, and `#eb6834` achieves 3.20:1 contrast on `#ffffff` and 5.99:1 on `#0f0f0f`.

## Verdict

Ready to open the PR with follow-ups: **0 CRITICAL, 0 HIGH, 0 MEDIUM, 4 LOW**. No merge blockers were proved; all four LOW findings are follow-up items with preserved repros in `docs/reviews/stillstats-866/repro/adversarial-chart-line.test.ts`.

## Remediation — 2026-12-29

| Finding       | Commit                        | Proof                                                                                                                                                                                                                      | Comments added                         | Verify verdict                                         |
| ------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------ |
| 3 (HIGH)      | `e6d05abd`, rework `4da7a06f` | red→green: `pnpm vitest run apps/extension/src/surfaces/chart-line.test.ts`; `repro/adversarial-chart-line.test.ts -t "3\."`; on Studio's own layout in headless Chrome, a 40px shift leaves the line 0px off, 40px before | 1 (why the key comes before a measure) | introduced a wrong height in a narrow card, then fixed |
| 1, 2, 4 (LOW) | not worked                    |                                                                                                                                                                                                                            |                                        | deferred by design                                     |

### Rework briefs

- Finding 3: show the key before the chart is measured and keep it up while the line is placed, since the key can wrap the words beside it and move the chart. Preserve no key without a line, and the same line element on an unchanged pass. Proof: "a key that pushes the chart down leaves the line on the chart", red before it.

### Known limits

- A move that changes no element Studio's page watcher sees and does not resize the chart's holder starts no pass, so the line waits for the next one.

## Approach decisions

- The line's place: measured from where its own host lands, never from Studio's chart container, which is `position: static`, and only once the key is up.
