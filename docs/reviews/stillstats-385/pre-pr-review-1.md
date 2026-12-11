# Pre-PR review: stillstats#385 processed note in the controls bar (adversarial)

**Branch:** `stillstats-385-processed-note-in-controls-bar` vs `origin/main` (merge-base `153ea857` Merge pull request #380 from nick-vogel/stillstats-245-flags-on-in-staging)
**Reviewed at:** HEAD `ad536a3d` (stillstats#385 Hold the flag's move of the processed note in one test per screen), clean working tree, 15 files total, +494 / −100
**Reviewed against:** `nick-vogel/stillstats#385`, parent `nick-vogel/stillstats#244`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                        | Method                                                                                                                                                               | Result                     |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Typecheck (`@creator-analytics/web`, `@creator-analytics/site`)                                                                              | `pnpm --filter @creator-analytics/web typecheck && pnpm --filter @creator-analytics/site typecheck`                                                                  | passed                     |
| Existing web suites (`processed-note`, `processing`, `controls-bar`, `custom-range-focus`)                                                   | `pnpm exec vitest run apps/web/src/processed-note.test.ts apps/web/src/processing.test.ts apps/web/src/controls-bar.test.ts apps/web/src/custom-range-focus.test.ts` | passed (4 files, 60 tests) |
| Attack 1: Channel summary lands when video list fails (500) or lags in flight                                                                | happy-dom repro (`docs/reviews/stillstats-385/repro/summary-without-list-bounds.test.ts`)                                                                            | **broke** — Finding 1      |
| Attack 2: `.processed-line` row wrapping, custom-range placement, and post-load layout shift across 320–1440px                               | headless Chrome CDP (`docs/reviews/stillstats-385/repro/controls-bar-layout.ts`) against `apps/web/dist` and stub API                                                | **broke** — Finding 2      |
| Attack 3: `.processed-line` `flex: 1000 1 2rem` space distribution when text drops across 320–1440px                                         | headless Chrome CDP (`docs/reviews/stillstats-385/repro/controls-bar-layout.ts`) against `apps/web/dist` and stub API                                                | **broke** — Finding 3      |
| Attack 4: Toggletip keyboard Enter/Escape, hover non-activation, second-press close, and focus restoration at 375px                          | headless Chrome CDP at 375×812 (`Enter` with `text: '\r'`, `Escape`) and happy-dom                                                                                   | held                       |
| Attack 5: Long dates (`September 28, 2026`, `28 de septiembre de 2026`) at 1440px with `release_card_comparison` on                          | headless Chrome CDP at 1440×900                                                                                                                                      | held                       |
| Attack 6: `overflow: hidden` scroll trap (`scrollIntoView` on hidden wrapped `.processed-line-text` at 375px)                                | headless Chrome CDP at 375×812                                                                                                                                       | held                       |
| Attack 7: Empty states (`LaunchChart` awaiting processing, `PublishDayTop` empty, `release_chart_toggles` all charts off, `Audience` screen) | happy-dom execution                                                                                                                                                  | held                       |
| Attack 8: Empty `summaryDays` (`days: []`) with `summaryRhythm` on in `SummaryGrid`                                                          | happy-dom execution + CSS check (`apps/web/src/app.css:1096`)                                                                                                        | held                       |
| Attack 9: `VideoDetail` refused after stepping from a landed video                                                                           | happy-dom execution (`videos/video-1` to refused `videos/video-2`)                                                                                                   | held                       |
| Attack 10: `processing.ts` (`dataThroughOf`, `delayNoteOf`) edge dates and locales                                                           | vitest execution (`2024-02-29`, `2026-12-31`, `en-GB`) + API type check                                                                                              | held                       |
| Attack 11: Channel switch bounds isolation                                                                                                   | code read (`apps/web/src/ControlsBar.tsx:57-63`)                                                                                                                     | cleared                    |
| Attack 12: `CardNote` → `ToggletipNote` rename and `notePlace` / `note: string \| null` caller contract                                      | `git grep` + typecheck + code read                                                                                                                                   | cleared                    |

**Overall:** The flag gating, toggletip keyboard/focus behaviour, and empty-state note removal hold across the screens tested. Three executed breaks landed, all MEDIUM: on the channel screen the processed note disappears completely when `/videos` fails or lags behind `/summary`; `.processed-line` pushes sibling controls onto new rows (57–85px post-load shifts at 600px, 768px, 1024px, and 1280px) and falls onto row 2 on custom ranges at 375px; and `flex: 1000 1 2rem` leaves a 61–190px blank chasm beside the lone info button whenever the text drops, including at 1280px under staging's flags. All three block the merge.

## Confirmed Issues

### 1. Channel summary loses its processed-data note when the video list fails or lags behind the summary — MEDIUM

- **Location:** `apps/web/src/App.tsx:1697-1760`, `apps/web/src/ChannelSummaryFigures.tsx:234`
- **Attribution:** introduced by `da1aba86` (`stillstats#385 Move the processed note into the controls bar`). At merge-base `153ea857` (`git show 153ea857:apps/web/src/ChannelSummaryFigures.tsx`), `SummaryFiguresView` rendered `delayNoteOf(view.bounds.lastProcessedDay)` directly under the charts whenever `/summary` landed, independent of `/videos`.
- **Real-world trigger:** A creator opens the channel screen (`?window=last28`) with `release_summary_rhythm` on when `/api/channels/:id/videos` returns a 500 or network error while `/api/channels/:id/summary` succeeds, or on any normal load where `/summary` responds before `/videos`. The summary cards, charts, and numbers table render with no processed-data note anywhere on the screen.

**Evidence** — `apps/web/src/App.tsx:1697-1706` and `1733-1760`:

```tsx
<ControlsBar
  route={route}
  navigate={navigate}
  bounds={channelBounds}
  ref={controlsBar}
  metrics={metrics}
  processedLine={summaryRhythm}
>
```
`channelBounds` (`App.tsx:730`) is only fed by `VideoList` (`onBounds={takeListBounds}`, `App.tsx:1757`) and `Audience` (`App.tsx:1684`). `ChannelSummaryFigures` (`App.tsx:1733-1749`) receives `view.bounds` from `/api/channels/:id/summary` and hides `delayNoteOf(view.bounds.lastProcessedDay)` at `ChannelSummaryFigures.tsx:234` when `summaryRhythm` is true, without passing its bounds back to `App`.

**Failure mode** — With `release_summary_rhythm: true`, `/api/channels/c-1/summary` returns `lastProcessedDay: '2026-10-04'` and `/api/channels/c-1/videos` returns HTTP 500 (or is still pending) → `.summary-grid` and `.metric-charts` render without the note under the charts, and `.controls-bar` renders neither `"Data through October 4, 2026"` nor the `"About the processed data"` button. Proved by `docs/reviews/stillstats-385/repro/summary-without-list-bounds.test.ts` (both tests fail on `ad536a3d`).

**Recommended fix** — Add an optional `onBounds?: (bounds: RangeBounds) => void` prop to `ChannelSummaryFigures` and pass `onBounds={takeListBounds}` from `App.tsx`, mirroring `Audience.tsx:249-253` and `VideoDetail.tsx:739-741`, guarded so a stale read from an earlier channel cannot be reported after `channelId` changes:

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -1746,6 +1746,7 @@
                             chartToggles={flagOf(clientSettings, 'release_chart_toggles')}
                             cardComparison={cardComparison}
                             bounds={channelBounds}
+                            onBounds={takeListBounds}
                           />
--- a/apps/web/src/ChannelSummaryFigures.tsx
+++ b/apps/web/src/ChannelSummaryFigures.tsx
@@ -520,6 +520,7 @@ export function ChannelSummaryFigures({
   chartToggles = false,
   cardComparison = false,
   bounds = null,
+  onBounds,
 }: {
@@ -556,6 +557,7 @@ export function ChannelSummaryFigures({
    */
   bounds?: RangeBounds | null | undefined
+  onBounds?: ((bounds: RangeBounds) => void) | undefined
   /** Opens the revenue consent screen for the channel on view. */
@@ -696,6 +698,11 @@ export function ChannelSummaryFigures({
   const landed = useRangeFallback(view, route, navigate)
+  useEffect(() => {
+    if (landed?.kind === 'figures' && read?.kind === 'read' && read.key === readKey) {
+      onBounds?.(landed.bounds)
+    }
+  }, [landed, read, readKey, onBounds])
   const shown = summary !== null
```

**Remediation brief**

- **Design intent:** `ControlsBar` owns the channel screen's single processed-data line when `release_summary_rhythm` is on, reading `bounds.lastProcessedDay` from `App`'s `useChannelBounds(shownChannelId)`. Both independent channel-screen readers (`ChannelSummaryFigures` for calendar windows and `VideoList` for all windows) carry `bounds` in their API answers; whichever lands first must feed `useChannelBounds` for the active channel so a partial failure or slower video list never blanks the processed note. The `read?.kind === 'read' && read.key === readKey` guard prevents channel A's previous `landed` state from tagging channel B's `takeListBounds` on the first render after a channel switch, before `useViewInSavedCurrency` clears `read`.
- **Full surface:**
  - `apps/web/src/ChannelSummaryFigures.tsx:508-568` (add optional `onBounds`) and `:697` (report `landed.bounds` when `read.key === readKey`)
  - `apps/web/src/App.tsx:727-730` (comment naming the bounds sources) and `:1733-1749` (pass `onBounds={takeListBounds}`)
  - `apps/web/src/processed-note.test.ts:108-126` (the existing held-`/videos` test only holds `/videos` while `/summary` succeeds immediately; once `/summary` feeds bounds, that test must hold both `/summary` and `/videos`, or use a window after publish such as `?window=first7`, to test "nothing until an answer gives the processed day", and add a test for `/videos` failing while `/summary` lands)
- **Must preserve:** Channel switch isolation in `useChannelBounds` (`ControlsBar.tsx:57-63`); direct callers of `ChannelSummaryFigures` without `onBounds`; windows after publish (`first7`, `first1`) where `summary` is `null` and `VideoList` supplies bounds; `apps/web/src/processed-note.test.ts` and `apps/web/src/app.test.ts`. When both `/summary` and `/videos` fail (or are held), `bounds` must stay `null` so the bar shows nothing.
- **Do not touch:** `Audience.tsx:270` (Audience is out of scope for `processedLine`, see Reviewed and Dismissed); `VideoDetail.tsx:738-741` (already feeds its own `useChannelBounds`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-385/repro/vitest.config.ts --root .` (`docs/reviews/stillstats-385/repro/summary-without-list-bounds.test.ts` fails 2/2 on `ad536a3d` and must pass 2/2 after).

---

### 2. `.processed-line` pushes controls onto new rows, falls off the date range's row on custom ranges at 375px, and shifts the page 57–85px after load — MEDIUM

- **Location:** `apps/web/src/ControlsBar.tsx:208-252`, `apps/web/src/app.css:1626-1638`
- **Attribution:** introduced by `da1aba86` (`stillstats#385 Move the processed note into the controls bar`). At merge-base `153ea857`, neither `ProcessedLine` nor `.processed-line` existed (`git show 153ea857:apps/web/src/ControlsBar.tsx`, `git show 153ea857:apps/web/src/app.css`).
- **Real-world trigger:** A creator with `release_summary_rhythm` on opens `/app/` at 768px with staging's `release_card_comparison` flag on, at 600px on `last28`, at 1024px or 1280px with a custom range applied, or on a 375px phone with a custom range applied. Mounting `.processed-line` when `bounds` lands pushes `Compare` or `Format` onto a new row and jumps the entire `.summary-grid` down 57–85px after load, or on 375px custom ranges places `.processed-line` on row 2 beside the compact range button with a 3px shift.

**Evidence** — `apps/web/src/ControlsBar.tsx:208-253` and `apps/web/src/app.css:1626-1638`:

```tsx
<ListSelect className="flex-[1_1_12rem]" ... />
{applied && <PopoverTrigger ref={compact} ...>{compactRangeTextOf(applied, ...)}</PopoverTrigger>}
...
{processedLine && bounds && <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} />}
{children}
```
```css
.processed-line {
  display: flex;
  flex: 1000 1 2rem;
  ...
  height: calc(2.4rem + 2px);
  margin-inline: -0.25rem;
}
```

**Failure mode** — Adding `.processed-line` as a separate flex child after the compact range button adds `1.5rem` (outer basis) + `1.5rem` (`.controls-bar` column gap) = 48px to the flex-wrap line budget once `bounds` arrives, and places it behind the wrapped compact range button on custom ranges. Measured in headless Chrome (`docs/reviews/stillstats-385/repro/controls-bar-layout.ts`) on `ad536a3d`:

- `768px` channel `last28` + `release_card_comparison`: `Compare` wraps to row 2 and `Format` to row 3; bar grows **+58px**, shifting `.summary-grid` down **58px** when `/videos` lands.
- `600px` channel `last28`: `Format` wraps to row 2; bar grows **+84px**.
- `1280px` channel custom short (`Sep 1 to Sep 7`) + `release_card_comparison`: `Format` wraps to row 2; bar grows **+84px**, shifting `.summary-grid` down **84px** when `/videos` lands.
- `1024px` channel custom short: `Format` wraps to row 2; bar grows **+84px**.
- `375px` channel custom short: `.processed-line` lands on row 2 (off the Date range's row) beside `Sep 1 to Sep 7`, growing row 2 by **+3px** (40.4px vs 37px button height) and shifting `Sep 1 to Sep 7`, `Format`, and `.summary-grid` down 3px.
- `360px` channel custom cross-year and `480px` video detail custom short: `.processed-line` wraps onto its own row (**+56px**).

**Recommended fix** — Co-designed with Finding 3 below so both findings share one mechanism: group `<ListSelect>` and `<ProcessedLine>` inside a single flex wrapper `.controls-bar-range` (`display: flex; align-items: end; gap: 0.5rem; flex: 1 1 12rem; min-width: 0;`) inside `<Popover>`, right before `{applied && <PopoverTrigger ... />}`, with `<ListSelect className="min-w-0 flex-1" />`. Because `.controls-bar-range` keeps the exact `flex: 1 1 12rem` basis that `<ListSelect>` had on `$BASE` and adds zero extra flex items or `1.5rem` column gaps to `.controls-bar`, `.controls-bar` wraps on the exact same widths as without `.processed-line`, never shifts vertically when `bounds` lands, and keeps `.processed-line` on row 1 beside Date range on custom ranges at 375px. Combine with Finding 3's layout-measured compact toggle on `.processed-line` so the text only renders when `.controls-bar-range` is wide enough to hold `<ListSelect>` (at least `12rem` or its intrinsic label width) plus `0.5rem` gap plus the full `.processed-line` text and button.

```diff
--- a/apps/web/src/ControlsBar.tsx
+++ b/apps/web/src/ControlsBar.tsx
@@ -208,16 +208,21 @@
-        <ListSelect
-          className="flex-[1_1_12rem]"
-          label={dateRangeLabel}
-          value={window}
-          options={barWindowOptionsOf(route, metrics)}
-          ref={select}
-          onChange={(picked) => {
-            setOpenedFrom('select')
-            step(windowPickedOf(route, picked, bounds))
-          }}
-        />
+        <div className="controls-bar-range" ref={rangeGroup}>
+          <ListSelect
+            className="min-w-0 flex-1"
+            label={dateRangeLabel}
+            value={window}
+            options={barWindowOptionsOf(route, metrics)}
+            ref={select}
+            onChange={(picked) => {
+              setOpenedFrom('select')
+              step(windowPickedOf(route, picked, bounds))
+            }}
+          />
+          {processedLine && bounds && (
+            <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} compact={compactLine} />
+          )}
+        </div>
         {applied && (
@@ -250,7 +255,6 @@
         </PopoverContent>
       </Popover>
-      {processedLine && bounds && <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} />}
       {children}
```
```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -1626,18 +1626,23 @@
+.controls-bar-range {
+  display: flex;
+  align-items: end;
+  gap: 0.5rem;
+  flex: 1 1 12rem;
+  min-width: 0;
+}
+
 .processed-line {
-  display: flex;
-  flex: 1000 1 2rem;
-  flex-wrap: wrap-reverse;
-  align-content: flex-end;
+  position: relative;
+  display: inline-flex;
+  flex: none;
   align-items: center;
-  gap: 10rem 0.5rem;
-  max-width: max-content;
+  gap: 0.5rem;
   height: calc(2.4rem + 2px);
-  margin-inline: -0.25rem;
-  padding: calc(0.45rem + 1px) 0.25rem;
-  overflow: hidden;
+}
+
+.processed-line[data-compact] .processed-line-text {
+  position: absolute;
+  visibility: hidden;
+  pointer-events: none;
 }
```

**Remediation brief**

- **Design intent:** `ControlsBar` is a wrapping flex row whose `Date range` slot (`flex: 1 1 12rem`) absorbs free horizontal space while keeping the bar's row count and height constant across loads (required by both stillstats#385 and parent stillstats#244's zero-shift rule). Keeping `ProcessedLine` inside `.controls-bar-range` makes the bar's wrapping geometry identical to `$BASE` at every viewport and window, keeps the line beside Date range even when a custom range's compact button wraps onto row 2, and removes `overflow: hidden` so the info button's `:focus-visible` outline is never clipped. Note that when `.controls-bar-range` is at its minimum `12rem` (192px) with `processedLine` compact, `<ListSelect>` narrows from `192px` to `160px` (`12rem - 0.5rem - 1.5rem`); verify `<NativeSelect>` (`apps/web/src/components/ui/native-select.tsx`) stays inside `min-w-0` without overflowing its label.
- **Full surface:**
  - `apps/web/src/ControlsBar.tsx:100-107` (`ProcessedLine`), `:163-263` (`ControlsBar` `.controls-bar-range` wrapper and `ResizeObserver` / `useLayoutEffect` compact measurement, see Finding 3)
  - `apps/web/src/app.css:1615-1644` (`.controls-bar-range`, `.processed-line`, `.processed-line[data-compact]`)
  - `apps/site/test/screenshot/browser-walk.ts:9957-10099` (`stillstats#385` walk step: update `:scope > .processed-line` selector to `.processed-line`, check `[...bar.children]` without mutating the parent `.controls-bar-range`, treat `data-compact` hidden text as dropped cleanly, and cover custom ranges and 768px/1280px)
- **Must preserve:** `CustomRangeCalendar` Popover anchor (`ref={select}`, `ref={compact}`) and Chrome click-outside guard (`ControlsBar.tsx:194-201`); `holdBarHeightOn` (`VideoDetail.tsx:718`) and `heading-hold.ts` (`VideoList.tsx`) sticky offsets; `controls-bar.test.ts`, `custom-range-focus.test.ts`, and `processed-note.test.ts` (happy-dom has `clientWidth === 0`, so compact mode must stay off when unmeasured so `processed-note.test.ts` still sees `"Data through October 4, 2026"`).
- **Do not touch:** `Toggletip.tsx` and `.card-info` / `.card-info-popup` in `app.css:979-1040` (shared with summary cards; keyboard and viewport checks held).
- **Proof:** `node docs/reviews/stillstats-385/repro/controls-bar-layout.ts` (after `pnpm --filter @creator-analytics/web build`; prints 9 `[Finding 2]` failures and exits 1 on `ad536a3d`; note that if `.processed-line` moves inside `.controls-bar-range`, update the repro's `:scope > .processed-line` query when verifying green).

---

### 3. Greedy `flex: 1000 1 2rem` leaves a 61–190px blank chasm beside the info button and shrinks Date range by up to 238px whenever the text drops — MEDIUM

- **Location:** `apps/web/src/app.css:1626-1638`
- **Attribution:** introduced by `850b8e96` (`stillstats#385 Show the processed line's text wherever it fits`). At merge-base `153ea857`, `.processed-line` did not exist; `da1aba86` added it at `flex: 1 1 2rem`, and `850b8e96` raised `flex-grow` to `1000`.
- **Real-world trigger:** Any creator on a standard 1280px laptop (the walk's default desktop viewport) or 1024px window opening `/app/` with staging's flags (`release_summary_rhythm` + `release_card_comparison`), or on 1024px without card comparison, or at 1440px on a custom range with card comparison, or at 375px on `/app/`. Whenever row free space is between 1px and ~201px, `.processed-line` takes 99.9% of the free space, shrinks Date range down to 192px, still hides the text because the box is under ~234px, and leaves a wide empty void between the lone `(i)` button and `Compare` / `Format`.

**Evidence** — `apps/web/src/app.css:1626-1638`:

```css
.processed-line {
  display: flex;
  flex: 1000 1 2rem;
  flex-wrap: wrap-reverse;
  align-content: flex-end;
  align-items: center;
  gap: 10rem 0.5rem;
  max-width: max-content;
  height: calc(2.4rem + 2px);
  margin-inline: -0.25rem;
  padding: calc(0.45rem + 1px) 0.25rem;
  overflow: hidden;
}
```

**Failure mode** — Flexbox distributes free space by `flex-grow` (`1000` vs Date range's `1`) without knowing that `.processed-line` collapses visually to a 24px button whenever its allocated width falls short of `max-content` (~234px). Measured in headless Chrome (`docs/reviews/stillstats-385/repro/controls-bar-layout.ts`) on `ad536a3d`:

- `1280px` channel `last28` + `release_card_comparison` (staging flags): text dropped, `.processed-line` is **189px** wide (**157px** blank void beside the 24px button), Date range shrinks **−205px** (397px → 192px) when `/videos` lands.
- `1024px` channel `last28` + `release_card_comparison`: text dropped, `.processed-line` is **222px** wide (**190px** blank void), Date range shrinks **−238px** (430px → 192px).
- `1024px` channel `last28`: text dropped, `.processed-line` is **188px** wide (**156px** blank void), Date range shrinks **−204px** (397px → 192px).
- `1440px` channel custom short + `release_card_comparison`: text dropped, `.processed-line` is **183px** wide (**151px** blank void), Date range shrinks **−199px** (391px → 192px).
- `375px` channel `last28`: text dropped, `.processed-line` is **93px** wide (**61px** blank void), Date range shrinks **−109px** (301px → 192px).

**Recommended fix** — Uses the same `.controls-bar-range` + `.processed-line` mechanism as Finding 2: replace the `flex: 1000 1 2rem; flex-wrap: wrap-reverse; overflow: hidden;` sizing with `flex: none` and toggle `data-compact` on `.processed-line` via `useLayoutEffect` + `ResizeObserver` on `.controls-bar-range` whenever `rangeGroup` is measured (`clientWidth > 0`) and cannot fit `Date range`'s `12rem` minimum beside the full `.processed-line` width:

```tsx
function useCompactProcessedLine(
  rangeGroup: RefObject<HTMLDivElement | null>,
  text: RefObject<HTMLSpanElement | null>,
  active: boolean,
  day: string | null,
): boolean {
  const [compact, setCompact] = useState(false)
  useLayoutEffect(() => {
    const group = rangeGroup.current
    if (!active || !group) {
      setCompact(false)
      return
    }
    const measure = () => {
      const available = group.clientWidth
      if (available === 0) return
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const textWidth = text.current?.scrollWidth ?? 0
      const needed = 12 * rem + 0.5 * rem + textWidth + 0.5 * rem + 1.5 * rem
      setCompact(available < needed)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(group)
    return () => observer.disconnect()
  }, [rangeGroup, text, active, day])
  return compact
}
```
Note: measure `textWidth` before hiding `.processed-line-text` (or measure a hidden/off-flow width, or temporarily clear `data-compact` during `measure()`, or use `position: absolute; visibility: hidden; pointer-events: none` instead of `display: none` so `text.current.getBoundingClientRect().width` stays measurable on widen!). Using `position: absolute; visibility: hidden; pointer-events: none` on `.processed-line[data-compact] .processed-line-text` (with `position: relative` on `.processed-line`) keeps `scrollWidth` accurate when the viewport widens back from 1280px to 1440px, without taking layout width or letting a ResizeObserver loop occur.

**Remediation brief**

- **Design intent:** The processed line has two discrete visual states: full (`"Data through <long date>"` + 0.5rem gap + 1.5rem button) when it fits beside Date range at its 12rem basis, and compact (1.5rem button alone) otherwise. Because `.processed-line` is `flex: none`, in compact mode it occupies exactly `1.5rem` (24px) with zero blank void, and `<ListSelect className="min-w-0 flex-1" />` fills the remaining space in `.controls-bar-range`. Keeping `position: absolute; visibility: hidden; pointer-events: none` (rather than `display: none`) on `.processed-line[data-compact] .processed-line-text` ensures `measure()` still reads the true text width when the user resizes the window wider, and also prevents `ResizeObserver` feedback loops because `measure()` observes `.controls-bar-range` (whose width depends only on `.controls-bar`'s row layout, never on `compact`). When `available === 0` (happy-dom / SSR) or `ResizeObserver` is absent, `compact` stays `false` and the text remains shown.
- **Full surface:**
  - `apps/web/src/ControlsBar.tsx:100-107` (`ProcessedLine` taking `compact` and `textRef`), `:163-263` (`useCompactProcessedLine` hook wired to `.controls-bar-range`)
  - `apps/web/src/app.css:1615-1644` (`.controls-bar-range`, `.processed-line` with `position: relative; display: inline-flex; flex: none`, `.processed-line[data-compact] .processed-line-text`)
  - `apps/site/test/screenshot/browser-walk.ts:9957-10099` (check that when text is hidden via `data-compact`, `.processed-line` width is within 1px of the info button's width and `Date range` keeps its row space)
- **Must preserve:** Text stays shown at 1440px on all three walk screens (channel, channel + card comparison, video detail), including with long dates (`September 28, 2026`); button stays visible and clickable at 375px and down to 320px; `apps/web/src/processed-note.test.ts` passes in happy-dom; `apps/web/src/controls-bar.test.ts` and `apps/web/src/custom-range-focus.test.ts` pass.
- **Do not touch:** `apps/web/src/Toggletip.tsx` and `apps/web/src/processing.ts` (`dataThroughOf`, `delayNoteOf`, `processedNoteName` held in every check).
- **Proof:** `node docs/reviews/stillstats-385/repro/controls-bar-layout.ts` (after `pnpm --filter @creator-analytics/web build`; prints 5 `[Finding 3]` failures and exits 1 on `ad536a3d`).

## Reviewed and Dismissed

- held: Attack 4 — Toggletip keyboard Enter/Escape, hover non-activation, second-press close, and focus restoration at 375px ran in headless Chrome (`Enter` with `text: '\r'` opened the dialog inside the viewport holding the full delay note; `Escape` closed it with focus back on `"About the processed data"`) and in happy-dom (hover did not open; second click closed).
- held: Attack 5 — Long dates (`Data through September 28, 2026`, `Data through 28 de septiembre de 2026`) ran in headless Chrome at 1440px with `release_card_comparison` on; both fit wholly inside `.processed-line` without clipping or dropping.
- held: Attack 6 — `scrollIntoView({ block: 'nearest' })` on the wrapped `.processed-line-text` at 375px ran in headless Chrome; `.processed-line.scrollTop` stayed `0` and the info button stayed visible.
- held: Attack 7 — Empty states (`LaunchChart` awaiting processing, `PublishDayTop` with `[]`, `release_chart_toggles` with all charts toggled off, and `Audience` screen) ran in happy-dom; each screen with `processedLine` showed the line once in `.controls-bar` and zero duplicate notes, and `Audience` showed neither line nor note.
- held: Attack 8 — Channel summary with empty `summaryDays` (`days: []`) and `release_summary_rhythm: true` ran in happy-dom; `[data-card-type="charts"]` rendered empty and `apps/web/src/app.css:1096` (`.summary-grid > :empty { display: none; }`) hides it.
- held: Attack 9 — Stepping from landed `videos/video-1` to a refused `videos/video-2` ran in happy-dom; the bar kept the channel's last landed bounds per `VideoDetail.tsx:737` (`useChannelBounds`), showing the channel's true processed day rather than stale cross-channel data.
- held: Attack 10 — `dataThroughOf` and `delayNoteOf` ran in vitest on leap day (`2024-02-29`), year end (`2026-12-31`), and `en-GB` locale with exact matches; empty/malformed date inputs cannot reach `ProcessedLine` because `RangeBounds.lastProcessedDay` is non-nullable `YYYY-MM-DD` (`packages/api-types/src/videos.ts:79`).
- cleared: Attack 11 — `apps/web/src/ControlsBar.tsx:57-63`, `useChannelBounds` compares `kept?.channelId === channelId`, dropping the previous channel's bounds synchronously when the active channel changes.
- cleared: Attack 12 — `git grep CardNote`, `pnpm --filter @creator-analytics/web typecheck`, and `pnpm --filter @creator-analytics/site typecheck` confirmed zero stale `CardNote` imports and consistent `note: string | null` / `notePlace` handling across `Cards.tsx`, `Toggletip.tsx`, `ChannelSummaryFigures.tsx`, `VideoDetail.tsx`, `LaunchChart.tsx`, `PublishDayTop.tsx`, `MetricCharts.tsx`, and `Placeholder.tsx`.

## Verdict

Not ready to merge: **3 MEDIUM** proven breaks, all merge blockers:

1. Channel summary loses its processed-data note when the video list fails or lags behind the summary (`Finding 1`, MEDIUM — merge blocker).
2. `.processed-line` pushes controls onto new rows, falls off the date range's row on custom ranges at 375px, and shifts the page 57–85px after load (`Finding 2`, MEDIUM — merge blocker).
3. Greedy `flex: 1000 1 2rem` leaves a 61–190px blank chasm beside the info button and shrinks Date range by up to 238px whenever the text drops (`Finding 3`, MEDIUM — merge blocker).

## Remediation: 2026-12-11

| Finding    | Commit                                                                                                  | Proof                                                                                                                                                                                                                                                                                        | Comments added                                                    | Verify verdict             |
| ---------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------- |
| 1 (MEDIUM) | `edeecb66` the channel summary loses its processed note when the video list fails or lags               | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-385/repro/vitest.config.ts --root .` (2/2 failed on `ad536a3d`, 2/2 pass); new tests in `apps/web/src/processed-note.test.ts`, including a channel switch test that goes red with the `read.key === readKey` guard removed | 1 (the `onBounds` prop doc, naming the window-on-view constraint) | fixed, proved by execution |
| 2 (MEDIUM) | `c5f2db59` the processed line pushes the bar's controls onto new rows and shifts the page when it lands | red→green: `node docs/reviews/stillstats-385/repro/controls-bar-layout.ts` after `pnpm --filter @creator-analytics/web build` (7 `[Finding 2]` failures on `ad536a3d`, none after); browser walk passed                                                                                      | 0                                                                 | fixed, proved by execution |
| 3 (MEDIUM) | `0677a912` the processed line leaves a blank gap beside its button where the text drops                 | red→green: same repro (5 `[Finding 3]` failures on `ad536a3d`, none after); `apps/web/src/processed-line-fit.test.ts`; browser walk passed                                                                                                                                                   | 1 (`biome-ignore` with its reason); the new module's prop docs    | fixed, proved by execution |

Full checks after the round: `pnpm lint`, `pnpm typecheck`, `pnpm test` (287 files, 7948 passed, 1 expected fail), `pnpm test:browser` (227 steps passed), `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`.

Surface the brief for finding 1 missed: `apps/web/src/app.test.ts`, "a custom range Calendar opened before the summary and the list answer". Its three tests held only the video list to model "no bounds yet"; once the summary feeds the bounds they hold the summary too.

### Known regressions, deferred

None.

### Rework briefs

None: no verify agent ran, since every fix is MEDIUM and its proof was executed red then green.

## Approach decisions

- The summary feeds the channel's bounds through `onBounds`, as `Audience` and `VideoList` already do, guarded by `read.key === readKey` so a switch never tags the last channel's answer as the new channel's.
- The date range and the processed line share one bar item, `.controls-bar-range`, with the date range's `flex: 1 1 12rem`, so the bar's rows never depend on the line.
- The line sits at its own width (`flex: none`). `processed-line-fit.ts` decides whether the text shows, through a ResizeObserver hold shaped like `bar-height.ts`, with the threshold the old CSS aimed for: the date range at its basis beside the whole line. Every width is read from the page, so no CSS length is copied into the code.
- Hidden text takes the app's `.visually-hidden` class, not the brief's `visibility: hidden`. Under the old CSS a screen reader still read the clipped text, and `visibility: hidden` would have dropped it. `.visually-hidden` keeps it read, keeps `scrollWidth` at the text's full width for the next measure, and adds no width the page can scroll to.
