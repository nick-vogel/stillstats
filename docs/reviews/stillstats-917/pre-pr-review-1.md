# Pre-PR review: stillstats#917 Show a day's engaged views in the card Studio opens on its Views chart

**Branch:** `stillstats-917-hover-card` vs `origin/main` (merge-base `ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb`, `Merge pull request #912 from nick-vogel/stillstats-866-chart-line`)
**Reviewed at:** HEAD `882a5e19e36885b625ef82cdec8fa31cb1fa2377` (`stillstats#917 Show a day's engaged views in the card Studio opens on its Views chart`), clean tree at start (0 uncommitted files, 0 untracked files), 8 files total, +398 / -24
**Reviewed against:** `nick-vogel/stillstats#917`, `AGENTS.md`, `CONTEXT.md`, `.claude/rules/*`, `~/.claude/rules/*`, `~/.claude/docs/review/rules/*`, `docs/adr/0008-studio-only-extension-on-the-official-api.md`, and `docs/reviews/stillstats-866/pre-pr-review-5.md` (Approach decisions)
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                                   | Method                                                                                                                                                                                           | Result                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full extension test suite                                               | `pnpm vitest run apps/extension`                                                                                                                                                                 | Passed (40 files, 1,330/1,330 tests, including `chart-line.test.ts`, `chart-scale.test.ts`, and `page-boundary.test.ts`)                                                                                                                                                     |
| Extension typecheck and MV3 builds                                      | `pnpm --filter @creator-analytics/extension typecheck` and `pnpm --filter @creator-analytics/extension build`                                                                                    | Passed (0 type errors; Chrome MV3 and Firefox MV3 builds succeeded)                                                                                                                                                                                                          |
| Lint and private-terms checks                                           | `pnpm lint`, `pnpm exec biome check` on all 8 touched files, `pnpm check:private --range origin/main..HEAD`                                                                                      | Passed (0 lint errors, 0 warnings on touched files, 0 private terms, 0 em-dashes in added lines)                                                                                                                                                                             |
| Tautology audit (Phase 4.5) on added and modified tests                 | Temp Vitest harness (`mktemp -d`, `git show ec67235f:...` + stub `pointAt = () => undefined`, Vite resolve aliases) running `chart-scale.test.ts` and `chart-line.test.ts` against `$BASE`       | 14/17 new/modified test cases failed red against `$BASE` (2/2 modified `linePoints`, 1/2 new `pointAt`, 11/13 new hover-card tests); 3 negative-guard tests passed green at `$BASE` as expected; 0 removal tests; 0 tautology shapes                                         |
| Differential check on shared `chart-scale.ts` core (`ec67235f` vs HEAD) | Temp Node module harness (`mktemp -d`, `git show ec67235f:apps/extension/src/surfaces/chart-scale.ts`) across `scaleTopOf`, `lastDayOn`, `runningPoints`, and `linePoints` (`x`/`y` coordinates) | 12/12 checks matched byte-for-byte, 0 regressions / 0 scope leaks                                                                                                                                                                                                            |
| Preserved repros for Confirmed findings                                 | `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/vitest.config.ts --root . docs/reviews/stillstats-917/repro/hover-card.test.ts`                                                 | 3/3 repro cases fail red on HEAD `882a5e19`, proving Findings 1 and 2                                                                                                                                                                                                        |
| Full `$BASE` worktree test run and live Studio Chrome hand check        | Not run                                                                                                                                                                                          | `git worktree add` stays out of non-Claude runs (base checks ran via `git show` into `mktemp -d`); live Chrome check in real Studio (light/dark themes, 7-day and 365-day charts, lift clearance above the dot) remains required before enabling `release_studio_chart_line` |

