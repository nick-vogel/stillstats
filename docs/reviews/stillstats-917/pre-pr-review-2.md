# Pre-PR review: stillstats#917 Show a day's engaged views in Studio's Views chart hover card (adversarial)

**Branch:** `stillstats-917-hover-card` vs `origin/main` (merge-base `ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb`, Merge pull request #912 from nick-vogel/stillstats-866-chart-line)
**Reviewed at:** HEAD `34a671159d41624f2bfea53e5819792a86f88240` (stillstats#917 pre-PR review 1), clean tree at start, 11 files total (8 code and test files, 3 prior review files), +806 / -24
**Reviewed against:** [stillstats#917](https://github.com/nick-vogel/stillstats/issues/917), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `youtube-test-limits.md`), `docs/adr/0008-studio-only-extension-on-the-official-api.md`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                   | Method                                                                                        | Result                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Extension typecheck                                                                                                                                                                                     | `pnpm --filter @creator-analytics/extension typecheck`                                        | Passed                                                             |
| Lint and test-limits                                                                                                                                                                                    | `pnpm exec biome check` on all 8 touched code and test files + `node lint/test-limits.mjs`    | Passed (0 errors, 0 warnings)                                      |
| Public repository hygiene                                                                                                                                                                               | `pnpm check:private --range ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb..HEAD`                   | Passed (0 findings)                                                |
| Extension unit suite                                                                                                                                                                                    | `pnpm exec vitest run apps/extension/`                                                        | Passed (40 files, 1,330 tests)                                     |
| Attack 1 (`chart-line.ts`, `hover-card.ts`): in-place SVG redraw with equivalent scale top (different tick count)                                                                                       | Executed in jsdom via `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (test 1) | Broke (Confirmed Issue #1, LOW)                                    |
| Attack 2 (`chart-line.ts`, `hover-card.ts`): leaving Overview tab while section stays mounted in DOM                                                                                                    | Executed in jsdom via `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (test 2) | Broke (Confirmed Issue #2, LOW)                                    |
| Attack 3 (`hover-card.ts`, `analytics.ts`, `chart-line.ts`): end-to-end 28-day, 90-day, and 365-day (More combobox) hover cards and in-place combobox text switch to "December"                         | Executed in jsdom probe against `videoAnalyticsPage` + `watchPage`                            | Held                                                               |
| Attack 4 (`chart-line.ts`, `hover-card.ts`): period switch with open hover card before sweep, rapid 7 -> 28 -> 7 bounce, and sweep removal without hover                                                | Executed in jsdom probe against `videoAnalyticsPage` + `watchPage`                            | Held                                                               |
| Attack 5 (`chart-line.ts`, `hover-card.ts`, `video-row.ts`): `standsOn` redraw while hover card is open (held) and Video A -> Video B navigation with both sections mounted during pending read (broke) | Executed in jsdom via `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (test 3) | Broke (Confirmed Issue #3, LOW)                                    |
| Attack 6 (`hover-card.ts`, `render.ts`): in-place body child replacement, `x1` moves reusing body with changing `cardTop`, and clearing chart holder while hovercard remains                            | Executed in jsdom probe against `videoAnalyticsPage` + `watchPage`                            | Held                                                               |
| Attack 7 (`hover-card.ts`): zero-width plot, non-zero guide width, out-of-range/NaN `x1` (held) and zero-height hidden guide at `(0, 0)` near viewport left (broke)                                     | Executed in jsdom via `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (test 4) | Broke (Confirmed Issue #4, LOW)                                    |
| Attack 8 (`chart-scale.ts`): `pointAt` and `linePoints` edge inputs (`0.25` boundary, `-0`, `Infinity`, `NaN`, leap-year 365-day span, `length: 1`)                                                     | Executed in jsdom probe + caller inspection (`chart-line.ts:20-25`)                           | Cleared (`length <= 1` unreachable; all reachable boundaries held) |
| Attack 9 (`hover-card.ts`, `chart-line.ts`): malformed/empty `locale` passed to `keepHoverRow`                                                                                                          | Caller inspection (`studio.content.ts:15`, `states.ts:162`)                                   | Cleared (unreachable in production)                                |
| Attack 10 (`render.ts`): `renderHoverRow` zero/negative growth, negative `cardTop`, double `remove()`, and shadow structure                                                                             | Executed in jsdom probe directly against `renderHoverRow`                                     | Held                                                               |
| Attack 11 (`selectors/analytics.ts`): `hubHoverCardIn` ignoring fixture hidden template and handling detached/partial DOM                                                                               | Executed in jsdom probe directly against `hubHoverCardIn`                                     | Held                                                               |
| Attack 12 (`page-boundary.test.ts`, promise): 10 hovers across days trigger zero extra API calls and zero text reads inside `.aplos-hovercard`                                                          | Executed in jsdom probe with `Node.prototype.textContent` spy + `asked` log                   | Held                                                               |

**Overall:** The branch satisfies its core acceptance criteria across 7, 28, 90, and 365 days, "Since published", unprocessed days, period switches, flag takedown, and the page-boundary privacy rule with zero CRITICAL, HIGH, or MEDIUM breaks. Four LOW edge-case breaks were proved by execution (a `drawnFrom` vs `labelsOf` desync on an equivalent in-place SVG redraw, two `sweep()` lifecycle gaps when `up.host` or `up.figure` is detached while `up.section` stays connected, and `shareOf` accepting a zero-height guide `DOMRect`). None blocks the PR; all four can ship as follow-ups.

## Confirmed Issues

### 1. `viewsChartLine.draw()` keeps a stale `keepHoverRow` when Studio redraws the SVG with different labels for the same scale top and plot box — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:176-183`, `apps/extension/src/surfaces/hover-card.ts:46`, `apps/extension/src/surfaces/hover-card.ts:59`
- **Attribution:** Introduced in `882a5e19e36885b625ef82cdec8fa31cb1fa2377` (stillstats#917 Show a day's engaged views in the card Studio opens on its Views chart). `apps/extension/src/surfaces/hover-card.ts` is a new file absent at `$BASE` (`ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb`), and it added `labelsOf(now) === labels` while `drawnFrom` in `chart-line.ts` (pre-existing from `$BASE` lines 165-170) only hashes `[points, words, ...place.map(Math.round)]`.
- **Real-world trigger:** Studio redraws `svg.aplos-chart-svg` inside the same `.aplos-chart-container` with a different y-axis tick count or formatting that resolves to the same `scaleTopOf` (for example, `['6', '3', '0']` instead of `['6', '4', '2', '0']`, or `['6.0K', '4.0K', '2.0K', '0']` instead of `['6K', '4K', '2K', '0']`) or a different date label format for the same `lastDay`, while the plot box rounds to the same integer pixels. **LOW, capped:** no observed Studio redraw changes tick count or label format without also changing the plot height/width or data top; upgrade to MEDIUM if live Studio redraws ticks in place with the same top and rounded plot box (check by resizing or toggling Studio panels on a 7-day or 28-day chart in Chrome).

**Evidence** — `apps/extension/src/surfaces/chart-line.ts:176-183` and `apps/extension/src/surfaces/hover-card.ts:59`:

```ts
      const drawnFrom = (host: HTMLElement) => {
        const origin = host.getBoundingClientRect()
        const place = [box.left - origin.left, box.top - origin.top, box.width, box.height]
        return JSON.stringify([points, words, ...place.map(Math.round)])
      }
      if (up?.host.isConnected && up.figure === figure && up.drawnFor === drawnFrom(up.host)) return
```

```ts
    const stands = now && hubPeriodIn(section)?.words === words && labelsOf(now) === labels
```

**Failure mode** — `viewsChartLine.draw()` sees identical `points`, `words`, and rounded `place`, so it returns early while keeping the existing `up.host` and `keepHoverRow`. On every subsequent hover, `keepHoverRow`'s `labelsOf(now) === labels` evaluates to `false` against the old snapshot, permanently suppressing the engaged views row in Studio's hover card while the engaged views line remains drawn. Proved by test 1 in `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (hovering `1/6` returns `undefined` instead of `['6', 'engaged views']` after redrawing with `['6', '3', '0']`).

**Recommended fix** — include `chart.scaleLabels` and `chart.dateLabels` in `drawnFrom` in `apps/extension/src/surfaces/chart-line.ts`:

```diff
       const drawnFrom = (host: HTMLElement) => {
         const origin = host.getBoundingClientRect()
         const place = [box.left - origin.left, box.top - origin.top, box.width, box.height]
-        return JSON.stringify([points, words, ...place.map(Math.round)])
+        return JSON.stringify([
+          points,
+          words,
+          chart.scaleLabels,
+          chart.dateLabels,
+          ...place.map(Math.round),
+        ])
       }
```

**Remediation brief**

- **Design intent:** `keepHoverRow` snapshots both `scaleLabels` and `dateLabels` so it drops its row immediately if Studio reuses the chart container for another period or another metric on the same dates before `page-watcher` runs a pass. `viewsChartLine.draw()` must therefore treat any change to `chart.scaleLabels` or `chart.dateLabels` as a new chart state so it restarts `keepHoverRow` with the new snapshot rather than leaving `up` and `keepHoverRow` out of sync.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:176-183` (sole `drawnFrom` definition); `apps/extension/src/surfaces/hover-card.ts:7-9` (`labelsOf`, unchanged, stays consistent with `drawnFrom`).
- **Must preserve:** Keep `scaleLabels` inside `hover-card.ts`'s `labelsOf` (dropping it would weaken the guard if Studio swaps to a non-Views metric on the same dates). Keep unchanged-chart passes reusing the same `up.host` without redrawing (`apps/extension/src/surfaces/chart-line.test.ts`: `'a change of page that leaves the chart as it is keeps the same line'`, `'a key that pushes the chart down leaves the line on the chart'`).
- **Do not touch:** `apps/extension/src/surfaces/hover-card.ts:45-68` period and label checks (tested by Attack 3 and Attack 4 in Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/adversarial.vitest.config.ts --root . -t "1. in-place SVG redraw"` (fails red on HEAD `34a67115`, passes after fix).

### 2. `viewsChartLine.sweep()` skips `takeDown()` when `page-watcher` removes the surface on a tab change with the section still mounted, leaking `keepHoverRow`'s `MutationObserver` and `ResizeObserver` — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:132-136`, `apps/extension/src/surfaces/hover-card.ts:71-78`
- **Attribution:** `keepHoverRow`'s `MutationObserver` leak is introduced in `882a5e19e36885b625ef82cdec8fa31cb1fa2377` (`apps/extension/src/surfaces/hover-card.ts` is new); `sweep()` omitting `up.host.isConnected` is pre-existing and widened here (`git show ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb:apps/extension/src/surfaces/chart-line.ts` lines 119-123 already checked only `up.section.isConnected && hubPeriodIn(up.section)?.words === up.words`, leaking `ResizeObserver`, and this branch added `stopHoverRow` to `takeDown()`).
- **Real-world trigger:** A creator navigates from a video's Overview tab (`hub_overview`) to Reach, Engagement, Audience, or Revenue (`hub_reach`, etc.) in Studio while Studio keeps the Overview section DOM mounted in a hidden tab panel (the same DOM model used in `apps/extension/src/surfaces/chart-line.test.ts:543`). `page-watcher.ts:551` calls `removeSurface(document, 'analytics')` (detaching `up.host`, `row.host`, and `lift`), then calls `surface.sweep()`. Because `up.section.isConnected` and `hubPeriodIn(up.section)?.words === up.words` remain `true`, `takeDown()` never runs and both observers remain connected. No wrong number is shown because `line.isConnected` gates `fill()`.

**Evidence** — `apps/extension/src/surfaces/chart-line.ts:132-136`:

```ts
    /** Takes the line down once Studio shows another period or draws the section anew. */
    sweep(): void {
      if (!up) return
      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
      if (!stands) takeDown()
    },
```

**Failure mode** — leaving `hub_overview` for `hub_reach` while `up.section` remains in the DOM detaches `up.host` via `removeSurface(document, 'analytics')`, but `sweep()` never calls `takeDown()`. Both `keepHoverRow`'s `MutationObserver` on `chart.holder.parentElement` and `viewsChartLine`'s `ResizeObserver` on `chart.holder` stay subscribed and continue firing callbacks on other tabs until the user returns to an Overview tab. Proved by test 2 in `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (neither `MutationObserver.disconnect` nor `ResizeObserver.disconnect` is called after navigating to `hub_reach`).

**Recommended fix** — require `up.host.isConnected` and `up.figure.isConnected` in `viewsChartLine`'s `sweep()` (also closes Confirmed Issue #3):

```diff
     sweep(): void {
       if (!up) return
-      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
+      const stands =
+        up.host.isConnected &&
+        up.figure.isConnected &&
+        up.section.isConnected &&
+        hubPeriodIn(up.section)?.words === up.words
       if (!stands) takeDown()
     },
```

**Remediation brief**

- **Design intent:** `page-watcher.ts:551-553` removes the surface's DOM hosts via `removeSurface(document, 'analytics')` when leaving a surface's URL and then immediately calls `surface.sweep()`. Because `up` is never reusable once `up.host` or `up.figure` is detached (`draw()` at `chart-line.ts:183` already requires `up?.host.isConnected` and `analytics.ts:243` requires `figureHost?.isConnected`), `sweep()` checking both disconnects `keepHoverRow`'s `MutationObserver` and `viewsChartLine`'s `ResizeObserver` as soon as the surface is removed. Note that `watcher.stop()` (`page-watcher.ts:650`) does not invoke `sweep()`, only `removeSurface`, which is an existing content-script teardown boundary outside this branch.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:132-136` (the sole `sweep()` implementation for `viewsChartLine`, wired at `apps/extension/src/surfaces/analytics.ts:189`).
- **Must preserve:** Period-switch takedown (`apps/extension/src/surfaces/chart-line.test.ts`: `'another period takes it down at once...'`, `'another period takes it down while that period\'s figure is still being read'`), tab-leave takedown (`'leaving the Overview tab takes it down'`, `'is left with nothing of ours by another tab of the page'`), and `standsOn` redraw recovery (when `videoRowPlacer` detaches `up.figure`, `sweep()` takes down `up` and the following `chartLine.draw()` redraws cleanly).
- **Do not touch:** `apps/extension/src/surfaces/hover-card.ts:57` (`line.isConnected` guard remains a synchronous backstop before the scheduled `sweep()` tick runs, verified by Attack 6 in Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/adversarial.vitest.config.ts --root . -t "2. leaving Overview tab"` (fails red on HEAD `34a67115`, passes after fix).

### 3. Navigating to another video while the previous video's section stays mounted leaves the old chart line and hover row up while the new read is pending — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:132-136`, `apps/extension/src/surfaces/analytics.ts:189`
- **Attribution:** Hover row retention is introduced in `882a5e19e36885b625ef82cdec8fa31cb1fa2377` (`apps/extension/src/surfaces/hover-card.ts`); `sweep()` omitting `up.figure.isConnected` is pre-existing and widened here (`git show ec67235f5e0c955b494ac3e3a2b9ae28c86caaeb:apps/extension/src/surfaces/chart-line.ts` lines 119-123).
- **Real-world trigger:** Navigating from Video A (`ownvideo002`) to Video B (`ownvideo003`) on `hub_overview` when Studio has mounted Video B's section while Video A's section is still connected in the DOM and Video B's `read-videos` request is pending. `videoRowPlacer` immediately detaches Video A's `figureHost` (`up.figure`) via `judge(before)` (`apps/extension/src/surfaces/video-row.ts:157-159`), but `chartLine.sweep()` only checks `up.section.isConnected && hubPeriodIn(up.section)?.words === up.words`. **LOW, capped:** in normal Studio SPA transitions Video A's section is unmounted before or when Video B mounts (and when Video B's section is absent, `analytics.ts:192` already calls `chartLine.takeDown()`); upgrade to MEDIUM if Studio keeps both videos' sections mounted concurrently during slow navigations.

**Evidence** — `apps/extension/src/surfaces/chart-line.ts:132-136` and `apps/extension/src/surfaces/video-row.ts:157-159`:

```ts
    sweep(): void {
      if (!up) return
      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
      if (!stands) takeDown()
    },
```

```ts
    const judge = (before: PlacedEntry) => {
      if (!forThisRead(before)) {
        for (const host of before.hosts) host.remove()
        mayBeUp.delete(before)
      }
```

**Failure mode** — while `videoRowPlacer` awaits Video B's `read-videos` after stripping Video A's figure and line, Video A's chart line (`up.host`) and hover card row (`row.host` and `lift`) remain attached to Video A's section. Proved by test 3 in `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (`inCard()` still returns `['6', 'engaged views']` and `lines()` stays length 1 after navigating to `ownvideo003` with a pending `read-videos`).

**Recommended fix** — closed by the same `up.host.isConnected && up.figure.isConnected` check in `viewsChartLine.sweep()` shown in Confirmed Issue #2 (`apps/extension/src/surfaces/chart-line.ts:132-136`).

**Remediation brief**

- **Design intent:** `up.figure` is owned by `videoRowPlacer` (`apps/extension/src/surfaces/video-row.ts`). Whenever `videoRowPlacer` removes `up.figure` for a different video, window, period, or `standsOn` redraw, the chart line and hover row keyed beside `up.figure` must come down on the `sweep()` tick without waiting for the new video's `read-videos` request to settle.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:132-136` (shared fix with Confirmed Issue #2).
- **Must preserve:** Same-video `standsOn` redraw must cleanly restore the line and hover row once `read-videos` resolves (verified by the first half of Attack 5, and `apps/extension/src/surfaces/chart-line.test.ts` full suite).
- **Do not touch:** `apps/extension/src/surfaces/video-row.ts` (`judge` and `removeSurface` already behave correctly).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/adversarial.vitest.config.ts --root . -t "3. navigating to another video"` (fails red on HEAD `34a67115`, passes after fix).

### 4. `shareOf` does not reject a zero-height hidden guide line, mapping `(0, 0)` to a day near the viewport's left edge — LOW

- **Location:** `apps/extension/src/surfaces/hover-card.ts:12-18`
- **Attribution:** Introduced in `882a5e19e36885b625ef82cdec8fa31cb1fa2377` (`apps/extension/src/surfaces/hover-card.ts` is a new file absent at `$BASE`).
- **Real-world trigger:** Requires Studio to keep `.aplos-hovercard` visible while hiding `line.dot-follow-domain-line` via `display: none` (producing `DOMRect(0, 0, 0, 0)`) at the same time `plot.left` is within 0.25 day-steps of the viewport left edge (`< 25px` on a 600px 7-day chart, or horizontally scrolled so a processed day sits at viewport `x = 0`). **LOW, capped:** manufactured geometry state with no observed Studio path (issue #917 documents that Studio shows the guide line on hovered days and hides the card via `opacity` when the pointer leaves); upgrade to MEDIUM if Studio ever hides `line.dot-follow-domain-line` with `display: none` while `.aplos-hovercard` is visible (check in Chrome DevTools by hovering an unprocessed or empty day on a 7-day chart).

**Evidence** — `apps/extension/src/surfaces/hover-card.ts:12-18`:

```ts
function shareOf(guide: Element, plot: Element): number {
  const [line, area] = [guide, plot].map((part) => part.getBoundingClientRect()) as [
    DOMRect,
    DOMRect,
  ]
  return (line.left + line.width / 2 - area.left) / area.width
}
```

**Failure mode** — when `guide.getBoundingClientRect()` is `DOMRect(0, 0, 0, 0)` and `plot.left` is `10px` (`width = 600px`), `shareOf` returns `(0 - 10) / 600 = -0.0167`, whose distance from Day 0 (`x = 0`) on a 7-day chart is `0.10 < 0.25`, causing `pointAt` to return Day 0's engaged views (`3`). Proved by test 4 in `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts` (`inCard()` returns `['3', 'engaged views']` instead of `undefined`).

**Recommended fix** — require a rendered guide (`line.height > 0`) and positive plot width (`area.width > 0`) in `shareOf`:

```diff
 function shareOf(guide: Element, plot: Element): number {
   const [line, area] = [guide, plot].map((part) => part.getBoundingClientRect()) as [
     DOMRect,
     DOMRect,
   ]
+  if (!(line.height > 0 && area.width > 0)) return Number.NaN
   return (line.left + line.width / 2 - area.left) / area.width
 }
```

**Remediation brief**

- **Design intent:** `line.dot-follow-domain-line` is a vertical line spanning the plot's height (`height > 0`, e.g. `150px` in `chart-line.test.ts:61`). A `DOMRect` with `height === 0` means the guide is not rendered (such as `display: none`), so its `(0, 0)` origin carries no chart coordinate and must return `NaN` so `pointAt` yields `undefined`.
- **Full surface:** `apps/extension/src/surfaces/hover-card.ts:12-18` (sole `shareOf` function, private to `hover-card.ts`).
- **Must preserve:** Visible vertical guides with `width === 0, height > 0` and with non-zero stroke `width > 0, height > 0` continue to map to `(line.left + line.width / 2 - area.left) / area.width` (`apps/extension/src/surfaces/chart-line.test.ts`: all hover-card tests in `'the card Studio opens on a hovered day'`).
- **Do not touch:** `apps/extension/src/surfaces/chart-scale.ts:236-239` (`pointAt` already returns `undefined` for `NaN`, tested by `chart-scale.test.ts:229`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-917/repro/adversarial.vitest.config.ts --root . -t "4. zero-height hidden guide"` (fails red on HEAD `34a67115`, passes after fix).

## Reviewed and Dismissed

- held: Attack 3 (`videoAnalyticsPage` + `watchPage` on `video-analytics-hub-28-days`, `video-analytics-hub-90-days`, and `"365 days"` picked from the `More` `role="combobox"` chip, then mutating the combobox text node in place to `"December"`): first, middle, and last processed days showed the exact figures, unprocessed days showed nothing, and switching the combobox text to `"December"` cleared the card and suppressed subsequent hovers.
- held: Attack 4 (`videoAnalyticsPage` + `watchPage` on `video-analytics-hub-7-days`): switching period to 28 days and hovering before `passEveryMs` removed the row immediately, bouncing 7 -> 28 -> 7 before sweep restored the row, and picking 28 days without hovering cleared the open card on the `sweep()` tick.
- held: Attack 6 (`videoAnalyticsPage` + `watchPage` on `video-analytics-hub-7-days`): replacing `ytcp-hover-card-view-model` children in place, reusing `body` across `x1` day moves with `cardTop` changing `300 -> 15 -> 300`, and clearing `.aplos-chart-container` while `.aplos-hovercard` remained in the container all maintained a single row and accurate lift with zero duplicates and clean removal.
- cleared: Attack 8 (`apps/extension/src/surfaces/chart-line.ts:20-25`, `lengthOf` restricts `length` to `7`, `28`, `90`, or `365`, so `length <= 1`, where `linePoints` yields `x: NaN` and `pointAt` matches any finite `x`, cannot reach `linePoints` or `pointAt` from any production caller; all reachable boundaries including `0.25` vs `0.2499`, `-0`, `±Infinity`, `NaN`, and a leap-year 365-day span held in execution).
- cleared: Attack 9 (`apps/extension/src/entrypoints/studio.content.ts:15` supplies `navigator.language`, and `apps/extension/src/surfaces/states.ts:162` already calls `new Intl.NumberFormat(locale)` before `chartLine.draw()` is ever reached, so a malformed `locale` cannot reach `keepHoverRow` in production).
- held: Attack 10 (`renderHoverRow` directly in jsdom): `added === 0`, `added === -5`, and `cardTop === -50` all clamped `lift.style.marginTop` to `'0px'`, double `remove()` was idempotent, and both `host` and `lift` carried `data-stillstats-surface="analytics"` with `aria-label="Stillstats"` on the mark.
- held: Attack 11 (`hubHoverCardIn` directly on `video-analytics-hub-7-days` fixture): returned `null` before hover (ignoring Studio's hidden `<div style="display: none;"><ytcp-hover-card-view-model>` sibling outside `.aplos-hovercard`), returned `null` for a detached holder, and returned `null` when `line.dot-follow-domain-line` was removed.
- held: Attack 12 (10 hovers across processed and unprocessed days on `video-analytics-hub-7-days` with `Node.prototype.textContent` spied and `asked` recorded): triggered zero extra `read-video-days` or `read-videos` calls and zero text reads inside `.aplos-hovercard`.

## Verdict

**Ready with follow-ups — 0 CRITICAL, 0 HIGH, 0 MEDIUM, 4 LOW.** No merge blockers were found. The four proven breaks are all LOW (follow-ups), with preserved repros in `docs/reviews/stillstats-917/repro/adversarial-breaks.test.ts`.
