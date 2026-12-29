# Pre-PR review: stillstats#576 On a phone, Retention shows the curve and picks before the candidates (adversarial)

**Branch:** `stillstats-576-phone-retention-picks-first` vs `origin/main` (merge-base `d191c050`, "Merge pull request #580 from nick-vogel/stillstats-569-release-phone-flags")
**Reviewed at:** HEAD `ab7d1343d547b9976105920fa9972194af2c2c1f` (stillstats#576 code review 2 (Gemini): converged, one LOW deferred) + 0 files with uncommitted changes, 0 untracked files at start, 12 files total, +1506 / -8 (285 of the added lines are `docs/reviews/stillstats-576/code-review-1.md` and `code-review-2.md`)
**Reviewed against:** stillstats#576 and parent epic stillstats#568 (read via `gh`), `docs/adr/0020-youtube-player-loads-with-the-video-screen.md`, `docs/research/filters-and-controls.md` ("C. Chart first" and "What the three directions share"), `AGENTS.md`, and `.claude/rules/` (`public-repository.md`, `testing.md`). Prior review docs were skipped per the adversarial pass protocol.
**Date:** 2026-12-19
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                                               | Method                                                                                                                                                                                                                                                                                                                                                       | Result                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                                                                                                                                                         | Live worktree at HEAD `ab7d1343` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                                                                                                                              | Pass (0 errors; pre-existing info/warn diagnostics in unrelated files only)                                                                                                                                                                                                                              |
| `pnpm typecheck`                                                                                                                                                                    | Live worktree at HEAD `ab7d1343`                                                                                                                                                                                                                                                                                                                             | Pass across all workspace packages                                                                                                                                                                                                                                                                       |
| `pnpm check:private` and `--range origin/main..HEAD`                                                                                                                                | Live worktree at HEAD `ab7d1343`                                                                                                                                                                                                                                                                                                                             | Pass, no hits                                                                                                                                                                                                                                                                                            |
| Touched web test suites                                                                                                                                                             | `pnpm --filter @creator-analytics/web exec vitest run src/phone-retention.test.ts src/retention-comparison.test.ts src/video-player.test.ts src/cursor-plot.test.ts src/retention.test.ts src/components.test.ts`                                                                                                                                            | Pass: 6 files, 306 tests (including all 22 tests in `phone-retention.test.ts`)                                                                                                                                                                                                                           |
| Attack 1: Relative retention plot tap shift on phone widths (320px, 375px, 639px)                                                                                                   | Built `@creator-analytics/web` with the stub fake player and drove real headless Chrome via CDP (`repro-relative-plot-tap-shift.ts`), tapping 25px below the top of the Relative retention plot                                                                                                                                                              | **Broke** (MEDIUM): `.retention-point` grew from 44px to 100px at 320px/375px (+56px) and 76px at 639px (+32px) on `pointerdown`, shifting the plot out from under the finger before `touchEnd` dispatched `click`; tap landed on `<h3>`, player never sought (`frameTime=null`), focus stayed on `BODY` |
| Attack 2: `RetentionPoint` live region interaction with `useSliderGroup`                                                                                                            | Vitest happy-dom repro (`repro-phone-retention-breaks.test.ts`, Break 2): `End` on watching plot -> click `"Go to"` -> `End` on watching plot -> `Enter` on watching plot                                                                                                                                                                                    | **Broke** (LOW): `"Go to"` left watching plot's live region populated (`"Watching 40%"`), silencing the subsequent `End` re-press, and same-index `Enter` left `RetentionPoint`'s live region populated alongside the plot's                                                                             |
| Attack 3: `RetentionPoint` `seekInputOf` on WebKit-style touch `MouseEvent` click                                                                                                   | Vitest happy-dom repro (`repro-phone-retention-breaks.test.ts`, Break 3): `pointerdown` (`touch`) -> `mousedown` -> `MouseEvent('click', { detail: 1 })` without `pointerType`                                                                                                                                                                               | **Broke** (LOW): emitted `input: 'pointer'` instead of `input: 'touch'` (unlike `CursorPlot.tsx:191-214`)                                                                                                                                                                                                |
| Attack 4: `RetentionPoint` `plot` telemetry after selecting on Relative retention                                                                                                   | Vitest happy-dom repro (`repro-phone-retention-breaks.test.ts`, Break 4): `End` on Relative retention plot -> keyboard click on `"Go to"`                                                                                                                                                                                                                    | **Broke** (LOW): emitted `plot: 'absolute'` instead of `plot: 'relative'`                                                                                                                                                                                                                                |
| Attack 5: `RetentionComparison` in-flight pick order after remove + immediate re-pick                                                                                               | Vitest happy-dom repro (`repro-phone-retention-breaks.test.ts`, Break 5): hold `GET /api/channels/:id/retention-curves`, click `Remove Video 1`, re-check `Video 1` before read lands                                                                                                                                                                        | **Broke** (LOW): URL updated to `curves=video-2,video-1` while the phone picks list stayed `["Remove Video 1", "Remove Video 2"]` until the read landed                                                                                                                                                  |
| Attack 6: `AudienceRetention` ADR 0020 and edge inputs                                                                                                                              | Vitest happy-dom probe: `durationSeconds: null` and `0`, 1-point curve at `0s` (`Go to 0:00`), >1-hour duration (`Go to 1:01:01` / `Go to 7:20`), empty curve, runtime `player.fail(150)` mid-selection, `madeForKids: true`                                                                                                                                 | **Held**                                                                                                                                                                                                                                                                                                 |
| Attack 7: `RetentionComparison` concurrency (rapid double-remove; remove while add in flight)                                                                                       | Vitest happy-dom probe with held `retention-curves` reads                                                                                                                                                                                                                                                                                                    | **Held**                                                                                                                                                                                                                                                                                                 |
| Attack 8: `RetentionComparison` failure paths (500 after remove, deleted video ID in URL, free channel refusal)                                                                     | Vitest happy-dom probe with failed/refused `retention-curves` reads                                                                                                                                                                                                                                                                                          | **Held**                                                                                                                                                                                                                                                                                                 |
| Attack 9: `RetentionComparison` edge inputs (0 picks, 5 picks + 6th disabled + re-enable, undrawn picks, malformed/duplicate/6+ URL, Unicode/punctuation titles, `Clear all picks`) | Vitest happy-dom probe at 375px                                                                                                                                                                                                                                                                                                                              | **Held**                                                                                                                                                                                                                                                                                                 |
| Attack 10: Exact 40rem boundary, flag-off parity, SSR snapshot, resize, 320px Chrome stress layout, and focus path                                                                  | Vitest happy-dom probe (`639px`/`640px`/`720px`, flag off at `320`/`375`/`639`, `renderToStaticMarkup`, resize across `40rem`, `Tab` chain) + real Chrome CDP probe (5 picks + Remove tap at `320x568`, `VideoDetail` at `320x568` checking tooltip non-overlap and sideways scroll, `639px` vs `640px` boundary, Chrome `PointerEvent` touch `pointerType`) | **Held**                                                                                                                                                                                                                                                                                                 |
| Channel switch while on `/app/retention` with active picks                                                                                                                          | Code trace of `apps/web/src/Sidebar.tsx:328` and `apps/web/src/channel-picker.ts:22-25`                                                                                                                                                                                                                                                                      | **Cleared** (`routeToChannel` routes to list and drops `curves`)                                                                                                                                                                                                                                         |

**Overall:** Every acceptance check on `RetentionComparison`'s layout, optimistic removal, count announcement, format/sort/page preservation, flag-off parity, and 40rem boundary holds in both happy-dom and real headless Chrome. However, real Chrome execution proved one MEDIUM break on `VideoDetail`'s phone point row: `.retention-point` reserves only 44px (`2.75rem`) while its rendered height is 100px at 320px-480px (76px at 639px), so tapping the upper third of the Relative retention plot below it shifts the plot out from under the finger between `pointerdown` and `click`, silently dropping the seek and slider focus. Four additional LOW breaks were proved by execution (two newly surfaced here and two matching already-deferred LOWs on `RetentionPoint`'s live region and plot telemetry). Fix the MEDIUM layout-shift break before merge; the four LOW breaks can ship as follow-ups.

## Confirmed Issues

### 1. Tapping the upper third of the Relative retention plot on a phone shifts the plot down 32-56px between `pointerdown` and `click`, dropping the seek and focus — MEDIUM

- **Location:** `apps/web/src/app.css:2078-2089` (`.retention-point` and `.retention-point-value`), interacting with `apps/web/src/AudienceRetention.tsx:211-226` and `apps/web/src/CursorPlot.tsx:212-221, 244-251`
- **Attribution:** introduced. `git show d191c050:apps/web/src/app.css | grep -n "retention-point"` returns no match; `git log --oneline --reverse -S".retention-point {" d191c050..HEAD` names `677400e2` ("stillstats#576 On a phone, Retention shows the curve and the picks before the candidates").
- **Real-world trigger:** Any creator on a phone (320px to 639px wide) with `release_phone_retention` on who opens a video's detail screen and taps anywhere in the upper 56px of the 160px Relative retention plot (the top 35%, right over the above-median portion of the curve) when no point is currently selected. At 639px, the upper 32px is affected. Even with a 0ms tap between `touchStart` and `touchEnd`, the seek and focus are dropped.

**Evidence**

```css
/* apps/web/src/app.css:2078-2089 */
.retention-point {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  min-height: 2.75rem;
}

.retention-point-value {
  margin: 0;
  font-size: 0.9375rem;
}
```

**Failure mode** - executed in real headless Chrome against the built web app (`docs/reviews/stillstats-576/repro/repro-relative-plot-tap-shift.ts`):

1. With no point selected, `.retention-point` sits between the watching plot and the Relative retention plot at `44px` tall (`min-height: 2.75rem`).
2. When a finger touches the Relative retention plot at `25px` below its top edge, `CursorPlot`'s `onPointerDown` immediately calls `tap(at)`, rendering `.retention-point`'s value text (48px across 2 lines at 320px-480px; 24px across 1 line at 639px) plus `8px` row gap plus the `44px` `"Go to"` button = `100px` (`76px` at 639px).
3. The Relative retention plot shifts downward by `56px` at 320px/375px/480px (`32px` at 639px) before `touchEnd` fires Chrome's synthetic `mousedown` and `click` at the original tap coordinates.
4. Those coordinates now hit `<h3>Relative retention</h3>` above the plot, so `keepTouchFromLibrary`'s `stopTapClick` and `CursorPlot`'s `onMouseDown` never run: the video player never seeks (`frameTime=null`) and `document.activeElement` stays `BODY`. Repro output on HEAD:
   - `width=320: rowH 44 -> 100 (shift 56px), frameTime=null, active=BODY`
   - `width=375: rowH 44 -> 100 (shift 56px), frameTime=null, active=BODY`
   - `width=639: rowH 44 -> 76 (shift 32px), frameTime=null, active=BODY`

**Recommended fix** - reserve the actual wrapped height of the two-line point value, the `0.5rem` flex row gap, and the `2.75rem` `"Go to"` button on `.retention-point` (with `font-size: 0.9375rem` on `.retention-point` so `1lh` matches `.retention-point-value`'s `24px` line height, and `align-content: start` so shorter single-line states pack to the top without extra inter-line space), and add a browser-walk assertion tapping the upper part of the Relative retention plot.

`apps/web/src/app.css`:

```diff
 .retention-point {
   display: flex;
   flex-wrap: wrap;
   align-items: center;
+  align-content: start;
   gap: 0.5rem 1rem;
-  min-height: 2.75rem;
+  font-size: 0.9375rem;
+  min-height: calc(2lh + 0.5rem + 2.75rem);
 }

 .retention-point-value {
   margin: 0;
-  font-size: 0.9375rem;
 }
```

**Remediation brief**

- **Design intent:** Below `40rem` with `release_phone_retention` on, `.retention-point` sits between the watching plot and the Relative retention plot and must hold its full populated height while empty so selecting a point on either plot never shifts the Relative retention plot below it. In `CursorPlot.tsx`, touch selection runs `tap(at)` on `pointerdown` and seeks the player on the following `click`; any vertical shift above the tapped plot between those two events moves the target out from under the synthetic `click`.
- **Full surface:**
  - `apps/web/src/app.css:2078-2089` (`.retention-point` and `.retention-point-value`, plus updating the comment at lines 2074-2077 to describe the reserved height accurately)
  - `apps/site/test/screenshot/browser-walk.ts:9379-9456` (extend the phone video retention step to also tap the upper part of the Relative retention plot when no point is selected and assert zero vertical shift and a completed player seek)
- **Must preserve:** `.retention-point` stays between the watching plot and the relative retention plot (`rowTop >= watchingBottom && rowBottom <= relativeTop`), `"Go to"` stays at least `44px` (`2.75rem`) tall, `.retention-point-value` keeps `0.9375rem` text size, and no horizontal overflow occurs at 320px or 375px (`apps/site/test/screenshot/browser-walk.ts:9379-9456`, `apps/web/src/phone-retention.test.ts`). At 320px even a 1-hour timestamp (`1:12:34 Watching 100.5% Relative retention 0.50 (0.5 is the median)`) fits in 2 lines (`48px`), giving `100px` total and `0px` shift at 320px, 375px, and 639px (verified via live CSSOM injection in Chrome). Note on failure of the fix itself: if an unusual font or future locale ever wraps `.retention-point-value` to 3 lines (`124px > 100px`), `min-height` (rather than fixed `height`) ensures text is never clipped, and tapping `"Go to"` or lower on the plot still seeks.
- **Do not touch:** `apps/web/src/CursorPlot.tsx`'s `onPointerDown` / `stopTapClick` touch model (tested by `apps/web/src/cursor-plot.test.ts` and `apps/web/src/video-player.test.ts`, needed so scrolling pans cancel without seeking).
- **Proof:** Run `node docs/reviews/stillstats-576/repro/repro-relative-plot-tap-shift.ts` from the repo root. It fails on HEAD across 320px, 375px, and 639px with `shift=56px`/`32px`, `frameTime=null`, `active=BODY`, and must print `PASS` with `shift 0px`, non-null `frameTime`, and `active=slider` after the fix.

### 2. `RetentionPoint` duplicates live-region state outside `useSliderGroup`, leaving the plot's region populated after `"Go to"` and leaving its own region stale after same-index plot actions — LOW

- **Location:** `apps/web/src/AudienceRetention.tsx:282-287, 329-341`
- **Attribution:** introduced. `git show d191c050:apps/web/src/AudienceRetention.tsx` has no `RetentionPoint`; `git log --oneline --reverse -S"const [spoken, setSpoken]" d191c050..HEAD` names `677400e2` (refined in `dff78388`).
- **Real-world trigger:** A keyboard or screen-reader user below `40rem` with `release_phone_retention` on steps to a point on a retention plot (`End`), tabs to `"Go to"` and presses it, then returns to the plot and presses `End` again (stays silent because the plot's live region was never cleared) or presses `Enter` / taps the same point (leaving both live regions populated simultaneously with `"Video player at 1:22."`, or leaving `"Video player at 1:22."` stale after `group.quiet()`).

**Evidence**

```tsx
// apps/web/src/AudienceRetention.tsx:282-287, 329-341
const [spoken, setSpoken] = useState({ step: 0, text: '' })
const [spokenAt, setSpokenAt] = useState(group.index)
if (spokenAt !== group.index) {
  setSpokenAt(group.index)
  setSpoken((last) => ({ step: last.step, text: '' }))
}
// ...
onClick={(event) => {
  const text = onMove(seconds, 'absolute', seekInputOf(event))
  setSpoken((last) => ({ step: last.step + 1, text }))
}}
```

**Failure mode** - executed in `docs/reviews/stillstats-576/repro/repro-phone-retention-breaks.test.ts` (Break 2): after `End` on `watchingPlot` and clicking `"Go to"`, `watchingPlot`'s live region still reads `"Watching 40%"` instead of `""`, a subsequent `End` re-press on `watchingPlot` produces no new `<span>` node (`ChartSlider.tsx:130` sees `stays && spoken !== ''`), and a subsequent `Enter` on `watchingPlot` leaves `RetentionPoint`'s live region holding `"Video player at 1:22."` alongside `watchingPlot`'s live region.

**Recommended fix** - speak through `group.group.say(text, rowId)` with a `useId()` identity for `RetentionPoint`, matching `useChartSlider` (`apps/web/src/ChartSlider.tsx:92-104, 158-162`).

`apps/web/src/AudienceRetention.tsx`:

```diff
 import {
   type FocusEvent,
   type MouseEvent,
   type ReactNode,
+  useId,
   useMemo,
-  useState,
   useSyncExternalStore,
 } from 'react'
```

```diff
-  const [spoken, setSpoken] = useState({ step: 0, text: '' })
-  const [spokenAt, setSpokenAt] = useState(group.index)
-  if (spokenAt !== group.index) {
-    setSpokenAt(group.index)
-    setSpoken((last) => ({ step: last.step, text: '' }))
-  }
+  const rowId = useId()
+  const spoken = group.group.announcer === rowId ? group.group.announcement.text : ''
```

```diff
               onClick={(event) => {
                 const text = onMove(seconds, 'absolute', seekInputOf(event))
-                setSpoken((last) => ({ step: last.step + 1, text }))
+                group.group.say(text, rowId)
               }}
```

```diff
       <p className="visually-hidden" aria-live="polite">
-        <span key={spoken.step}>{spoken.text}</span>
+        <span key={group.group.announcement.step}>{spoken}</span>
       </p>
```

**Remediation brief**

- **Design intent:** `useSliderGroup` (`apps/web/src/ChartSlider.tsx:18-47`) owns the single active announcement across every member of a plot group so that at most one member's polite live region is non-empty at a time, `group.quiet()` clears every member on tap/pointer/hide, and pressing an endpoint key on a plot whose region was cleared by another member re-announces its values (`ChartSlider.tsx:129-132`).
- **Full surface:** `apps/web/src/AudienceRetention.tsx:1-9, 266-344` (`RetentionPoint` imports, state, `onClick`, and live region). No changes needed in `ChartSlider.tsx` or `CursorPlot.tsx`, which already expose `group.group.say`, `group.group.announcer`, and `group.group.announcement`.
- **Must preserve:** `"Go to"` still announces `"Video player at <time>."` in `.retention-point`'s always-mounted polite live region, a second `"Go to"` at the same point still writes a new `<span>` node (`announcementOf` increments `step`), moving the cursor to another point clears `.retention-point`'s region (as the plot calls `group.announce` with its own `plotId`), and returning to a previously sought point stays silent until `"Go to"` is pressed again (`apps/web/src/phone-retention.test.ts:537-561`). Note on failure of the fix itself: `useVideoPlayerMoves` always returns a non-empty string (`playerMoveText.movedTo(seconds)`); if a custom `onMove` returned `''`, `group.group.say('', rowId)` still clears the plot's region and leaves `.retention-point` empty.
- **Do not touch:** `apps/web/src/ChartSlider.tsx` and `apps/web/src/CursorPlot.tsx`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-576/repro/vitest.config.ts --root . -t "Break 2"` fails on HEAD (`expected 'Watching 40%' to be ''`) and must pass after the fix, along with `pnpm --filter @creator-analytics/web exec vitest run src/phone-retention.test.ts`.

### 3. `RetentionPoint`'s `seekInputOf` reports `input: 'pointer'` instead of `'touch'` on browsers whose touch `click` carries no `pointerType` — LOW

- **Location:** `apps/web/src/AudienceRetention.tsx:250-255, 324-335`
- **Attribution:** introduced. `git show d191c050:apps/web/src/AudienceRetention.tsx` has no `seekInputOf`; `git log --oneline --reverse -S"function seekInputOf" d191c050..HEAD` names `677400e2`.
- **Real-world trigger:** A creator tapping `"Go to"` on a phone browser (such as WebKit/Safari versions where `click` is a `MouseEvent` with `detail: 1` and `pointerType === undefined`, the exact case `CursorPlot.tsx:191-214` explicitly handles via `pointerdown` tracking) sends `video_player_seeked` with `input: 'pointer'` instead of `input: 'touch'`. (Chrome sends a `PointerEvent` with `pointerType: 'touch'`, verified in Chrome CDP.)

**Evidence**

```tsx
// apps/web/src/AudienceRetention.tsx:250-255
function seekInputOf(event: MouseEvent<HTMLButtonElement>): PlayerSeekInput {
  const { pointerType } = event.nativeEvent as Partial<PointerEvent>
  if (pointerType === 'touch') return 'touch'
  if (pointerType === 'mouse' || pointerType === 'pen') return 'pointer'
  return event.detail === 0 ? 'keyboard' : 'pointer'
}
```

**Failure mode** - executed in `docs/reviews/stillstats-576/repro/repro-phone-retention-breaks.test.ts` (Break 3): dispatching `PointerEvent('pointerdown', { pointerType: 'touch' })`, `MouseEvent('mousedown')`, and `MouseEvent('click', { detail: 1 })` on `"Go to"` calls `track` with `{ name: 'video_player_seeked', plot: 'absolute', input: 'pointer' }` instead of `input: 'touch'`.

**Recommended fix** - record `event.pointerType === 'touch'` on `onPointerDown` in a ref on `RetentionPoint` (reset on `onPointerCancel` and after reading in `onClick`), and check `event.detail === 0` before falling back to that ref so a cancelled touch followed by a keyboard activation still reports `'keyboard'`.

`apps/web/src/AudienceRetention.tsx`:

```diff
-function seekInputOf(event: MouseEvent<HTMLButtonElement>): PlayerSeekInput {
+function seekInputOf(
+  event: MouseEvent<HTMLButtonElement>,
+  pressedByFinger: boolean,
+): PlayerSeekInput {
   const { pointerType } = event.nativeEvent as Partial<PointerEvent>
   if (pointerType === 'touch') return 'touch'
   if (pointerType === 'mouse' || pointerType === 'pen') return 'pointer'
-  return event.detail === 0 ? 'keyboard' : 'pointer'
+  if (event.detail === 0) return 'keyboard'
+  return pressedByFinger ? 'touch' : 'pointer'
 }
```

In `RetentionPoint` (adding `useRef` to the React import):

```diff
+  const pressedByFinger = useRef(false)
```

```diff
             <Button
               variant="quiet"
               type="button"
               className="retention-point-go"
+              onPointerDown={(event) => {
+                pressedByFinger.current = event.pointerType === 'touch'
+              }}
+              onPointerCancel={() => {
+                pressedByFinger.current = false
+              }}
               onMouseDown={onPress}
               onClick={(event) => {
-                const text = onMove(seconds, 'absolute', seekInputOf(event))
+                const byFinger = pressedByFinger.current
+                pressedByFinger.current = false
+                const text = onMove(seconds, 'absolute', seekInputOf(event, byFinger))
                 setSpoken((last) => ({ step: last.step + 1, text }))
               }}
             >
```

**Remediation brief**

- **Design intent:** `video_player_seeked` distinguishes `'touch'`, `'pointer'`, and `'keyboard'` inputs consistently between plot taps (`CursorPlot.tsx:200-220`) and `"Go to"` button taps, including browsers whose `click` event does not carry `pointerType`.
- **Full surface:** `apps/web/src/AudienceRetention.tsx:1-9, 250-255, 266-336`.
- **Must preserve:** `PointerEvent` clicks with `pointerType: 'touch'`, `'mouse'`, or `'pen'`, keyboard clicks with `detail: 0`, and `onMouseDown={onPress}` focus preservation on WebKit (`apps/web/src/phone-retention.test.ts:407-446, 513-528`). Note on failure of the fix itself: if a touch `pointerdown` is aborted without firing `pointercancel` or `click`, checking `pointerType` and `event.detail === 0` ahead of `pressedByFinger` guarantees a subsequent mouse `PointerEvent` or keyboard activation is never misattributed as `'touch'`; only an older browser's synthetic mouse `click` with no `pointerType` and `detail > 0` could read a stale ref if a mouse click immediately followed an uncancelled touch press.
- **Do not touch:** `apps/web/src/CursorPlot.tsx`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-576/repro/vitest.config.ts --root . -t "Break 3"` fails on HEAD (`input: 'pointer'`) and must pass after the fix.

### 4. `"Go to"` hardcodes `plot: 'absolute'` when the point was picked on the Relative retention plot — LOW

- **Location:** `apps/web/src/AudienceRetention.tsx:330`
- **Attribution:** introduced. `git show d191c050:apps/web/src/AudienceRetention.tsx` has no `RetentionPoint`; `677400e2` added `onMove(seconds, 'absolute', seekInputOf(event))`.
- **Real-world trigger:** A creator below `40rem` with `release_phone_retention` on inspects a point on the Relative retention chart and presses `"Go to"`: analytics receives `{ name: 'video_player_seeked', plot: 'absolute', ... }` instead of `plot: 'relative'`, diverging from picking directly on the Relative retention plot (`AudienceRetention.tsx:237`).

**Evidence**

```tsx
// apps/web/src/AudienceRetention.tsx:329-331
onClick={(event) => {
  const text = onMove(seconds, 'absolute', seekInputOf(event))
  setSpoken((last) => ({ step: last.step + 1, text }))
}}
```

**Failure mode** - executed in `docs/reviews/stillstats-576/repro/repro-phone-retention-breaks.test.ts` (Break 4): pressing `End` on the Relative retention plot and activating `"Go to"` calls `track` with `plot: 'absolute'` instead of `plot: 'relative'`.

**Recommended fix** - track which plot in `RetentionCharts` was last focused, pressed, or entered (`useState<PlayerSeekPlot>('absolute')`) via handlers on each chart's `.chart` wrapper and pass it as `plot` to `RetentionPoint`.

`apps/web/src/AudienceRetention.tsx`:

```diff
   const scale = retentionScaleLabelsOf()
   const overlay = playhead && <Playhead playhead={playhead} durationSeconds={durationSeconds} />
+  const [activePlot, setActivePlot] = useState<PlayerSeekPlot>('absolute')
```

On the watching `.chart` wrapper (`:193`), add `onFocusCapture={() => setActivePlot('absolute')} onPointerDownCapture={() => setActivePlot('absolute')} onPointerEnter={() => setActivePlot('absolute')}`; on the relative `.chart` wrapper (`:229`), add the matching `'relative'` handlers; pass `plot={activePlot}` to `<RetentionPoint ... />`, and call `onMove(seconds, plot, ...)` in `RetentionPoint`'s `onClick`.

**Remediation brief**

- **Design intent:** `video_player_seeked.plot` records whether the creator sought from the watching (`'absolute'`) or relative retention (`'relative'`) chart (`apps/web/src/video-player.ts:48-49`, `apps/web/src/AudienceRetention.tsx:182-189, 207, 237`). `"Go to"` repeats the seek for the currently selected point and should attribute it to whichever plot the creator inspected.
- **Full surface:** `apps/web/src/AudienceRetention.tsx:193-242, 266-336`.
- **Must preserve:** Direct picks on `watchingPlot` send `'absolute'`, direct picks on `relativePlot` send `'relative'`, and `"Go to"` defaults to `'absolute'` when the watching plot was inspected (`apps/web/src/phone-retention.test.ts:398-425`, `apps/web/src/video-player.test.ts`). Note on failure of the fix itself: if a test or caller moves the shared cursor programmatically without touching either wrapper, `activePlot` defaults cleanly to `'absolute'`.
- **Do not touch:** `apps/web/src/CursorPlot.tsx`'s public props or `apps/web/src/video-player.ts`'s `PlayerSeekPlot` type.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-576/repro/vitest.config.ts --root . -t "Break 4"` fails on HEAD (`plot: 'absolute'`) and must pass after the fix.

### 5. Removing and immediately re-picking a video before the curves read lands displays phone picks out of `route.curves` order — LOW

- **Location:** `apps/web/src/RetentionComparison.tsx:325-327`
- **Attribution:** introduced. `git show d191c050:apps/web/src/RetentionComparison.tsx` has no `pickEntries`; `git log --oneline --reverse -S"const pickEntries =" d191c050..HEAD` names `677400e2`.
- **Real-world trigger:** On a slow connection below `40rem` with `release_phone_retention` on, a creator with `[Video 1, Video 2]` picked taps `Remove Video 1` and immediately re-checks `Video 1` in the candidate list before `GET /api/channels/:id/retention-curves` responds. The address becomes `curves=video-2,video-1`, but `pickEntries` iterates `view.legend` (`[Video 1, Video 2]`) instead of `picks` (`[Video 2, Video 1]`), so the picks list displays `[Remove Video 1, Remove Video 2]` and then flips to `[Remove Video 2, Remove Video 1]` when the read lands.

**Evidence**

```tsx
// apps/web/src/RetentionComparison.tsx:325-327
// The legend's entries the address still picks, in pick order.
const pickEntries =
  view?.kind === 'compared' ? view.legend.filter(({ videoId }) => picks.includes(videoId)) : []
```

**Failure mode** - executed in `docs/reviews/stillstats-576/repro/repro-phone-retention-breaks.test.ts` (Break 5): with `GET /api/channels/:id/retention-curves` held, removing `Video 1` then re-checking `Video 1` updates the address to `retention?window=lifetime&curves=video-2,video-1`, while `.comparison-picks` renders `["Remove Video 1", "Remove Video 2"]` until the read settles.

**Recommended fix** - derive `pickEntries` by mapping `picks` (pick order) into `view.legend`.

`apps/web/src/RetentionComparison.tsx`:

```diff
   const pickEntries =
-    view?.kind === 'compared' ? view.legend.filter(({ videoId }) => picks.includes(videoId)) : []
+    view?.kind === 'compared'
+      ? picks.flatMap((videoId) => {
+          const entry = view.legend.find((each) => each.videoId === videoId)
+          return entry ? [entry] : []
+        })
+      : []
```

**Remediation brief**

- **Design intent:** `route.curves` (`picks`) is the source of truth for pick membership and pick order, capped at `maxComparedCurves` (5). While a curves read is in flight, `pickEntries` projects already-known legend metadata onto `picks` in pick order while keeping each entry's `position` swatch colour matched to the currently drawn `view.lines` until the new read lands.
- **Full surface:** `apps/web/src/RetentionComparison.tsx:325-327`.
- **Must preserve:** Optimistic removal before `readCurves` lands, focus transfer to the next or previous pick or the picker heading, and swatch alignment (`apps/web/src/phone-retention.test.ts:188-222`). Note on failure of the fix itself: a brand-new pick not yet present in `view.legend` still waits for `readCurves` to land before its row appears (while `count` already reflects `picks.length`), matching existing behaviour.
- **Do not touch:** `apps/web/src/RetentionComparison.tsx:395-397` (desktop `Legend` uses `view.legend` directly, unchanged).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-576/repro/vitest.config.ts --root . -t "Break 5"` fails on HEAD (`["Remove Video 1", "Remove Video 2"]`) and must pass after the fix.

## Reviewed and Dismissed

- held: Attack 6 (`AudienceRetention` ADR 0020 and edge inputs) - Vitest happy-dom probe verified `durationSeconds: null` and `0` show percentage values without `"Go to"` and create no player, a 1-point curve at index 0 renders `"Go to 0:00"` and seeks to `0`, >1-hour videos format `"Go to 1:01:01"` / `"Go to 7:20"`, empty curves mount no `RetentionPoint` or player, runtime `player.fail(150)` mid-selection hides `"Go to"` while keeping the value, and `madeForKids: true` seeks while emitting zero events.
- held: Attack 7 (`RetentionComparison` rapid double-remove and remove-while-add-in-flight) - Vitest happy-dom probe with held `retention-curves` reads verified rapid double-remove on `[v1, v2, v3]` keeps the address (`video-3`), optimistic list, count (`1 of 5 picked`), focus (`Remove Video 3`), and emits zero `retention_curves_compared` events; removing `v1` while adding `v2` is in flight moves focus to `Videos to compare`, updates the count to `1 of 5 picked`, and settles cleanly to `[Remove Video 2]` when the read lands.
- held: Attack 8 (`RetentionComparison` failure paths) - Vitest happy-dom probe verified a 500 error after removing a pick keeps the updated URL and renders the refusal alert cleanly, a deleted/unheld video ID in the URL is dropped via `held` with `"1 of 5 picked"`, and a free channel's `sort_without_history` refusal renders no picks, count, or Remove buttons.
- held: Attack 9 (`RetentionComparison` edge inputs) - Vitest happy-dom probe at 375px verified 0 picks (`0 of 5 picked`, empty chart prompt, no `<ul>`), 5 picks disabling the 6th checkbox with `aria-describedby="comparison-limit"` and re-enabling it on Remove (`4 of 5 picked`), undrawn picks (`points: []`, `readAt: null` or set) keeping swatch column spacer and detail text, malformed/duplicate/6+ URL ids deduplicated and capped to 5, Unicode/quote/bracket titles in `Remove ${title}` and `CSS.escape` focus handoff, and `Clear all picks` announcing `0 of 5 picked` and focusing the picker heading.
- held: Attack 10 (exact 40rem boundary, flag-off parity, SSR snapshot, resize, 320px Chrome layout stress, and keyboard focus path) - Vitest happy-dom and real Chrome CDP probes verified `639px` shows phone UI while `640px` and `720px` show desktop UI, flag off shows zero phone UI at `320`/`375`/`639`, `renderToStaticMarkup` renders desktop markup without accessing `window`, resizing across `40rem` on `VideoDetail` preserves the selected point and toggles `.retention-point`, `Tab` from watching plot -> `"Go to"` -> relative plot keeps the point, and real Chrome at `320x568` renders 5 picks and a live Remove tap plus `VideoDetail`'s point row and `"Go to"` (`44px` tall, `PointerEvent` `pointerType: 'touch'`) with zero horizontal overflow (`scrollWidth === 320`) and zero tooltip overlap.
- cleared: `apps/web/src/channel-picker.ts:22-25` (called from `apps/web/src/Sidebar.tsx:328`) - switching channels while on `/app/retention` calls `routeToChannel`, which returns `routeToList(route)` with `page: 1` and drops `curves`, so picks cannot leak across channels.

## Verdict

Not ready to merge: **1 MEDIUM** merge blocker (Confirmed Issue 1: tapping the upper third of the Relative retention plot on a phone shifts the plot down 32-56px between `pointerdown` and `click`, dropping the seek and slider focus) and **4 LOW** follow-ups (Confirmed Issues 2-5). Zero CRITICAL and zero HIGH breaks.