**Overall:** The implementation cleanly delivers `stillstats#917` behind `release_studio_chart_line` with no new API requests and no new page-text reads (`page-boundary.test.ts` stays strict and now explicitly covers `surfaces/hover-card.ts`). Zero CRITICAL, HIGH, or MEDIUM defects were found; three LOW findings survived verification (a y-axis scale redraw mismatch that can silence the hover card while the line stays up, `sweep()` leaving `keepHoverRow`'s `MutationObserver` attached alongside `ResizeObserver` when leaving Overview with `section` still connected, and one unsourced measurement comment). The branch is **ready to open a PR** (with the LOW items fixable now or as follow-ups, and the live Studio Chrome check before enabling the flag).

## Approach decisions

- **Chart labels (carried forward from `stillstats#866`):** A label is never parsed. The browser writes each expected time or number in the page's language (`Intl.DateTimeFormat` / `Intl.NumberFormat`), and the label must equal one of its forms, less spacing, punctuation, and leading zeros.
- **The line's place (carried forward from `stillstats#866`):** Measured from where its own host lands, never from Studio's chart container (`position: static`), and only once the key (`data-chart-line`) is up.
- **Hover-card day lookup (`stillstats#917`):** Nothing in Studio's hover card is read. The hovered day is mapped geometrically from `line.dot-follow-domain-line` against `.mouseCapturePane` via `pointAt` (`< 0.25`-day tolerance), using the `DayPoint[]` already computed for the chart line, and suppressed immediately whenever the period chip or x-axis date labels no longer match the active line.

## Confirmed Issues

### 1. `keepHoverRow` gates on `scaleLabels` while `viewsChartLine.draw` does not, silencing the hover card after an in-place y-axis redraw that leaves `points` unchanged — LOW

- **Location:** `apps/extension/src/surfaces/hover-card.ts:8-9`, `apps/extension/src/surfaces/hover-card.ts:46`, `apps/extension/src/surfaces/hover-card.ts:59`, `apps/extension/src/surfaces/chart-line.ts:177-182`
- **Attribution:** Introduced (`882a5e19` added `apps/extension/src/surfaces/hover-card.ts` and wired `keepHoverRow` after the `drawnFrom` early return in `chart-line.ts:181`; `git show ec67235f:apps/extension/src/surfaces/hover-card.ts` does not exist).
- **Real-world trigger:** On a period of days (`7`, `28`, `90`, or `365` days), Studio redraws `<svg class="aplos-chart-svg">` inside `.aplos-chart-container` (keeping the container and `up.host` connected) with different y-axis tick labels while `points`, `words`, and plot box remain unchanged: either a video with `0` engaged views across its processed days whose Views scale changes (`['3', '2', '1', '0']` to `['6', '4', '2', '0']`), or a chart whose tick subdivision/formatting changes for the same scale top (`['6', '4', '2', '0']` to `['6', '3', '0']`). Because the failure only hides the extension's hover row (falling back to Studio's own card, never showing a wrong number), severity is LOW.
  **Evidence** —
```ts
// apps/extension/src/surfaces/chart-line.ts:177-181
const drawnFrom = (host: HTMLElement) => {
  const origin = host.getBoundingClientRect()
  const place = [box.left - origin.left, box.top - origin.top, box.width, box.height]
  return JSON.stringify([points, words, ...place.map(Math.round)])
}
if (up?.host.isConnected && up.figure === figure && up.drawnFor === drawnFrom(up.host)) return
```
```ts
// apps/extension/src/surfaces/hover-card.ts:8-9, 46, 59
const labelsOf = ({ scaleLabels, dateLabels }: ViewsChart): string =>
  JSON.stringify([scaleLabels, dateLabels])
const labels = labelsOf(chart)
const stands = now && hubPeriodIn(section)?.words === words && labelsOf(now) === labels
```
**Failure mode** — When `<svg>` redraws in place with `scale: ['6', '3', '0']` (same top `6`) or `scale: ['6', '4', '2', '0']` over `0`-engaged-view days (`points` all `y: 0`), `viewsChartLine.draw` hits the early return at `chart-line.ts:181` and keeps the existing `keepHoverRow` closure alive. Its `stands` check then evaluates `labelsOf(now) === labels` as `false` forever, so hovering any day renders 0 hosts in `.aplos-hovercard` even though the engaged views line remains up. Proved by execution in `docs/reviews/stillstats-917/repro/hover-card.test.ts` (`Finding 1a` and `Finding 1b`: `expected [] to have a length of 2 but got +0`).
**Recommended fix** — Compare only `dateLabels` in `hover-card.ts`, since only the x-axis dates (and period `words`) determine which day `x` stands on, while `viewsChartLine.draw` already tears down both the line and `keepHoverRow` if `scaleLabels` ever becomes unreadable.

