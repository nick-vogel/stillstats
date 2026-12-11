# Pre-PR review: stillstats#384 A popup that opens from the page draws over the sticky controls bar (adversarial)

**Branch:** `stillstats-384-popups-under-controls-bar` vs `origin/main` (merge-base `153ea857` Merge pull request #380 from nick-vogel/stillstats-245-flags-on-in-staging)
**Reviewed at:** HEAD `9a088541d8fa90bec06e563ac2c34abda6af176a` (stillstats#384 Name the bar's popup step for what it reads at each width), clean worktree, 13 files total, +569 / −54. The branch's four commits are `979d9942` (stillstats#384 Draw a page's popups under the sticky controls bar), `5e13b86e` (stillstats#384 Keep a chart's hover card under the stuck controls bar), `0b48f9a7` (stillstats#384 Draw the Add card menu under the stuck controls bar), and `9a088541`. Changed files: `apps/web/src/components/ui/popup-layer.ts` (new), `apps/web/src/components/ui/popover.tsx`, `apps/web/src/components/ui/tooltip.tsx`, `apps/web/src/components/ui/dropdown-menu.tsx`, `apps/web/src/components/ui/sidebar.tsx`, `apps/web/src/components/ui/toast.tsx`, `apps/web/src/AccountMenu.tsx`, `apps/web/src/AddCardMenu.tsx`, `apps/web/src/ControlsBar.tsx`, `apps/web/src/Toggletip.tsx`, `apps/web/src/UploadMarkers.tsx`, `apps/web/src/app.css`, and `apps/site/test/screenshot/browser-walk.ts`.
**Reviewed against:** stillstats#384 and its four acceptance criteria; parent epic stillstats#244; `AGENTS.md`; `.claude/rules/public-repository.md`. No prior review doc was read.
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

Every executed attack ran against the branch head on Node 26.3.0, Vitest 5.1.2, and headless Chrome 159 against the built web app (`apps/web/dist`) served by the walk's stub API (`apps/site/test/screenshot/stub-api.ts`). Scratch scripts for attacks that held were deleted; the three breaks' standalone repros are kept in `docs/reviews/stillstats-384/repro/`.

| Check                                                                                                           | Method                                                                                                                                                                                                                                                                                | Result                                      |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Setup: web typecheck                                                                                            | `pnpm --filter @creator-analytics/web typecheck`                                                                                                                                                                                                                                      | passed                                      |
| Setup: unit suites                                                                                              | `pnpm exec vitest run apps/web/test/built-css.test.ts apps/web/src/summary-notes.test.ts apps/web/src/controls-bar.test.ts`                                                                                                                                                           | passed (3 files, 74 tests)                  |
| Setup: built CSS utilities                                                                                      | Inspected `apps/web/dist/assets/index-*.css` for `.isolate`, `.z-0`, `.z-2`                                                                                                                                                                                                           | passed: all three utilities emitted         |
| 1. Launch chart hover card vs `.video-list-scroll`                                                              | Executed in Chrome at 1440×900 (free & paid) on `/app/?window=first7` (Running total & Daily) with a custom layout keeping Engaged views without Average view duration, hit-testing every 4px across `.launch-chart .ts-chart-tooltip` and comparing `z-index: 0` vs `$BASE` (`auto`) | broke: Finding 1                            |
| 2. Open upload marker tooltip after viewport resize wraps `.controls-bar` taller                                | Executed in Chrome: opened `SingleMarker` tooltip (`side="top"`) at 1440×900 (`barHeight: 94`), narrowed viewport to 600×900 (`barHeight: 179`), scrolled marker to 2px below stuck bar (`top: 181`), hit-tested tooltip centre                                                       | broke: Finding 2                            |
| 3. ADR 0014 rule 3 built-CSS class extraction on `popup-layer.ts`                                               | Executed via Node importing `classNamesIn` from `apps/web/test/built-css.ts` on `apps/web/src/components/ui/popup-layer.ts` and checking `apps/web/test/web.test.ts`'s `test.for([...])` list                                                                                         | broke: Finding 3                            |
| 4. Stacked `MetricCharts` hover cards vs sibling `.chart-plot`                                                  | Executed in Chrome at 1440×900 (6 stacked charts) and 375×812 with `release_card_comparison: true`, hovering at 10%, 50%, and 90% of each plot's height and hit-testing `.ts-chart-tooltip`                                                                                           | held                                        |
| 5. Clustered `TileMarker` popover scrolled under stuck `.controls-bar`                                          | Executed in Chrome at 375×812 on `/app/?window=365d` (3 tile markers), clicking a tile to pin its `.upload-marker-card` popover and scrolling it under the stuck bar                                                                                                                  | held                                        |
| 6. `Toggletip` on short viewports (667×320 landscape phone and 1440×420 scroll trajectory)                      | Executed in Chrome: opened revenue toggletip 2px under stuck bar at 667×320, and opened near viewport bottom at 1440×420 then scrolled 10 steps of 40px past the stuck bar                                                                                                            | held                                        |
| 7. `AddCardMenu` in `EditLayoutBar` just under stuck bar and at top of page                                     | Executed in Chrome at 1280×800 and 1440×900: opened "Add card" 2px below stuck bar and at `scrollY = 0`, hit-testing overlap with `.controls-bar`                                                                                                                                     | held                                        |
| 8. `VideoDetail` hover cards (metric charts and retention plots) scrolled under stuck bar                       | Executed in Chrome at 1440×900 on `/app/videos/<id>` across all 6 `.cursor-plot` charts scrolled halfway under `.controls-bar`                                                                                                                                                        | held                                        |
| 9. Mirror `UploadMarkers` row (`upload-markers-mirror`) 2px below stuck bar                                     | Executed in Chrome at 1440×900 on `/app/?window=365d`, hovering a marker in `.upload-markers-mirror` positioned 2px under `.controls-bar`                                                                                                                                             | held                                        |
| 10. `ControlsBar` custom range popover during scroll, collapsed `Sidebar` tooltip, and `Toast` `z-index`        | Executed in Chrome at 1280×800: opened Custom range at `scrollY = 0` then scrolled 400px, hovered collapsed sidebar icon over stuck bar, and read `[data-slot="toast-viewport"]` computed `z-index`                                                                                   | held                                        |
| 11. Edit-mode card remove control (`z-index: 2`) and 375px header menu panel (`z-index: 2`) vs open `Toggletip` | Executed in Chrome: opened revenue toggletip in edit mode at 1280×800 and hit-tested over adjacent `.summary-grid-editing` cards; at 375×812 opened toggletip then pressed `.header-menu-button`                                                                                      | held                                        |
| 12. `SingleMarker` opened at `scrollY = 0` then scrolled, and `usePopupLayer` SSR / dynamic `layer` prop change | Executed in Chrome at 375×812 and read callers in `apps/web/src/components/ui/`                                                                                                                                                                                                       | held / cleared (see Reviewed and Dismissed) |
| 13. `.signed-in-screen` `container-type: inline-size` stacking context in Chrome/Firefox/Safari                 | Checked CSSWG #10544 rollout (Chrome 129+, Firefox 133+, Safari 18.4+) and verified in Chrome 159                                                                                                                                                                                     | cleared                                     |
| 14. `.card:has(> dt > .card-info)` and `.card-choose-detail` without `.card-chooser`                            | Read `apps/web/src/Cards.tsx:47-80` and `apps/web/src/video-detail.ts:44`                                                                                                                                                                                                             | cleared                                     |
| 15. `MenuPositioner` `InternalBackdrop` blocking `.controls-bar` clicks when `AddCardMenu` is open              | Read `apps/web/node_modules/@base-ui/react/utils/InternalBackdrop.mjs`                                                                                                                                                                                                                | cleared                                     |
| 16. `EmptyGrid` `AddCardMenu` (`LayoutChoice.tsx:106`) and `SelectContent` (`SidebarChannelPicker.tsx:48`)      | Read `apps/web/src/LayoutChoice.tsx:79-114`, `apps/web/src/components/ui/select.tsx:32-69`, and `apps/web/src/SidebarChannelPicker.tsx:48`                                                                                                                                            | cleared                                     |

**Overall:** The branch's core popup-layering change holds across summary card toggletips, upload markers (single, tile, and mirror rows), edit-mode card menus, video-detail plots, the custom range popover, the account menu, collapsed sidebar tooltips, and the toast. One MEDIUM merge blocker landed: adding `z-index: 0` to `.chart-plot` regressed the launch chart's hover card, which intentionally hangs below the plot and now paints under `.video-list-scroll` (`z-index: 0`, later in DOM order) on custom layouts that omit Average view duration. Two LOW follow-ups also landed: `usePopupLayer` freezes `collisionPadding.top` at mount so narrowing the viewport while a tooltip is open leaves it hidden behind the taller wrapped controls bar, and `popup-layer.ts` dropped out of the per-component ADR 0014 built-CSS class test.

## Confirmed Issues

### 1. Launch chart hover card is painted over by the video list table on custom layouts without Average view duration — MEDIUM

- **Location:** `apps/web/src/app.css:2154-2157` (`.chart-plot`), interacting with `apps/web/src/app.css:2348-2351` (`.launch-chart .ts-chart-tooltip`), `apps/web/src/app.css:1629-1633` (`.video-list-scroll`), `apps/web/src/LaunchChart.tsx:257`, and `apps/web/src/App.tsx:1697-1760`
- **Attribution:** introduced. `git show 153ea857:apps/web/src/app.css | grep -n -A6 '^\.chart-plot'` shows `.chart-plot { position: relative; }` with no `z-index` on the base, so `.launch-chart .ts-chart-tooltip`'s inline `z-index: 1` painted in the page's stacking context above `.video-list-scroll` (`z-index: 0`). `git log --oneline --reverse -S"TanStack Charts 1.2.1 sets on the card" 153ea857..HEAD` prints `5e13b86e` (stillstats#384 Keep a chart's hover card under the stuck controls bar).
- **Real-world trigger:** A creator whose custom layout keeps Engaged views and omits Average view duration (for example, starting blank and adding Engaged views, or removing Average view duration from Everything) switches Date range to an after-publish window (`First 7 days`, `First 28 days`, `First 90 days`, or `First 365 days`) with 10 videos on the page and hovers, taps, or arrow-keys the launch chart. Because `metrics.has('averageViewDuration')` is false (`apps/web/src/VideoList.tsx:770`), `averageViewedNote` is omitted above the table and `.video-list-scroll` sits 15px inside the 10-row launch card's bottom. Occurs on both free and paid channels in both Running total and Daily modes. MEDIUM: visual clipping/obscuring of part of the hover card's bottom row by the table header on a plausible real user path (display/legibility defect, capped at MEDIUM).

**Evidence**

```css
/* apps/web/src/app.css:2154-2157 */
.chart-plot {
  position: relative;
  z-index: 0;
}

/* apps/web/src/app.css:2348-2351 */
.launch-chart .ts-chart-tooltip {
  top: calc(100% + 0.25rem) !important;
}
```

**Failure mode**

Because `.chart-plot` now establishes a stacking context at `z-index: 0` earlier in DOM order than `.video-list-scroll` (`position: relative; z-index: 0;` at `apps/web/src/app.css:1629-1633`), `.video-list-scroll`'s opaque `background: var(--bg)` table headers (`thead th` at `z-index: 2`, corner `<th>Video</th>` at `z-index: 3`) paint over `.launch-chart .ts-chart-tooltip` wherever they overlap. Executed repro (`docs/reviews/stillstats-384/repro/launch-chart-covered-by-video-list.ts`) at 1440×900 on `/app/?window=first7`: `tipBottom: 711`, `listTop: 696`, `overlapPx: 15`, `coveredInList: 231` hit-test points (`firstCover: {"x":868,"y":695,"tag":"TH","text":"Video"}`), versus `0` covered points when `.chart-plot` has `z-index: auto` (the `$BASE` state). Simply removing `z-index: 0` from `.launch-chart .chart-plot` is not safe because scrolling the launch chart up moves its tooltip under `.controls-bar` (`tipTop: 0`, `barBottom: 94`), where `z-index: 1` in the root stacking context would paint over `.controls-bar`.

**Recommended fix**

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -1703,6 +1703,7 @@
                           >
                             {cardComparison && <ChangeSwitch route={route} />}
                           </ControlsBar>
+                          <div className="channel-content">
                           {editDraft && (
                             <EditLayoutBar
                               layout={editDraft.layout}
@@ -1757,6 +1758,7 @@
                             controlsBar={controlsBar}
                             paid={channelPaidOf(entitlements, shownChannelId)}
                           />
+                          </div>
                         </>
                       )
                     )}
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -2154,6 +2154,18 @@
 .chart-plot {
   position: relative;
   z-index: 0;
 }
+
+.channel-content {
+  position: relative;
+  z-index: 0;
+  display: grid;
+  align-content: start;
+  gap: 1.5rem;
+  min-width: 0;
+}
+
+.launch-chart .chart-plot {
+  z-index: 1;
+}
```

**Remediation brief**

- **Design intent:** The channel screen's `.signed-in-screen` holds `.controls-bar` at `z-index: 1` (sticky across the screen) above all page content at `z-index: 0`, while Base UI `layer="page"` popups portal to the end of `document.body` at `z-index: 0` (painting above all page stacking contexts and below `.controls-bar`). Wrapping the channel screen's below-bar sections (`EditLayoutBar`, `ChannelSummaryFigures`, `VideoList`) in a single `z-index: 0` grid stacking context (`.channel-content`, with `min-width: 0` so the horizontally scrolling video table cannot widen the grid on narrow viewports) lets `.launch-chart .chart-plot` sit at `z-index: 1` above `.video-list-scroll` (`z-index: 0`) inside `.channel-content`, while staying trapped below `.controls-bar` (`z-index: 1`) and below `layer="page"` popups (`z-index: 0` portaled after `.app`). Do not raise `.controls-bar`'s `z-index` above `1` (pinned by `web.test.ts`) and do not use `@tanstack/charts`'s built-in `portal` extension (it uses `popover="manual"` top-layer or `z-index: 2147483647`, which paints over `.controls-bar` and `Toast`).
- **Full surface:** `apps/web/src/App.tsx:1705-1760` (wrap `EditLayoutBar`, `ChannelSummaryFigures`, and `VideoList` in `.channel-content`, keeping `ControlsBar` and the visually-hidden `<h1>` outside it); `apps/web/src/app.css:2154-2157` (add `.channel-content` and `.launch-chart .chart-plot { z-index: 1; }`). No other screen renders `LaunchChart` (`git grep LaunchChart` confirms `ChannelSummaryFigures.tsx` -> `App.tsx` is the only caller), and no CSS rule in `apps/web/src/app.css` uses a direct-child `>` selector on `.signed-in-screen` or a sibling combinator on `.controls-bar`.
- **Must preserve:** `.controls-bar` remains a direct child of `.signed-in-screen` at `z-index: 1` so it sticks across the full screen height and passes `apps/web/test/web.test.ts:1873`, `:1946`, `:2432`; `.video-list-scroll` stays at `z-index: 0` (`web.test.ts:1948`); `.whats-new-banner` stays `firstElementChild` of `.signed-in-screen` (`apps/web/src/app.test.ts:10372`); `@container signed-in-screen` queries still match descendants (`web.test.ts` container tests and `browser-walk.ts`); `min-width: 0` on `.channel-content` preserves 375px horizontal overflow bounds; `LaunchChart` hover card still paints under `.controls-bar` when scrolled up; `AddCardMenu` (`layer="page"`) still paints above `.launch-chart` and below `.controls-bar`.
- **Do not touch:** `.chart-plot { position: relative; z-index: 0; }` for regular stacked metric and retention charts (verified held in attacks 4 and 8), `.controls-bar` `z-index: 1`, and `.video-list-scroll` `z-index: 0`.
- **Proof:** Rebuild the web app (`pnpm --filter @creator-analytics/web build`) and run `node docs/reviews/stillstats-384/repro/launch-chart-covered-by-video-list.ts` from the repository root. Fails now (`coveredInList: 231`, exit 1); must exit 0 with `coveredInList: 0`.

---

### 2. `usePopupLayer` freezes `collisionPadding.top` on mount, hiding an open page tooltip behind `.controls-bar` after the viewport narrows — LOW

- **Location:** `apps/web/src/components/ui/popup-layer.ts:29-56` (`controlsBarBottom`, `usePopupLayer`)
- **Attribution:** introduced. `git log --oneline --reverse -S'usePopupLayer' 153ea857..HEAD` prints `979d9942` (stillstats#384 Draw a page's popups under the sticky controls bar), which created `apps/web/src/components/ui/popup-layer.ts`.
- **Real-world trigger:** A user has keyboard focus on a single upload marker (keeping its `Tooltip`, default `side="top"`, open) and narrows their browser window or rotates a tablet from landscape to portrait so `.controls-bar` wraps onto an extra row (e.g. from `94px` at 1440px to `179px` at 600px), then scrolls or leaves the marker in the band just below the taller bar. LOW: display/legibility defect with narrow attainability (requires resizing the viewport while keeping an ephemeral tooltip open, and the controls bar itself is never covered).

**Evidence**

```ts
// apps/web/src/components/ui/popup-layer.ts:29-32, 53-56
function controlsBarBottom(): number {
  const bar = document.querySelector('.controls-bar')
  return bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0
}
export function usePopupLayer(layer: PopupLayer) {
  const [collisionPadding] = useState(layers[layer].padding)
  return { className: layers[layer].className, collisionPadding }
}
```

**Failure mode**

Because `useState(layers[layer].padding)` captures `controlsBarBottom() + edgePadding` once when the positioner mounts and never updates it, narrowing the viewport from 1440×900 (`barHeight: 94`, `collisionPadding.top: 99`) to 600×900 (`barHeight: 179`) leaves `collisionPadding.top` at `99px`. When the focused marker sits visibly 2px below the stuck controls bar (`markerTop: 181`, `barBottom: 179`), Floating UI thinks `99..181px` is clear and keeps the tooltip on `side="top"` at `144..176px` — completely obscured behind the opaque controls bar (`tipHiddenBehindBar: true`, `document.elementFromPoint` at the tooltip's centre hits a `<span>` inside `.controls-bar`), instead of flipping below its button. Executed repro (`docs/reviews/stillstats-384/repro/resize-hides-open-marker-tooltip.ts`) prints `{"before":{"hasTip":true,"barHeight":94},"after":{"closed":false,"side":"top","barBottom":179,"markerTop":181,"tipTop":144,"tipBottom":176,"tipHiddenBehindBar":true}}` and exits 1.

**Recommended fix**

```diff
--- a/apps/web/src/components/ui/popup-layer.ts
+++ b/apps/web/src/components/ui/popup-layer.ts
@@ -1,4 +1,4 @@
-import { useState } from 'react'
+import { useEffect, useState } from 'react'
 
 /**
  * Where a Popover, a Tooltip or a Dropdown Menu draws (stillstats#384). Its button is either in the
@@ -27,6 +27,7 @@
 
 /** How far down the window the controls bar reaches now: 0 on a screen without one. */
 function controlsBarBottom(): number {
+  if (typeof document === 'undefined') return 0
   const bar = document.querySelector('.controls-bar')
   return bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0
 }
@@ -51,6 +52,29 @@
  * least far, so a scroll after the popup opened leaves the padding at least as tall as the bar.
  */
 export function usePopupLayer(layer: PopupLayer) {
-  const [collisionPadding] = useState(layers[layer].padding)
+  const [collisionPadding, setCollisionPadding] = useState(layers[layer].padding)
+  useEffect(() => {
+    const update = () => setCollisionPadding(layers[layer].padding())
+    update()
+    if (layer !== 'page' || typeof document === 'undefined') return
+    const bar = document.querySelector('.controls-bar')
+    if (!bar) return
+    if (typeof ResizeObserver === 'function') {
+      const observer = new ResizeObserver(update)
+      observer.observe(bar)
+      return () => observer.disconnect()
+    }
+    window.addEventListener('resize', update)
+    return () => window.removeEventListener('resize', update)
+  }, [layer])
   return { className: layers[layer].className, collisionPadding }
 }
```

**Remediation brief**

- **Design intent:** `usePopupLayer` is mounted inside each Base UI `Portal` only while a popup is open, so subscribing to `.controls-bar` resizes with `ResizeObserver` (matching the repo's existing pattern in `apps/web/src/bar-height.ts`, `holdBarHeightOn`) runs only for open `page` popups and disconnects on close. Calling `update()` inside the effect also handles a dynamic `layer` prop change; guarding `typeof document === 'undefined'` prevents an SSR throw if a popup ever renders open on the server. Fallback failure path: in an environment lacking `ResizeObserver`, the `window` `resize` listener still refreshes `collisionPadding` on viewport resize, and if `.controls-bar` is absent or detached, `controlsBarBottom()` returns `0` and leaves `edgePadding` intact.
- **Full surface:** `apps/web/src/components/ui/popup-layer.ts:1`, `:29-32`, `:53-56`. Its three callers (`apps/web/src/components/ui/popover.tsx:67`, `apps/web/src/components/ui/tooltip.tsx:67`, `apps/web/src/components/ui/dropdown-menu.tsx:73`) require no signature changes.
- **Must preserve:** `controlsBarBottom()` still returns `0` on screens without `.controls-bar` (Settings, etc.); `top` layer still returns `{ className: 'isolate z-2', collisionPadding: 5 }` without observing `.controls-bar`; `browser-walk.ts` stillstats#384 steps at 1440px, 1280px, and 375px and `apps/web/src/summary-notes.test.ts` continue to pass.
- **Do not touch:** `PopoverContent`, `TooltipContent`, `DropdownMenuContent`, and `UploadMarkers` (`ResizeObserver` on `.upload-markers-track` stays separate).
- **Proof:** Rebuild the web app (`pnpm --filter @creator-analytics/web build`) and run `node docs/reviews/stillstats-384/repro/resize-hides-open-marker-tooltip.ts` from the repository root. Fails now (`tipHiddenBehindBar: true`, exit 1); must exit 0 with the tooltip flipped below its marker (`side: "bottom"`, `tipTop >= barBottom`).

---

### 3. `popup-layer.ts` extracted positioner Tailwind classes outside the per-component ADR 0014 rule 3 built-CSS check — LOW

- **Location:** `apps/web/src/components/ui/popup-layer.ts:34-45`, `apps/web/test/web.test.ts:416-425`
- **Attribution:** introduced. Before this branch (`153ea857`), `isolate` and `z-2` lived in JSX `className="..."` attributes in `apps/web/src/components/ui/tooltip.tsx`, `popover.tsx`, and `dropdown-menu.tsx`, where `classNamesIn()` extracted and verified them in `apps/web/test/web.test.ts:416-449`. Commit `979d9942` (stillstats#384 Draw a page's popups under the sticky controls bar) moved them into bare object string literals in `popup-layer.ts` without adding `popup-layer.ts` to `web.test.ts`.
- **Real-world trigger:** None today — Tailwind currently emits `.isolate`, `.z-0`, and `.z-2` in `apps/web/dist/assets/index-*.css`, and the whole-sheet ADR 0014 test at `web.test.ts:347` still scans the compiled CSS for colours and shadcn defaults. A future class added to `popup-layer.ts` that emits nothing or adds a transition/animation would silently bypass the per-component `components/ui` test (`web.test.ts:416`), breaking the convention documented at `apps/web/src/components/ui/dropdown-menu.tsx:103`. LOW, capped: no runtime user path today.

**Evidence**

```ts
// apps/web/src/components/ui/popup-layer.ts:34-45
const layers: Record<PopupLayer, { className: string; padding: () => Padding }> = {
  page: {
    className: 'isolate z-0',
    padding: () => ({
      top: controlsBarBottom() + edgePadding,
      ...
    }),
  },
  top: { className: 'isolate z-2', padding: () => edgePadding },
}
```

**Failure mode**

`apps/web/test/built-css.ts:189-201` (`classNamesIn`) extracts only `className="..."` JSX attributes and strings inside `cn(...)` / `cva(...)` calls (matching `apps/web/src/components/ui/dropdown-menu.tsx:103`: `A cn() call, not a bare string, so the built CSS test reads its classes`). Running `node docs/reviews/stillstats-384/repro/popup-layer-built-css-classes.ts` prints `{"extracted":[],"missingClasses":["isolate","z-0","z-2"],"listedInWebTest":false}` and exits 1.

**Recommended fix**

```diff
--- a/apps/web/src/components/ui/popup-layer.ts
+++ b/apps/web/src/components/ui/popup-layer.ts
@@ -1,4 +1,5 @@
 import { useState } from 'react'
+import { cn } from '@/lib/utils'
 
 /**
  * Where a Popover, a Tooltip or a Dropdown Menu draws (stillstats#384). Its button is either in the
@@ -33,15 +34,15 @@
 
 const layers: Record<PopupLayer, { className: string; padding: () => Padding }> = {
   page: {
-    className: 'isolate z-0',
+    className: cn('isolate z-0'),
     padding: () => ({
       top: controlsBarBottom() + edgePadding,
       right: edgePadding,
       bottom: edgePadding,
       left: edgePadding,
     }),
   },
-  top: { className: 'isolate z-2', padding: () => edgePadding },
+  top: { className: cn('isolate z-2'), padding: () => edgePadding },
 }
 
 /**
--- a/apps/web/test/web.test.ts
+++ b/apps/web/test/web.test.ts
@@ -420,6 +420,7 @@
     'popover.tsx',
     'dropdown-menu.tsx',
     'calendar.tsx',
     'dialog.tsx',
+    'popup-layer.ts',
   ])(
```

**Remediation brief**

- **Design intent:** Every file under `apps/web/src/components/ui/` that declares Tailwind utility classes wraps non-JSX class strings in `cn()` (precedent: `apps/web/src/components/ui/dropdown-menu.tsx:104`) and is listed in `apps/web/test/web.test.ts:416-425` so ADR 0014 rule 3 verifies that every written class emits a rule, uses no colour outside tokens, uses no shadcn default, and declares no transition or animation.
- **Full surface:** `apps/web/src/components/ui/popup-layer.ts:1`, `:36`, `:44` and `apps/web/test/web.test.ts:416-425`.
- **Must preserve:** `apps/web/test/built-css.test.ts` (18 tests) and `apps/web/test/web.test.ts` ADR 0014 checks; `cn('isolate z-0')` and `cn('isolate z-2')` evaluate to the same class strings at runtime.
- **Do not touch:** `apps/web/test/built-css.ts` (`classNamesIn` already handles `cn(...)` cleanly without scanning arbitrary object literals).
- **Proof:** Run `node docs/reviews/stillstats-384/repro/popup-layer-built-css-classes.ts` from the repository root (fails now with `extracted: []`, `listedInWebTest: false`; must exit 0) and run `apps/web/test/web.test.ts`'s `popup-layer.ts` case.

## Reviewed and Dismissed

- held: Stacked `MetricCharts` hover cards vs sibling `.chart-plot` — hovered 10%, 50%, and 90% heights across all 6 stacked plots at 1440×900 and the single plot at 375×812 with `release_card_comparison: true`; TanStack Charts clamps each hover card inside its own `.chart-plot` with 0 covered pixels.
- held: Clustered `TileMarker` popover scrolled under stuck `.controls-bar` — pinned `.upload-marker-card` at 375×812 on `/app/?window=365d` and scrolled its button under the stuck bar (`tileY: 107`, `popTop: 135`, `barBottom: 236`); hit-testing found `overBar: null`.
- held: `Toggletip` on short viewports (667×320 landscape phone and 1440×420 scroll trajectory) — at 667×320 with button 2px under the bar (`btnTop: 181`, `barBottom: 179`), Base UI's `fallbackAxisSide: 'end'` placed the popover at `side="left"` (`popTop: 184`, `clippedByBar: false`); across 10×40px scroll steps at 1440×420 from near bottom past the stuck bar, `overBar` stayed `false` at every step.
- held: `AddCardMenu` in `EditLayoutBar` at 1280×800 and 1440×900 — opened 2px below the stuck bar (`btnTop: 97`, `barBottom: 94`) and at `scrollY = 0`; menu stayed on `side="bottom"` with `coveredByBar: 0` and `overBar: 0`.
- held: `VideoDetail` hover cards across all 6 `.cursor-plot` charts (metric charts and retention plots) scrolled halfway under `.controls-bar` at 1440×900 — every hover card reached under the stuck bar (`tipTop: 22` or `54` vs `barBottom: 94`) with `overBar: null`.
- held: Mirror `UploadMarkers` row (`.upload-markers-mirror` under Engaged views) 2px below `.controls-bar` at 1440×900 on `/app/?window=365d` — hovered marker opened its tooltip on `side="bottom"` at `tipTop: 125` (clear of `barBottom: 94`).
- held: `ControlsBar` custom range popover during scroll, collapsed `Sidebar` tooltip, and `Toast` `z-index` at 1280×800 — custom range opened at `scrollY = 0` tracked `.controls-bar` after a 400px scroll (`afterTop: 85`, `barBottom: 94`, `covered: null`), collapsed sidebar tooltip painted at `z-index: 2` (`topHitInTip: true`), and `[data-slot="toast-viewport"]` computed `z-index: 3`.
- held: Edit-mode card remove control (`.summary-grid-remove`, `z-index: 2` inside `.summary-grid-editing` `z-index: 0`) and 375px `.header-menu-panel` (`z-index: 2`) vs open `Toggletip` — in edit mode at 1280×800 the open toggletip had `covered: null` over adjacent cards; at 375×812 clicking `.header-menu-button` dismissed the toggletip (`tipStillOpen: false`) while opening `.header-menu-panel`.
- held: `SingleMarker` opened at `scrollY = 0` then scrolled at 375×812 (focusing moved the marker into view before opening, and scrolling to 70px below the stuck bar kept `side="top"` at `tipTop: 270` clear of `barBottom: 236`); cleared: `usePopupLayer` SSR throw (`apps/web/src/components/ui/popup-layer.ts:30`) and dynamic `layer` prop change — all six callers pass a literal `'page'` or `'top'`, and Base UI's `Portal` does not mount `Positioner` while closed in SSR (`renderToStaticMarkup` never reaches `usePopupLayer`).
- cleared: `.signed-in-screen` `container: signed-in-screen / inline-size` (`apps/web/src/app.css:3595-3597`) — CSSWG #10544 removed layout containment from `container-type: inline-size` across Chrome 129+, Firefox 133+, and Safari 18.4+, and Chrome 159 confirmed `.controls-bar` (`z-index: 1`) paints above `document.body`-portaled `z-index: 0` popups.
- cleared: `.card:has(> dt > .card-info)` (`apps/web/src/app.css:1001`) and `.card-choose-detail` (`apps/web/src/app.css:938`) — `apps/web/src/Cards.tsx:53-80` always renders `<Toggletip>` as `<div className="card..."><dt>...<PopoverTrigger className="card-info" /></dt></div>`, and `apps/web/src/video-detail.ts:44` / `apps/web/src/metric-charts.ts` never offer `detailChart: 'rpm'` without `chart: 'revenue'` (which sets `.card-chooser` `z-index: 0`).
- cleared: Base UI `MenuPositioner` `InternalBackdrop` (`apps/web/node_modules/@base-ui/react/utils/InternalBackdrop.mjs`) on `AddCardMenu` (`layer="page"`) — `InternalBackdrop` renders `position: fixed; inset: 0` with no `z-index` (stack level 0), so `.controls-bar` (`z-index: 1`) sits above it and pointer clicks on the bar dismiss the menu via Floating UI's document `useDismiss` listener while reaching the bar.
- cleared: `EmptyGrid` `AddCardMenu` (`apps/web/src/LayoutChoice.tsx:106`) and `SidebarChannelPicker` `SelectContent` (`apps/web/src/components/ui/select.tsx:54`) — `EmptyGrid` reuses `AddCardMenu` (`layer="page"`), and `SelectContent` is used only in `SidebarChannelPicker` (in the sidebar and narrow header menu panel) with `isolate z-2`, matching `layer="top"`.

## Verdict

Not ready to merge: 1 MEDIUM merge blocker (Finding 1: launch chart hover card painted over by `.video-list-scroll` on custom layouts without Average view duration) and 2 LOW follow-ups (Finding 2: stale `collisionPadding` after viewport resize wraps `.controls-bar` taller; Finding 3: `popup-layer.ts` outside the per-component ADR 0014 built-CSS test).

## Remediation, 2026-12-11

| Finding    | Commit                                                                                                  | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Comments added                                                                                                                             | Verify verdict                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| 1 (MEDIUM) | `c71d6dfc` stillstats#384 pre-PR review 1 finding 1: the video list paints over the launch chart's card | red→green: `node docs/reviews/stillstats-384/repro/launch-chart-covered-by-video-list.ts` (`coveredInList` 231 → 0), and the new walk step "state: the launch chart's card paints over the video list" in `pnpm test:browser` (failed at `321, 596: th "Video"` as the walk's only failure, then the walk passed, 219 steps); preserve: `pnpm test` (285 files), `pnpm lint`, `pnpm typecheck`, and a scratch check that a key-opened launch card scrolled under the stuck bar paints over none of it (2370 points) | 7 (the walk step's why, and its line in the walk's header list; both state what the step checks and why the layout and the pointer events) | proved by execution                                                 |
| 2 (LOW)    | deferred                                                                                                | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | none                                                                                                                                       | not worked: LOW, deferred by the remediation skill unless asked for |
| 3 (LOW)    | deferred                                                                                                | none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | none                                                                                                                                       | not worked: LOW, deferred by the remediation skill unless asked for |

### Known regressions, deferred

- None.

### Rework briefs

- None: no rework pass ran.

## Approach decisions

- Paint order of the channel screen under the controls bar: one wrapper, `.channel-content`, holds everything below the bar in its own `z-index: 0` stacking context with the screen's grid, gap and `min-width: 0`, so a part inside it (the launch chart's plot at `z-index: 1`) can rise over a later part (`.video-list-scroll`) and still sit under the bar and under `layer="page"` popups. Precedent: the existing `z-index: 0` stacking contexts of `.video-list-scroll` and `.card-chooser`, which keep their insides under the bar. Raising the bar, or the library's portal extension, stays rejected as in finding 1's brief.
