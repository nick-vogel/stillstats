# Pre-PR review: stillstats#398 data through only when range reaches last processed day (adversarial)

**Branch:** `stillstats-398-data-through-in-range` vs `origin/main` (merge-base `a87c55ae` Merge pull request #400 from nick-vogel/stillstats-394-charts-follow-card-order)
**Reviewed at:** HEAD `d497cbae` (Merge remote-tracking branch 'origin/main' into stillstats-398-data-through-in-range), clean working tree, 7 files total, +384 / −13
**Reviewed against:** `nick-vogel/stillstats#398`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                          | Method                                                                                                                                                                                             | Result                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Typecheck (`@creator-analytics/web`, `@creator-analytics/site`)                                                                                                                                | `pnpm --filter @creator-analytics/web typecheck && pnpm --filter @creator-analytics/site typecheck`                                                                                                | passed                     |
| Existing web suites (`processing`, `controls-bar`, `processed-line-fit`, `processed-note`)                                                                                                     | `pnpm exec vitest run apps/web/src/controls-bar.test.ts apps/web/src/processed-note.test.ts apps/web/src/processed-line-fit.test.ts apps/web/src/processing.test.ts`                               | passed (4 files, 88 tests) |
| Public repository private-terms check                                                                                                                                                          | `pnpm check:private --range a87c55ae..HEAD`                                                                                                                                                        | passed                     |
| Attack 1: Cold-open `VideoDetail` → "Back to videos" and → "Sponsor report" → "Back to video"                                                                                                  | happy-dom vitest (`docs/reviews/stillstats-398/repro/detail-bounds-return.test.ts`) + headless Chrome CDP at 1440px and 375px (`docs/reviews/stillstats-398/repro/detail-bounds-return-chrome.ts`) | **broke** — Finding 1      |
| Attack 2: Cross-channel bounds leak when `channel` changes on `VideoDetail` for the same `video`                                                                                               | happy-dom vitest (`docs/reviews/stillstats-398/repro/detail-channel-bounds-leak.test.ts`)                                                                                                          | **broke** — Finding 2      |
| Attack 3: Unknown video opened in `first1` while `channelBounds` is held and reads are in flight                                                                                               | happy-dom vitest + code read (`apps/web/src/controls-bar.ts:68-70`, `VideoList.tsx:532`, `VideoDetail.tsx:642`)                                                                                    | cleared                    |
| Attack 4: Real-browser layout and box stability with staging flags (`release_summary_rhythm` + `release_card_comparison`) at 1440px, 1280px, 768px, and 375px                                  | headless Chrome CDP against `apps/web/dist` and `stub-api.ts` across 6 range/screen transitions per viewport                                                                                       | held                       |
| Attack 5: `rangeReachesLastProcessedDay` edge inputs (all 11 windows, leap-year `first365`, Feb 29, single-day custom, future `publishDay`, out-of-bounds `to`, Pacific UTC-midnight boundary) | vitest execution                                                                                                                                                                                   | held                       |
| Attack 6: `VideoDetail` with `publishedAt: null` and `awaitingProcessing: true` across `first1` and earlier custom ranges                                                                      | happy-dom vitest                                                                                                                                                                                   | held                       |
| Attack 7: Failure paths (`invalid_range` 400 fallback to `last28`; refused detail read on `first1` after `last28`)                                                                             | happy-dom vitest                                                                                                                                                                                   | held                       |
| Attack 8: Flag-off (`release_summary_rhythm: false`) behaviour on channel custom range, video detail custom range, and video detail `first1`, plus `Audience` and `SponsorReport` isolation    | happy-dom vitest + `git grep`                                                                                                                                                                      | held                       |
| Attack 9: Concurrency — rapid video stepping (`video-1` old → `video-2` new on `first1`) with out-of-order response resolution                                                                 | happy-dom vitest                                                                                                                                                                                   | held                       |
| Attack 10: Custom-range popover draft open on `last28` and toggletip unmount on switch to earlier custom range                                                                                 | happy-dom vitest                                                                                                                                                                                   | held                       |
| Attack 11: Caller contract of `ControlsBar`, `VideoDetail`, `rangeReachesLastProcessedDay`, and `browser-walk.ts` stub date invariants                                                         | `git grep` + typecheck + code read                                                                                                                                                                 | cleared                    |

**Overall:** `rangeReachesLastProcessedDay`, the flag-off guard, staging-flag transitions starting from the channel screen across 1440px–375px, rapid stepping, and refusal fallbacks all hold. Two executed breaks landed: a **MEDIUM** merge blocker where cold-opening a video's detail screen and navigating to "Back to videos" or "Sponsor report" → "Back to video" drops channel bounds and shifts the Date range select by 233.8px at 1440px and 32.0px at 375px when the next screen lands; and a **LOW** pre-existing follow-up where changing `channel` on the same `VideoDetail` path leaks the previous channel's bounds into the new channel's `useChannelBounds`. Fixing Finding 1 with a channel-keyed `held` state resolves both in one mechanism.

## Confirmed Issues

### 1. Cold-opening a video's detail screen drops channel bounds on "Back to videos" and "Sponsor report" → "Back to video", shifting the controls bar on landing — MEDIUM

- **Location:** `apps/web/src/App.tsx:1659-1670`, `apps/web/src/VideoDetail.tsx:690-700`, `apps/web/src/VideoDetail.tsx:765-771`
- **Attribution:** Pre-existing, exposed. On `$BASE` (`a87c55ae`), `VideoDetail` already stored bounds only in component-local `useChannelBounds(channelId)` (`git show a87c55ae:apps/web/src/VideoDetail.tsx`, lines 756–760) and `App` passed neither `channelBounds` nor `onBounds` (`git show a87c55ae:apps/web/src/App.tsx`, lines 1659–1668). Commit `31051171` (`stillstats#398 code review 1: a video opened from the list decides its line from the channel's bounds, and the tests name their outcome`) wired `App`'s `channelBounds` one-way into `VideoDetail` to meet #398's zero-shift placeholder requirement across screens, leaving the symmetric `onBounds={takeListBounds}` path unwired even though `Audience` (`App.tsx:1686`), `ChannelSummaryFigures` (`App.tsx:1752`), and `VideoList` (`App.tsx:1761`) all report bounds back to `App`.
- **Real-world trigger:** A creator reloads a video's detail page (or opens a bookmarked/shared video URL such as `/app/videos/<id>?window=last28`) with `release_summary_rhythm` on, then clicks **"Back to videos"** or clicks **"Sponsor report"** and **"Back to video"**. On both normal 1-click user paths, `VideoDetail` unmounts, discarding its local `landedBounds` while `App`'s `channelBounds` is still `null`, so the next screen's controls bar renders without `"Data through <date>"` and its info button while loading, then inserts them and shifts the Date range select horizontally when the answer lands — violating acceptance criterion 3 at both 1440px and 375px.

**Evidence** — `apps/web/src/App.tsx:1659-1670` and `apps/web/src/VideoDetail.tsx:767-771`:

```tsx
<VideoDetail
  channel={channelOnView || null}
  video={route.video}
  route={route}
  navigate={navigate}
  onGiveRevenueConsent={giveShownChannelRevenueConsent}
  chartToggles={flagOf(clientSettings, 'release_chart_toggles')}
  ownRates={flagOf(clientSettings, 'release_chart_grouping')}
  summaryRhythm={summaryRhythm}
  channelBounds={channelBounds}
/>
```

```tsx
const [landedBounds, takeBounds] = useChannelBounds(channelId)
const bounds = landedBounds ?? (summaryRhythm ? channelBounds : null)
useEffect(() => {
  if (view?.kind === 'detail' && channelId !== null) takeBounds(boundsOf(view.answer))
}, [view, channelId, takeBounds])
```

**Failure mode** — With `release_summary_rhythm: true`, cold-opening `/app/videos/<id>?window=last28` and letting it land sets `landedBounds` inside `VideoDetail` only (`App`'s `channelBounds` stays `null`). Clicking **"Back to videos"** (unmounting `VideoDetail` and mounting the channel screen's `<ControlsBar bounds={channelBounds} />`) or clicking **"Sponsor report"** → **"Back to video"** (unmounting and remounting `VideoDetail` with `channelBounds={null}`) renders `hasLine: false` while API reads are held and `hasLine: true` once landed. In headless Chrome CDP against `apps/web/dist` and `stub-api.ts`:

- `1440px` cold detail → Back to videos: `selectWidth` shifts `812.6px → 578.8px` (Δ233.8px)
- `1440px` cold detail → Sponsor report → Back to video: `selectWidth` shifts `1102.0px → 868.2px` (Δ233.8px)
- `375px` cold detail → Back to videos: `selectWidth` shifts `301.0px → 269.0px` (Δ32.0px)
- `375px` cold detail → Sponsor report → Back to video: `selectWidth` shifts `301.0px → 269.0px` (Δ32.0px)

**Recommended fix** — Pass `onBounds={takeListBounds}` from `App` to `VideoDetail` (mirroring `Audience`, `ChannelSummaryFigures`, and `VideoList`), key `VideoDetail`'s `held` state by `channelId` so a channel change never forwards stale bounds to `onBounds` (also closing Finding 2), and report landed bounds to `onBounds` when `summaryRhythm` is on so flag-off stays untouched:

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -1666,6 +1666,7 @@ export function App({
                           ownRates={flagOf(clientSettings, 'release_chart_grouping')}
                           summaryRhythm={summaryRhythm}
                           channelBounds={channelBounds}
+                          onBounds={takeListBounds}
                         />
                       </Suspense>
                     ) : screenShown && route.retention ? (
```

```diff
--- a/apps/web/src/VideoDetail.tsx
+++ b/apps/web/src/VideoDetail.tsx
@@ -14,6 +14,7 @@ import {
   type CSSProperties,
   type ReactNode,
   type RefObject,
+  useCallback,
   useEffect,
   useRef,
   useState,
@@ -697,6 +698,7 @@ export function VideoDetail({
   ownRates = false,
   summaryRhythm = false,
   channelBounds = null,
+  onBounds,
 }: {
   channel: ListedChannel | null
   video: string
@@ -726,11 +728,12 @@ export function VideoDetail({
    * opened from the list decides its processed line as it will once it lands (stillstats#398).
    */
   channelBounds?: RangeBounds | null
+  onBounds?: ((bounds: RangeBounds) => void) | undefined
 }) {
   const channelId = channel === null ? null : channel.id
   const revenueConsented = channel !== null && channel.revenueConsentedAt !== null
-  const [held, setView] = useState<VideoDetailView | null>(null)
-  const view = viewOfVideo(held, video)
+  const [held, setHeld] = useState<{ channelId: string; view: VideoDetailView } | null>(null)
+  const view = held?.channelId === channelId ? viewOfVideo(held.view, video) : null
   const opened = useRef<string | null>(null)
   // The video a step is opening, whose arrival sends no `video_detail_opened`: the next open clears
   // it, so a later arrival by Back or Forward counts.
@@ -756,9 +759,13 @@ export function VideoDetail({
     if (!wasStepped) track({ name: 'video_detail_opened' })
   }, [video, channelId])
 
+  const setView = useCallback(
+    (next: VideoDetailView | null) =>
+      setHeld(next && channelId !== null ? { channelId, view: next } : null),
+    [channelId],
+  )
   useViewInSavedCurrency(
     channelId === null ? null : () => readVideoDetail(channelId, video, route),
     setView,
     [channelId, video, route.window, route.range?.from, route.range?.to],
   )
@@ -767,8 +774,11 @@ export function VideoDetail({
   const [landedBounds, takeBounds] = useChannelBounds(channelId)
   const bounds = landedBounds ?? (summaryRhythm ? channelBounds : null)
   useEffect(() => {
-    if (view?.kind === 'detail' && channelId !== null) takeBounds(boundsOf(view.answer))
-  }, [view, channelId, takeBounds])
+    if (view?.kind !== 'detail' || channelId === null) return
+    const next = boundsOf(view.answer)
+    takeBounds(next)
+    if (summaryRhythm) onBounds?.(next)
+  }, [view, channelId, takeBounds, summaryRhythm, onBounds])
   const reading = useRangeFallback(view, route, navigate) === null
```

**Remediation brief**

- **Design intent:** `App` owns the session's `channelBounds` (`useChannelBounds(shownChannelId)` at `App.tsx:730`), keyed by channel ID so switching channels clears stale bounds. Every screen that reads `RangeBounds` (`ChannelSummaryFigures`, `VideoList`, `Audience`) feeds `onBounds={takeListBounds}` back to `App`, so navigating between any two screens on the same channel keeps the last processed day immediately available in `ControlsBar` during loading placeholders. Wiring `VideoDetail` symmetrically closes the cold-open detail → channel and detail → Sponsor report → detail gaps, while gating `onBounds` on `summaryRhythm` preserves flag-off behaviour unchanged. If the initial cold-open `/videos/:id` read itself fails (`refused`), `onBounds` is not called and `App` stays without bounds until a subsequent screen read lands (the same backstop as a cold open of the channel screen).
- **Full surface:**
  - `apps/web/src/App.tsx:727-730` (update the `channelBounds` comment so it also names the video detail screen)
  - `apps/web/src/App.tsx:1659-1670` (pass `onBounds={takeListBounds}` to `<VideoDetail />`)
  - `apps/web/src/VideoDetail.tsx:14-20` (import `useCallback`), `:690-733` (add optional `onBounds` prop with JSDoc; key `held` by `channelId`), `:759-772` (wrap `setView` with `channelId` and call `if (summaryRhythm) onBounds?.(next)` beside `takeBounds(next)`)
  - `apps/web/src/processed-note.test.ts` (add regression tests covering cold-open detail → Back to videos and cold-open detail → Sponsor report → Back to video)
  - `apps/site/test/screenshot/browser-walk.ts:10925-11048` (extend the #398 walk with cold-open detail → Back to videos so the real-browser gate pins the reverse transition too)
- **Must preserve:**
  - `viewOfVideo(held.view, video)` must still clear `view` synchronously on a video step so the previous video's head/sections never flash or take title focus (`apps/web/src/video-detail.test.ts`, `apps/web/src/video-step.test.ts`).
  - `useViewInSavedCurrency` still passes `setView(null)` on dependency change (`channelId`, `video`, `route.window`, `route.range?.from`, `route.range?.to`, currency) and handles `{ kind: 'refused', message }` (`apps/web/src/preferences.ts:417-432`).
  - With `release_summary_rhythm` off (`summaryRhythm === false`), `VideoDetail` neither reads `channelBounds` nor calls `onBounds`, keeping every flag-off screen identical to `$BASE` (`apps/web/src/processed-note.test.ts`, `apps/web/src/app.test.ts`).
  - Standalone `<VideoDetail />` callers without `onBounds` continue to work with `onBounds` optional (`apps/web/src/video-detail.test.ts`, `apps/web/src/components.test.ts`).
- **Do not touch:** `rangeReachesLastProcessedDay` (`apps/web/src/controls-bar.ts:72-80`) and its `publishDay === undefined` fallback (Cleared in Reviewed and Dismissed, Attack 3); `Audience.tsx:270` and `SponsorReport.tsx` (Held in Attack 8).
- **Proof:**
  - `pnpm exec vitest run --config docs/reviews/stillstats-398/repro/vitest.config.ts --root . docs/reviews/stillstats-398/repro/detail-bounds-return.test.ts` (2 of 2 tests fail at HEAD `d497cbae`; must pass after fix)
  - `node docs/reviews/stillstats-398/repro/detail-bounds-return-chrome.ts` (after `pnpm --filter @creator-analytics/web build`; 4 of 4 viewport/path checks fail at HEAD `d497cbae` with Δ233.8px at 1440px and Δ32.0px at 375px; must exit 0 after fix)

### 2. Switching channels on `VideoDetail` with the same `video` ID leaks the previous channel's `lastProcessedDay` into the new channel's `useChannelBounds` — LOW

- **Location:** `apps/web/src/VideoDetail.tsx:732-733`, `apps/web/src/VideoDetail.tsx:767-771`
- **Attribution:** Pre-existing, untouched. On `$BASE` (`a87c55ae`), `VideoDetail.tsx:726-760` already derived `view = viewOfVideo(held, video)` without checking `channelId` and ran `if (view?.kind === 'detail' && channelId !== null) takeBounds(boundsOf(view.answer))` in an effect (`git show a87c55ae:apps/web/src/VideoDetail.tsx`, lines 726–760). This branch did not introduce or widen the leak, though fixing Finding 1 by wiring `onBounds` into that effect without keying `held` by `channelId` would widen it into `App`'s `channelBounds`.
- **Real-world trigger:** No plausible normal UI path: switching channels in the sidebar routes via `routeToList` (`apps/web/src/channel-picker.ts:24`), unmounting `VideoDetail`, and YouTube video IDs belong to one channel so Back/Forward between two channels' videos changes `video` (which `viewOfVideo` clears). Reaching it requires manually editing `?channel=<other>` on an open `/videos/<id>` URL. **LOW, capped** (no plausible UI user path; upgrade to MEDIUM if channel switching ever stays on `VideoDetail` without calling `routeToList` — check `apps/web/src/channel-picker.ts:23-24` — or if Finding 1 calls `onBounds` from line 770 without keying `held` by `channelId`).

**Evidence** — `apps/web/src/VideoDetail.tsx:732-733` and `:767-771`:

```tsx
const [held, setView] = useState<VideoDetailView | null>(null)
const view = viewOfVideo(held, video)
```

```tsx
const [landedBounds, takeBounds] = useChannelBounds(channelId)
const bounds = landedBounds ?? (summaryRhythm ? channelBounds : null)
useEffect(() => {
  if (view?.kind === 'detail' && channelId !== null) takeBounds(boundsOf(view.answer))
}, [view, channelId, takeBounds])
```

**Failure mode** — Navigating `/videos/video-1?channel=c-1&window=last28` → `/videos/video-1?channel=c-2&window=last28` with `c-2`'s reads held keeps `view` equal to `c-1`'s detail answer on the commit where `channelId` becomes `'c-2'`. `useViewInSavedCurrency`'s effect queues `setView(null)`, and the bounds effect runs in the same commit with the stale `c-1` `view` and the new `channelId = 'c-2'`, storing `c-1`'s `lastProcessedDay` (`2026-10-04`) under `c-2` in `useChannelBounds`. `c-2`'s controls bar then displays `"Data through October 4, 2026"` while `c-2` loads (and even after `c-2` refuses with `video_not_found`).

**Recommended fix** — Key `held` by `channelId` as in Finding 1's diff (`apps/web/src/VideoDetail.tsx:732-733` and `:759-767`), so `view` becomes `null` synchronously on any `channelId` change before effects run.

**Remediation brief**

- **Design intent:** `VideoDetail` holds the last loaded `VideoDetailView` in component state (`held`) and resets it via `useViewInSavedCurrency` whenever `channelId`, `video`, window, or currency changes. Because `useEffect` runs after render, any effect reading `view` in the commit that changes `channelId` observes the previous channel's `view` unless `held` is keyed by `channelId` (mirroring `VideoList`'s `read.channelId` and `useListPages`'s `read.key` at `VideoDetail.tsx:621`). Keying `held` by `channelId` eliminates both the local `useChannelBounds` leak and any risk of leaking stale bounds into `App`'s `onBounds` when Finding 1 is fixed.
- **Full surface:** `apps/web/src/VideoDetail.tsx:14-20`, `:732-733`, `:759-767` (shared verbatim with Finding 1's diff).
- **Must preserve:** Same invariants as Finding 1 (`apps/web/src/video-detail.test.ts`, `apps/web/src/video-step.test.ts`, `apps/web/src/processed-note.test.ts`).
- **Do not touch:** `useChannelBounds` in `apps/web/src/ControlsBar.tsx:61-67` (already keys `kept` by `channelId` correctly; the bug is solely that `VideoDetail` passes `c-1`'s answer into `c-2`'s `takeBounds`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-398/repro/vitest.config.ts --root . docs/reviews/stillstats-398/repro/detail-channel-bounds-leak.test.ts` (fails at HEAD `d497cbae`; must pass after fix).

## Reviewed and Dismissed

- cleared: Attack 3 (`apps/web/src/controls-bar.ts:68-70`, `apps/web/src/ControlsBar.tsx:203-205`, `apps/web/src/VideoList.tsx:532`, `apps/web/src/VideoDetail.tsx:642`) — an unknown video opened in `first1` while `channelBounds` is held falls back to showing the line until its answer lands by explicit documented design; every normal UI path that opens a video in a window after publish (`VideoList`, `PublishDayTop`, `VideoStepper`) populates `knownVideos` via `rememberSincePublishOf` before the link renders.
- held: Attack 4 — headless Chrome CDP against `apps/web/dist` and `stub-api.ts` with staging flags (`release_summary_rhythm: true`, `release_card_comparison: true`) across 1440px, 1280px, 768px, and 375px showed zero box deltas (`diffs=[]`) and exact line/button visibility on all 6 transitions per viewport (`custom(before)→last28`, `last28→custom(on-last)`, `custom(on-last)→custom(before)`, `custom(before)→custom(on-last)`, `channel→videoDetail(on-last)`, `videoDetail(on-last)→videoDetail(before)`).
- held: Attack 5 — vitest execution of `rangeReachesLastProcessedDay` held across all 11 `VideoWindow` values, exact boundaries for `first1`/`first7`/`first28`/`first90`/`first365`, 2024 leap-year `first365` (Dec 30 true, Dec 31 false), Feb 29 leap day, 1-day custom ranges, future `publishDay` (`awaitingProcessing`), out-of-bounds `to > lastProcessedDay`, and Pacific-time UTC-midnight (`2026-10-13T03:00:00Z` → `2026-10-12`).
- held: Attack 6 — happy-dom vitest verified `publishedAt: null` shows the line on `first1` and hides it on an earlier custom range, and `awaitingProcessing: true` on an earlier custom range hides the line per the issue's range rule.
- held: Attack 7 — happy-dom vitest verified a 400 `{ error: 'invalid_range' }` refusal on a custom range before `creationDay` falls back to `last28` and restores the line, and a refused detail read on `first1` after `last28` still hides the line using the known `publishDay`.
- held: Attack 8 — happy-dom vitest verified `release_summary_rhythm: false` keeps the delay note in the screen body and renders no processed line in `.controls-bar` on channel custom ranges, video detail custom ranges, and video detail `first1`; `git grep` confirmed `Audience.tsx:270` (`processedLine` omitted) and `SponsorReport.tsx` / `sponsor-report.ts` are untouched.
- held: Attack 9 — happy-dom vitest verified rapid navigation on `first1` from `video-1` (published `2026-10-01`, no line) to `video-2` (published `2026-10-04`, shows line) with `video-1`'s stale response resolving first while `video-2` is still loading kept the line accurate throughout.
- held: Attack 10 — happy-dom vitest verified opening the Custom range popover draft while on `last28` keeps the processed line until Apply, and navigating to an earlier custom range cleanly unmounts both `.processed-line` and its open toggletip dialog.
- cleared: Attack 11 (`apps/web/src/ControlsBar.tsx:185-208`, `apps/web/src/VideoDetail.tsx:690-729`, `apps/site/test/screenshot/browser-walk.ts:10982`) — `git grep` + typecheck confirmed every caller of `ControlsBar` (`App.tsx:1699`, `Audience.tsx:270`, `VideoDetail.tsx:827`, tests) and `VideoDetail` (`App.tsx:1659`, tests) matches the optional `publishDay` and `channelBounds` props, and `browser-walk.ts`'s custom range `${newestVideo.publishDay}..${addDays(lastProcessedDay, -1)}` is valid against `sample-channel.ts` (verified live in Chrome CDP).

## Verdict

**Not ready to merge** — 1 **MEDIUM** merge blocker (Finding 1: cold-open `VideoDetail` return paths drop channel bounds and shift the controls bar on landing) and 1 **LOW** follow-up (Finding 2: cross-channel `VideoDetail` bounds leak, resolved automatically by Finding 1's `channelId`-keyed `held` state). Fix Finding 1 via `/pr-review-remediate docs/reviews/stillstats-398/pre-pr-review-1.md` before merging.

## Remediation — 2026-12-11

| Finding    | Commit                                                                                                                                                                             | Proof                                                                                                                                                                                                                                                                                                                                  | Comments added                                                                             | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------- |
| 1 (MEDIUM) | `7cbc83ed` stillstats#398 pre-PR review 1 finding 1: a video's detail screen opened by its address gives App no processed day, so the next screen's bar grows the line as it lands | red→green: `pnpm exec vitest run apps/web/src/processed-note.test.ts` (3 new tests) and `pnpm exec vitest run --config docs/reviews/stillstats-398/repro/vitest.config.ts --root . docs/reviews/stillstats-398/repro/` (3 of 3); web suite passes; browser walk's stillstats#398 step extended with the cold open and "Back to videos" | 4 (walk header and step comments kept true, App's bounds comment, the `onBounds` prop doc) | proved by execution |
| 2 (LOW)    | `7cbc83ed` (same mechanism as finding 1: the held answer keyed by channel)                                                                                                         | red→green: the channel change test in `apps/web/src/processed-note.test.ts` and `repro/detail-channel-bounds-leak.test.ts`                                                                                                                                                                                                             | 0                                                                                          | proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- The detail screen's bounds reach App the way every other screen's do: `onBounds={takeListBounds}` from App, mirroring the summary, the video list and the Audience screen, called with `release_summary_rhythm` on only so flag off is unchanged.
- The detail screen's held answer is keyed by channel, mirroring the video list's `read.channelId`, so no effect in the render that changes the channel reads the first channel's answer.