```diff
--- a/apps/extension/src/surfaces/hover-card.ts
+++ b/apps/extension/src/surfaces/hover-card.ts
@@ -4,9 +4,8 @@ import { renderHoverRow } from './render.ts'
 
 type ViewsChart = NonNullable<ReturnType<typeof hubViewsChartIn>>
 
-/** What a chart shows by its labels, which change with its period and its days. */
-const labelsOf = ({ scaleLabels, dateLabels }: ViewsChart): string =>
-  JSON.stringify([scaleLabels, dateLabels])
+const datesOf = ({ dateLabels }: ViewsChart): string => JSON.stringify(dateLabels)
 
 /** Where the guide line stands on the chart, as a share of its width. */
 function shareOf(guide: Element, plot: Element): number {
@@ -43,7 +42,7 @@ export function keepHoverRow({
   locale: string | undefined
 }): () => void {
   const words = hubPeriodIn(section)?.words
-  const labels = labelsOf(chart)
+  const dates = datesOf(chart)
   const numbers = new Intl.NumberFormat(locale)
   let row: { host: HTMLElement; remove: () => void; body: Element; point: DayPoint } | undefined
 
@@ -56,7 +55,7 @@ export function keepHoverRow({
     // The page watcher clears the page's surfaces by itself, as when the creator picks another tab.
     const now = line.isConnected ? hubViewsChartIn(section) : null
     const card = now && hubHoverCardIn(now)
-    const stands = now && hubPeriodIn(section)?.words === words && labelsOf(now) === labels
+    const stands = now && hubPeriodIn(section)?.words === words && datesOf(now) === dates
     const point =
       card && stands ? pointAt(points, { x: shareOf(card.guide, now.plot), length }) : undefined
     if (row?.host.isConnected && row.body === card?.body && row.point === point) return
```
**Remediation brief**

