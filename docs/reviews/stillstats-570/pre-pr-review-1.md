# Pre-PR review: stillstats#570 Phone controls bar (adversarial)

**Branch:** `stillstats-570-phone-controls-bar` vs `origin/main` (merge-base `d191c050946418b7edd5cc440acc74204da200ed`, Merge pull request #580 from nick-vogel/stillstats-569-release-phone-flags)
**Reviewed at:** HEAD `fc02c37887e3d2b8c78c15544c83615296201dd8` (stillstats#570 Address code review pass 2 findings), 0 uncommitted changes, 12 files total, +1078 / −119
**Reviewed against:** [stillstats#570](https://github.com/nick-vogel/stillstats/issues/570) and its acceptance criteria, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-19
**Reviewer:** Claude Opus 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                           | Method                                                                                                                                                                                                                   | Result                                                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Setup: branch suites                                            | `pnpm exec vitest run apps/web/src/phone-controls-bar.test.ts apps/web/src/heading-hold.test.ts` at HEAD                                                                                                                 | 25 of 25 passed                                                           |
| Setup: real browser                                             | Built the web app with the walk's environment, served it from the walk's stub API (`apps/site/test/screenshot/stub-api.ts`), drove headless Chrome over CDP with `docs/reviews/stillstats-570/repro/phone-bar-chrome.ts` | Ran every probe below                                                     |
| Data through info button focus, narrowing 720x450 to 375x812    | Chrome probe, flag on and flag off                                                                                                                                                                                       | **Broke** with the flag on: focus falls to `body`. Held with the flag off |
| Data through info button focus, widening 375x812 to 720x450     | Chrome probe, flag on                                                                                                                                                                                                    | **Broke**: focus falls to `body` (same defect as above)                   |
| Same defect at the unit seam                                    | `docs/reviews/stillstats-570/repro/processed-focus.test.ts` in happy-dom                                                                                                                                                 | **Broke**: `document.activeElement` is `body` after the resize            |
| Change switch focus across 40rem, both directions               | Chrome probe, flag on and off                                                                                                                                                                                            | Held                                                                      |
| Format focus and value across three resizes in quick succession | Chrome probe                                                                                                                                                                                                             | Held: select focused, value `short`                                       |
| Video list heading rows under the scrolled-away bar             | Chrome probe: scroll the table 120px past the window top at 375x812                                                                                                                                                      | Held: first heading cell at the window top                                |
| Next page landing with the phone bar                            | Chrome probe: press Next page at 375x812                                                                                                                                                                                 | Held: table top at the window top (−0.02px), table focused                |
| Custom range Popover from the phone bar, picker off             | Chrome probe: open the compact button's Popover at 375x812                                                                                                                                                               | Held: inside the window and topmost at its centre                         |
| Data through toggletip from the phone bar                       | Chrome probe: open it at 375x812                                                                                                                                                                                         | Held: inside the window and topmost                                       |
| No sideways overflow at 320 wide                                | Chrome probe: 4 routes (Last 28 days, Last 365 days, a long custom range on the channel screen and Audience) × picker on and off                                                                                         | Held: no overflow, no bar child past the bar's edge                       |

**Overall:** The layout, the scroll-away, the popups, the heading hold, the pager landing and Format's focus hold up in real Chrome. One break: the Data through info button loses keyboard focus whenever the window crosses 40rem with the flag on, because the line is unmounted from inside the date range item and mounted again as its own bar row. Fix it with the same focus carry the branch already gives Format, then open the PR.

## Confirmed Issues

### 1. The Data through info button drops keyboard focus to the page when the window crosses 40rem — MEDIUM

- **Location:** `apps/web/src/ControlsBar.tsx:298` (inline placement), `apps/web/src/ControlsBar.tsx:395` (own-line placement)
- **Attribution:** Introduced by `4d649f16` (stillstats#570 Lay out the phone controls bar behind release_phone_controls). On the base, `ProcessedLine` always renders inside `.controls-bar-range` (`git show d191c050:apps/web/src/ControlsBar.tsx` has both placements there), so a resize never remounts it; `git log -S'ownLine' d191c050..HEAD` names only `4d649f16`. The flag-off Chrome run holds focus, the flag-on run loses it.
- **Real-world trigger:** A keyboard or screen reader user on a laptop opens or focuses "About the processed data" and zooms the browser past 200% (the ticket's own "On a phone or at 200% zoom" case), or rotates a tablet with a keyboard. The window crosses 40rem, the line moves to its own row, and focus lands on `body`: the next Tab starts from the top of the page and a screen reader loses its place. An open note closes too.

**Evidence**

```tsx
const inlineProcessed =
  !phoneBar && showProcessed ? <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} /> : null
...
const itemsAfterRange = phoneBar
  ? [
      formatControl,
      screenControls,
      showProcessed ? (
        <ProcessedLine key="processed" lastProcessedDay={bounds.lastProcessedDay} ownLine />
```

**Failure mode** — 720x450, flag on, `/app/?window=last28`, focus on the info button, then 375x812: `document.activeElement` goes from `button|About the processed data` to `body`. The reverse resize does the same. The parent changes (`.controls-bar-range` vs the bar), so React unmounts the old line and mounts a new one, and nothing moves focus onto the new button. `FormatControl` (`ControlsBar.tsx:132`) solves the same swap for Format, and the Change switch keeps its element (held in Chrome), so this button is the one control in the bar that loses focus.

**Recommended fix** — carry focus across the swap the way `FormatControl` does: `ControlsBar` owns the line's ref, notes during render whether focus sat inside the old line when `phoneBar` flips, and focuses the new line's button in a layout effect.

```diff
 function ProcessedLine({
   lastProcessedDay,
   ownLine = false,
+  line,
 }: {
   lastProcessedDay: string
   /** When true (phone controls bar, stillstats#570), the line takes its own row and never hides its text. */
   ownLine?: boolean
+  line: RefObject<HTMLDivElement | null>
 }) {
-  const line = useRef<HTMLDivElement>(null)
   const text = useRef<HTMLSpanElement>(null)
```

```diff
   const phoneBar = phoneControls && !wide
+  const processed = useRef<HTMLDivElement>(null)
+  const wasPhoneBar = useRef(phoneBar)
+  const refocusProcessed = useRef(false)
+  if (wasPhoneBar.current !== phoneBar) {
+    const active = document.activeElement
+    if (active !== null && (processed.current?.contains(active) ?? false)) {
+      refocusProcessed.current = true
+    }
+  }
+  useLayoutEffect(() => {
+    wasPhoneBar.current = phoneBar
+    if (!refocusProcessed.current) return
+    refocusProcessed.current = false
+    processed.current?.querySelector<HTMLElement>('button')?.focus()
+  }, [phoneBar])
```

```diff
   const inlineProcessed =
-    !phoneBar && showProcessed ? <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} /> : null
+    !phoneBar && showProcessed ? (
+      <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} line={processed} />
+    ) : null
```

```diff
-          <ProcessedLine key="processed" lastProcessedDay={bounds.lastProcessedDay} ownLine />
+          <ProcessedLine
+            key="processed"
+            lastProcessedDay={bounds.lastProcessedDay}
+            line={processed}
+            ownLine
+          />
```

Add `type RefObject` to the `react` import. The hooks go above the first early use of `phoneBar` and must run on every render (no condition before them).

**Remediation brief**

- **Design intent:** Below 40rem with `release_phone_controls` on, Data through leaves the date range item and takes its own bar row, so its element is replaced at every 40rem crossing. Focus on a replaced control is carried by its owner: `FormatControl` reads `document.activeElement` during the render that flips, and refocuses in a layout effect keyed on the flip. Data through follows the same pattern. Only one `ProcessedLine` is mounted at a time (inline needs `!phoneBar`, own line needs `phoneBar`), so one shared ref is safe: the old instance's ref detaches in the commit's mutation phase and the new one attaches before the parent's layout effect runs. An open toggletip closing across the resize is accepted; focus on its button is the requirement.
- **Full surface:** `apps/web/src/ControlsBar.tsx:77-125` (`ProcessedLine` takes the ref and keeps using it for its text-fit measurement at `:89-110` and as its root ref at `:112`), `apps/web/src/ControlsBar.tsx:281` (new hooks after `phoneBar`), `:298-299` (inline placement), `:395` (own-line placement). The test goes in `apps/web/src/phone-controls-bar.test.ts` beside the test at `:219`. Optionally a walk check beside `apps/site/test/screenshot/browser-walk.ts:9817`.
- **Must preserve:** Format's focus and value across 40rem (`phone-controls-bar.test.ts:219`, walk step "Format keeps its value and focus across a resize at 40rem"); the Change switch keeping its focus (same test); the bar's DOM order `[range, Format, Change, Data through]` (`phone-controls-bar.test.ts`, first test); the wide layout's text-fit measurement that hides the Data through text when the date range needs the room (`holdProcessedTextFitOn`, reads `line.current`, its parent and its previous sibling); no focus move at all when focus was elsewhere at the flip.
- **Do not touch:** The Change switch's placement in a keyed Fragment: it keeps focus in Chrome in both directions (Reviewed and Dismissed, "held: Change switch focus").
- **Fallback case:** When the bar flips and the new placement renders no line (bounds changing in the same render so `showProcessed` turns false), `processed.current` is `null` and focus stays where the browser put it. That is the only case left, and it needs two independent changes in one render.
- **Proof:** Red now, green after:
  - `pnpm exec vitest run --config docs/reviews/stillstats-570/repro/vitest.config.ts --root .` (happy-dom: `document.activeElement` must stay the info button after narrowing). Port this test into `apps/web/src/phone-controls-bar.test.ts`, add the widening direction, and see it red against HEAD before applying the fix.
  - `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-570/repro/phone-bar-chrome.ts` (real Chrome: the two "Data through info button focus ... flag on" lines report `"break":false` and the script exits 0).

## Reviewed and Dismissed

- held: Change switch focus across narrowing at 40rem, flag on and off (Chrome: `activeElement` stays the switch; React moves the Format item, not the switch's node).
- held: Change switch focus across widening at 40rem, flag on (Chrome).
- held: Format focus and value across three resizes over 40rem in quick succession (Chrome: select focused, `short`).
- held: Video list heading rows held at the window top once the table scrolls 120px past it under the scrolled-away phone bar (Chrome: first heading cell top 0).
- held: Next page with the phone bar lands the table at the window top and focuses it (Chrome: top −0.02px).
- held: Custom range Popover from the phone bar with the picker off opens inside the window and on top, after a 60px scroll (Chrome).
- held: Data through toggletip opened from the phone bar is inside the window and topmost (Chrome; the walk checks only the card toggletip).
- held: No sideways overflow and no bar child past the bar's edge at 320x640 on Last 28 days, Last 365 days and a long custom range on the channel screen and on Audience, picker on and off (Chrome, 8 runs).
- cleared: Sticky player offset reading `--controls-bar-height` on a video's page, `apps/web/src/app.css:2131-2135`, applies only from 60rem wide, so the phone bar never feeds it.
- cleared: Retention in the first acceptance criterion: `RetentionComparison` (`apps/web/src/App.tsx:1676`) renders no controls bar, only its own Format segments in the picker section, so the bar change has no surface there. The criterion's wording, not the code, is the gap.
- cleared: Choosing a format on the phone sends the same event as before: both layouts call the one `move(barChangeOf(route, { format }))` (`apps/web/src/ControlsBar.tsx:380-385`), and `phone-controls-bar.test.ts` pins `video_format_changed` sent once with nothing else.
- cleared: Popups placed under where the bar was: `controlsBarBottom` (`apps/web/src/components/ui/popup-layer.ts:33`) returns 0 for the phone bar, and the two popup probes above held.

## Verdict

One proven break, MEDIUM: the Data through info button loses keyboard focus at every 40rem crossing with `release_phone_controls` on. It blocks the merge. Fix it as above, port the repro into `phone-controls-bar.test.ts` red first, then open the PR.

## Remediation: 2026-12-19

| Finding    | Commit                                                                                                 | Proof                                                                                                                                                                    | Comments added | Verify verdict              |
| ---------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | --------------------------- |
| 1 (MEDIUM) | `176d4056` stillstats#570 pre-PR review 1 finding 1: carry Data through info button focus across 40rem | red->green: `pnpm exec vitest run --config docs/reviews/stillstats-570/repro/vitest.config.ts --root .` and `node docs/reviews/stillstats-570/repro/phone-bar-chrome.ts` | 0              | fixed (proved by execution) |

## Approach decisions

- Focus carry across the 40rem layout swap: `ControlsBar` holds the `ProcessedLine` root ref and restores focus to its button in a layout effect when `phoneBar` flips while focus sat inside the line, mirroring `FormatControl` in `apps/web/src/ControlsBar.tsx`.