- **Design intent:** `keepHoverRow` maps horizontal guide-line share `x` onto `points` for a specific period (`words`) and x-axis span (`dateLabels`). Vertical y-axis ticks (`scaleLabels`) affect only point height `y`, never which day `x` represents, and `viewsChartLine.draw` already validates `scaleLabels` on every pass and calls `takeDown()` (which calls `stopHoverRow()`) if `scaleTopOf` fails.
- **Full surface:** `apps/extension/src/surfaces/hover-card.ts:7-9, 25, 46, 59` (update the JSDoc mention of "period or labels" at `:25` to "period or dates" so it stays accurate). No other caller reads `labelsOf`.
- **Must preserve:** Period switch and x-axis date-label change must still immediately suppress the hover row before `watchPage`'s 250 ms pass (`apps/extension/src/surfaces/chart-line.test.ts`, `"holds none of the last period's days once another is picked, nor once its chart is drawn"`). Invalid `scaleLabels` must still tear down both line and hover row via `viewsChartLine.draw` (`apps/extension/src/surfaces/chart-line.test.ts`, `describe('no line, and the figure as it was, when')`).
- **Do not touch:** `drawnFrom` in `apps/extension/src/surfaces/chart-line.ts:177-180` (keeps `viewsChartLine.draw` from unnecessarily recreating the SVG and observers when `points` and `box` did not change).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/vitest.config.ts --root . docs/reviews/stillstats-917/repro/hover-card.test.ts -t "Finding 1"` (fails red on HEAD `882a5e19`, must pass after fix, along with `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts`).

### 2. `viewsChartLine.sweep()` omits `up.host.isConnected` and `keepHoverRow` never disconnects when `!line.isConnected`, leaking the hover-card `MutationObserver` after leaving Overview — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:130-134`, `apps/extension/src/surfaces/hover-card.ts:56-63`
- **Attribution:** Pre-existing, exposed (widened) in `chart-line.ts:132` (`git show ec67235f:apps/extension/src/surfaces/chart-line.ts` already omitted `up.host.isConnected`, leaking `ResizeObserver`, deferred as LOW in `stillstats-866` `pre-pr-review-1.md` Finding 5 and `pre-pr-review-3.md` Finding 4; `882a5e19` attaches `keepHoverRow`'s `MutationObserver` to `takeDown()` and works around the gap with `line.isConnected` in `hover-card.ts:57` instead of fixing `sweep()`); Introduced in `hover-card.ts:57` (`fill()` never disconnects `observer` once `line.isConnected` becomes false, such as on `watchPage.stop()`).
- **Real-world trigger:** Creator opens a video's Overview tab (flag on, 7/28/90/365 days), then clicks Reach, Engagement, Audience, or Revenue while Studio keeps the Overview section connected in the DOM (the exact DOM state tested in `apps/extension/src/surfaces/chart-line.test.ts:540-555`), or `watchPage.stop()` runs. `watchPage` removes all `[data-stillstats-surface="analytics"]` hosts via `removeSurface`, leaving `up.host.isConnected === false`, yet `sweep()` keeps `up` alive so `keepHoverRow`'s `MutationObserver` (and `ResizeObserver`) stays attached to the chart wrapper until the creator returns to Overview and triggers a redraw. Because `!line.isConnected` prevents any visible row from being inserted and the leak is bounded to one observer pair while off-tab, severity is LOW.
  **Evidence** —
```ts
// apps/extension/src/surfaces/chart-line.ts:130-134
sweep(): void {
  if (!up) return
  const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
  if (!stands) takeDown()
}
```
```ts
// apps/extension/src/surfaces/hover-card.ts:55-58
function fill(): void {
  // The page watcher clears the page's surfaces by itself, as when the creator picks another tab.
  const now = line.isConnected ? hubViewsChartIn(section) : null
```
**Failure mode** — After `watcher.navigated(hub_reach)` and 1,000 ms, `hosts()` is empty (`up.host` was removed by `removeSurface`), but `sweep()` does not call `takeDown()`, so `up.stopHoverRow()` never runs and `keepHoverRow`'s `MutationObserver` remains attached to `.ytcpAplosLineChartChartContainer`. Proved by execution in `docs/reviews/stillstats-917/repro/hover-card.test.ts` (`Finding 2`: `expected 1 to be +0`).
**Recommended fix** —

```diff
--- a/apps/extension/src/surfaces/chart-line.ts
+++ b/apps/extension/src/surfaces/chart-line.ts
@@ -129,7 +129,8 @@ export function viewsChartLine({ ask, locale }: Pick<SurfaceOptions, 'ask' | 'lo
     /** Takes the line down once Studio shows another period or draws the section anew. */
     sweep(): void {
       if (!up) return
-      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
+      const stands =
+        up.host.isConnected && up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
       if (!stands) takeDown()
     },
 
--- a/apps/extension/src/surfaces/hover-card.ts
+++ b/apps/extension/src/surfaces/hover-card.ts
@@ -53,8 +53,12 @@ export function keepHoverRow({
   }
 
   function fill(): void {
-    // The page watcher clears the page's surfaces by itself, as when the creator picks another tab.
-    const now = line.isConnected ? hubViewsChartIn(section) : null
+    if (!line.isConnected) {
+      observer.disconnect()
+      remove()
+      return
+    }
+    const now = hubViewsChartIn(section)
     const card = now && hubHoverCardIn(now)
     const stands = now && hubPeriodIn(section)?.words === words && labelsOf(now) === labels
     const point =
```
**Remediation brief**

- **Design intent:** `up` in `viewsChartLine` owns the chart line (`up.host`), the `ResizeObserver`, and `keepHoverRow` (`up.stopHoverRow`, which owns the `MutationObserver` and hover-card row/lift). Once `up.host` is detached (by `removeSurface` on tab leave / `watchPage.stop()` or by Studio clearing the chart container), the line is gone and all observers tied to it must disconnect immediately; `keepHoverRow` also self-disconnects if `fill()` sees `!line.isConnected` after `watchPage.stop()` (where `sweep()` does not run).
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:130-134` and `apps/extension/src/surfaces/hover-card.ts:55-63`.
- **Must preserve:** All existing takedown and redraw behaviours in `apps/extension/src/surfaces/chart-line.test.ts` (including `leaving the Overview tab takes it down`, `is left with nothing of ours by another tab of the page, then and on the next hover`, and `a change of page that leaves the chart as it is keeps the same line`). Returning to Overview after leaving must still redraw the line and start a fresh `keepHoverRow`.
- **Do not touch:** `removeSurface(document, surface.name)` in `apps/extension/src/surfaces/page-watcher.ts:276, 436, 520` (still clears all `[data-stillstats-surface="analytics"]` hosts cleanly).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/vitest.config.ts --root . docs/reviews/stillstats-917/repro/hover-card.test.ts -t "Finding 2"` (fails red on HEAD `882a5e19`, must pass after fix, along with `pnpm exec vitest run apps/extension/src/surfaces/chart-line.test.ts`).

### 3. Comment hygiene — LOW (aggregated)

- `apps/extension/src/surfaces/render.ts:460` — `/** Studio leaves this much room between its hover card and the top of the window. */` → `/** Studio leaves this much room between its hover card and the top of the window (observed in Chrome on real Studio, 2026-12-29, stillstats#917). */` (per `comments-must-be-load-bearing`, a measurement needs its observation source and date).

## Needs Further Investigation

### A. 365-day chart guide-line pixel snapping vs `pointAt`'s `< 0.25`-day tolerance — live Studio Chrome check needed

- On a 365-day chart (`length - 1 = 364`), `0.25` days is `0.41 px` on a 600 px plot and `0.25 px` on a 360 px plot (`apps/extension/src/surfaces/chart-scale.ts:236-239`, `apps/extension/src/surfaces/hover-card.ts:12-18`). If Aplos snaps `line.dot-follow-domain-line`'s `x1` to whole pixels or `0.5 px` crisp edges on narrow viewports, days whose snapped `x1` lands more than `0.25` days from `index / 364` would show no hover row. Verify on a real video on "365 days" in Chrome at both desktop and narrow widths (already part of `stillstats#917`'s live hand check).

### B. Real Studio `.aplos-hovercard` CSS interaction with `renderHoverRow`'s negative-margin lift and light/dark themes — live Studio Chrome check needed

- `renderHoverRow` (`apps/extension/src/surfaces/render.ts:491-494`) prepends an empty shadow host with negative `margin-top` inside `.aplos-hovercard-content`. jsdom lays nothing out and saved fixtures strip `<style>`, so verify in live Chrome (light and dark themes, near the top of the window and mid-chart, and moving between days) that `.aplos-hovercard` / `.aplos-hovercard-content` does not clip or leave a detached box-shadow behind, that the card clears the day's dot from the first hover on, and that `hoverRowStyle` is not overridden by any Studio `div` rule.

## Reviewed and Dismissed

- **`apps/extension/test/page-boundary.test.ts:43` adding `'surfaces/hover-card.ts'` against issue #917 §3 ("`page-boundary.test.ts` ... stay as they are")** — Only appends the new module to the scan-coverage `arrayContaining` list; `pageRead`, `selectedPeriodRead`, `chartLabelsRead`, and `getAttribute` assertions are completely untouched, keeping the privacy boundary strict.
- **`shareOf` division by zero when `.mouseCapturePane` has `width === 0` (`apps/extension/src/surfaces/hover-card.ts:12-18`)** — Produces `NaN` or `±Infinity`, which `pointAt` (`Math.abs(point.x - x) * (length - 1) < 0.25`) rejects as `undefined`, failing closed.
- **`new Intl.NumberFormat(locale)` without `try/catch` (`apps/extension/src/surfaces/hover-card.ts:47`)** — Mirrors `apps/extension/src/surfaces/states.ts:162`, and `apps/extension/src/entrypoints/studio.content.ts:15` passes `navigator.language`.
- **Negative-zero or negative `before.top - hoverCardTop` in `renderHoverRow` (`apps/extension/src/surfaces/render.ts:493`)** — `-Math.max(0, ...)` formats `-0` as `'0px'` in template literals and clamps `before.top <= 10` to `'0px'`, verified by `apps/extension/src/surfaces/chart-line.test.ts:474-480`.
- **DST and coordinate stability in `linePoints` and `pointAt` (`apps/extension/src/surfaces/chart-scale.ts:214-239`)** — `linePoints` parses `YYYY-MM-DD` at UTC midnight (no DST shift), matches `$BASE` `x`/`y` coordinates across all 12 differential checks with 0 diffs, and `pointAt`'s `< 0.25` radius guarantees at most one day matches any `x`.
- **"Since published" and unmapped periods (`apps/extension/src/surfaces/chart-line.ts:191-194`, `apps/extension/src/surfaces/analytics.ts:126, 251`)** — `Line` is a discriminated union where "Since published" has `length?: undefined`, so `keepHoverRow` is never started on "Since published"; unmapped periods (`charted: undefined`) call `chartLine.takeDown()`.
- **Hidden template `<ytcp-hover-card-view-model>` in saved Studio fixtures (`apps/extension/src/selectors/analytics.ts:110-115`)** — `hubHoverCardIn` scopes to `holder.parentElement` (`.ytcpAplosLineChartChartContainer`) and requires `.aplos-hovercard .aplos-hovercard-content`, so it never matches the hidden sibling `<div style="display: none;"><ytcp-hover-card-view-model>` outside `.ytcpAplosLineChartChartContainer`.

## Minor / nits

- `apps/extension/src/surfaces/hover-card.ts:62-68`: `renderHoverRow`'s `body.append(host)` and `content.prepend(lift)` emit `childList` mutations inside `around`, causing `observer` to invoke `fill()` a second time (doing an extra `hubViewsChartIn` + `getBoundingClientRect` before returning early at `:62`); calling `observer.takeRecords()` after DOM edits avoids the redundant pass.
- `apps/extension/src/surfaces/hover-card.ts:45`: `keepHoverRow` re-queries `hubPeriodIn(section)?.words` even though `viewsChartLine.draw` already read `words` synchronously at `chart-line.ts:159`.
- `apps/extension/src/surfaces/render.ts:483-487`: `<span class="number">` and `<span class="words">` have no space text node between them (unlike `pillOf` at `render.ts:253`); visually spaced by `gap: 4px`, though `row.textContent` concatenates them (`"1,234engaged views"`).

## Test quality

Tests added/modified: 18 (13 new in `apps/extension/src/surfaces/chart-line.test.ts`, 2 modified + 2 new in `apps/extension/src/surfaces/chart-scale.test.ts`, 1 new scan-coverage file entry in `apps/extension/test/page-boundary.test.ts`) · removal tests: 0 · tautology shapes found: 0 · green against `$BASE` (`ec67235f`): 3 negative-guard tests, all justified and kept:

- `apps/extension/src/surfaces/chart-scale.test.ts:228` (`is none for a day with no figure, between two days, and off the chart`) — green against the `pointAt = () => undefined` base stub only because the stub always returns `undefined`; guards `pointAt`'s `< 0.25` tolerance, missing-day rejection, and `NaN`/off-chart bounds.
- `apps/extension/src/surfaces/chart-line.test.ts:501` (`holds nothing of ours since publish, under a line that is up`) — green at `$BASE` because `$BASE` never rendered into the hover card; guards the new `line.length === undefined` branch (`chart-line.ts:191-194`) required by issue #917 §2.
- `apps/extension/src/surfaces/chart-line.test.ts:516` (`holds nothing of ours where the chart gets no line, or with the flag off`) — green at `$BASE` for the same reason; guards that `keepHoverRow` never runs without a line or when `release_studio_chart_line` is off.
- All other 15 new/modified cases failed red against `$BASE` (2/2 modified `linePoints` tests, 1/1 positive `pointAt` test, 11/11 hover-card behaviour/takedown tests, and `page-boundary.test.ts`'s `surfaces/hover-card.ts` entry).
- `// Limits:` and `// Hand check (stillstats#917)` header in `apps/extension/src/surfaces/chart-line.test.ts:1-12` satisfies `.claude/rules/youtube-test-limits.md`. Full Vitest run on a `$BASE` worktree was not run (`git worktree add` stays out of non-Claude runs); base oracle ran via `git show ec67235f:...` into `mktemp -d`.

## Before opening the PR

- **CI readiness:** `pnpm vitest run apps/extension` (40 files, 1,330/1,330 tests), `pnpm --filter @creator-analytics/extension typecheck`, `pnpm --filter @creator-analytics/extension build` (Chrome and Firefox MV3), `pnpm lint`, and `pnpm check:private --range origin/main..HEAD` all pass on HEAD `882a5e19`.
- **Commit hygiene:** Clean working tree at start with one well-scoped commit (`882a5e19`). Keep the review doc (`docs/reviews/stillstats-917/pre-pr-review-1.md`) and repros (`docs/reviews/stillstats-917/repro/`) out of the feature commit or commit the doc separately with `stillstats#917 pre-PR review 1`.
- **Likely reviewer asks:** Live Chrome hand check on a real Studio video (light and dark themes, "7 days" and "365 days" including narrow width, card lift clearance above the dot, unprocessed days, and "Since published") before flipping `release_studio_chart_line` to `true`, and whether to fold the 3 LOW findings in before merge or track them as follow-ups.

## Verdict

**Ready to open a PR** (ready with follow-ups): **0 CRITICAL, 0 HIGH, 0 MEDIUM, 3 LOW** confirmed findings. No merge blockers exist; Findings 1–3 (all LOW) can either be fixed before opening the PR or filed as follow-ups, and the live Studio Chrome hand check remains required before enabling `release_studio_chart_line`.
