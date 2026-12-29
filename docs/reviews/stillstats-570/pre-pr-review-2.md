# Pre-PR review: stillstats#570 Phone controls bar (adversarial)

**Branch:** `stillstats-570-phone-controls-bar` vs `origin/main` (merge-base `d191c050946418b7edd5cc440acc74204da200ed`, Merge pull request #580 from nick-vogel/stillstats-569-release-phone-flags)
**Reviewed at:** HEAD `40aa9ff5ce8c1353ca8c0f68e3a1466f057cdfc9` (stillstats#570 pre-PR review 1 closure table), 0 uncommitted changes, 16 files total, +1678 / −120
**Reviewed against:** [stillstats#570](https://github.com/nick-vogel/stillstats/issues/570) and its acceptance criteria, parent [stillstats#568](https://github.com/nick-vogel/stillstats/issues/568) (End state, Decisions 1, 2, 6, 7), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `apps/api/flags/production.json` and `staging.json`
**Date:** 2026-12-19
**Reviewer:** Claude Opus 5.5 (low), adversarial pass

## What was verified and how

| Check                                                                                                               | Method                                                                                                                                                                                                           | Result                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Setup: branch suites                                                                                                | `pnpm exec vitest run apps/web/src/phone-controls-bar.test.ts apps/web/src/heading-hold.test.ts` at HEAD                                                                                                         | 26 of 26 passed                                                                                                         |
| Setup: build                                                                                                        | `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build` at HEAD                                                                                                   | Built; same entry hash (`index-BAF4_kB7.js`) as the existing `apps/web/dist`                                            |
| Setup: real browser regression                                                                                      | Re-ran review 1's `node docs/reviews/stillstats-570/repro/phone-bar-chrome.ts` at HEAD (Change switch, info button and Format focus across 40rem, heading hold, Next page landing, popups topmost, 320 overflow) | All 19 probes held, exit 0                                                                                              |
| 1. Date range and Format share a row at 375 and 360, Last 28 days and 2025, channel and Audience, picker on and off | `node docs/reviews/stillstats-570/repro/phone-bar-chrome-2.ts`, B1: compares the range's and Format's boxes in headless Chrome                                                                                   | **Broke** with `release_date_range_picker` off (6 of 8 picker-off cases); held for all 8 picker-on cases                |
| 2. Data through toggletip open, focus in it, window crosses 40rem                                                   | Same script, B4, flag off as baseline, flag on both directions                                                                                                                                                   | **Broke**: flag on closes the popup and drops focus to `BODY` both ways; flag off keeps the popup open with focus in it |
| 3. Heading rows after narrowing across 40rem while scrolled past the list                                           | Same script, B2                                                                                                                                                                                                  | Held: heading at the window top (0) under the scrolled-away bar                                                         |
| 4. Heading rows after widening across 40rem while scrolled past the list                                            | Same script, B2                                                                                                                                                                                                  | Held: heading at the sticky bar's bottom (180.75)                                                                       |
| 5. Picker sheet from the phone bar at scroll 0 and 40px                                                             | Same script, B3: opens the picker, hit-tests its centre                                                                                                                                                          | Held: opens as `.date-picker-sheet`, inside the window and topmost, both scrolls                                        |
| 6. Import cycle from `popup-layer.ts` and `heading-hold.ts` importing `controls-bar.ts`                             | Read `controls-bar.ts` imports and grepped each for `popup-layer`, `heading-hold`, `components/ui`                                                                                                               | Cleared: no path back                                                                                                   |
| Fix audit, finding 1                                                                                                | Same B1 probe with the recommended rules inserted through the CSSOM                                                                                                                                              | All 16 cases share a row; picker-on boxes unchanged                                                                     |
| Fix audit, finding 2                                                                                                | Read the trigger in Chrome: `aria-controls` names the open popup's id                                                                                                                                            | Recommended fix not executed (it needs a source edit)                                                                   |

**Overall:** Two LOW breaks, no MEDIUM or higher. The picker-off phone bar misses the shared row, which neither production nor staging runs today. The Data through toggletip loses focus when the window crosses 40rem while it is open, the one focus path the branch's carry logic does not reach. Everything else held in real Chrome.

## Confirmed Issues

### 1. With `release_date_range_picker` off, Date range and Format do not share a row on the phone bar — LOW

- **Location:** `apps/web/src/app.css:1774` (`.controls-bar-phone .controls-bar-range, … > * { flex: 1 1 auto }`), `apps/web/src/ControlsBar.tsx:363` (the compact `PopoverTrigger`, a direct bar child between the range and Format)
- **Attribution:** Introduced. The phone layout and its CSS are new in `4d649f16` (stillstats#570 Lay out the phone controls bar behind release_phone_controls); `git show d191c050:apps/web/src/app.css | grep controls-bar-phone` finds nothing.
- **Real-world trigger:** `release_phone_controls` on with `release_date_range_picker` off. Both flags default off (`packages/api-types/src/flags.ts:33,36`) and are independent, but `apps/api/flags/production.json` and `staging.json` both have the picker on. LOW, capped: upgrade to MEDIUM if the picker flag is ever off where the phone flag is on. Check with `cat apps/api/flags/production.json`.

**Evidence**

```css
.controls-bar-phone .controls-bar-range,
.controls-bar-phone .controls-bar-range > * {
  flex: 1 1 auto;
}
```

**Failure mode**. With the picker off, the date range is a native select. Its `auto` basis is the width of its widest option. On the channel screen that option is "First 365 days after publish", so the range takes the whole 301px row at 375 and Format wraps under it (range 228–296, Format 308–377). Audience offers calendar windows only, so Last 28 days fits there. With a custom range (2025), the compact range button follows the range in DOM order, so it takes row 2 and Format drops to row 3, on both screens. Measured in Chrome at 375×812 and 360×640, `node docs/reviews/stillstats-570/repro/phone-bar-chrome-2.ts`, probes "picker off". The ticket's first acceptance criterion names no picker state.

**Recommended fix**

```diff
--- a/apps/web/src/ControlsBar.tsx
+++ b/apps/web/src/ControlsBar.tsx
@@
         <PopoverTrigger
           ref={compact}
           aria-label={compactRangeNameOf(applied)}
-          render={<Button variant="quiet" className="py-[0.6rem]!" />}
+          render={<Button variant="quiet" className="controls-bar-compact py-[0.6rem]!" />}
         >
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@
 .controls-bar-phone .controls-bar-format {
   flex: 0 1 auto;
   min-width: 0;
 }
+
+.controls-bar-phone .controls-bar-range:has(select) {
+  flex-basis: 9rem;
+}
+
+.controls-bar-phone > .controls-bar-compact {
+  order: 1;
+}
 
 .controls-bar-phone > .hinted-switch,
 .controls-bar-phone > .list-switch {
   flex: 1 0 100%;
+  order: 2;
 }
 
 .controls-bar-phone > .processed-line {
   flex: 1 0 100%;
   height: auto;
+  order: 2;
 }
```

**Remediation brief**

- **Design intent:** Below 40rem with the phone flag on, the first row is Date range then Format whenever both fit. A long date (picker on) still takes the row and pushes Format under it. `:has(select)` matches the picker-off range only, so the picker-on trigger keeps its `auto` basis and that wrap. The `order` rules draw the compact range button on its own row after Format. Tab order still follows the DOM (range, compact button, Format). That small difference between drawn order and Tab order is intended, and the comment above the CSS rule should say so. Keeping the trigger in the same Popover avoids moving `FormatControl` to another parent, which would remount it and lose its focus carry across 40rem.
- **Full surface:** `apps/web/src/ControlsBar.tsx:366` (the trigger's `className`), `apps/web/src/app.css:1779-1792` (the new rules beside the phone rules), and the comment at `apps/web/src/app.css:1762` that describes the phone layout.
- **Must preserve:** Picker-on boxes at 375 and 360 (B1 picker-on probes: range 187/172px, Format 102px, one row). The long-date wrap that `browser-walk.ts` checks in the stillstats#570 step at line 9530. The 1440×900 and 720×450 bars unchanged, flag on and off (`browser-walk.ts:9873`). The class has no rule outside `.controls-bar-phone`. Review 1's `phone-bar-chrome.ts` 320-wide overflow probes stay clean.
- **Do not touch:** The Format select's own `flex: 0 1 auto; min-width: 0` (the wrap of a long date depends on it). `FormatControl`'s parent and keys (see Design intent).
- **Proof:** Build as above, then `node docs/reviews/stillstats-570/repro/phone-bar-chrome-2.ts`. Today the "share a row … picker off" probes print `"break":true`. After the fix all 16 B1 probes must print `"break":false`. The same rules inserted through the CSSOM already passed all 16. Add a picker-off case to the stillstats#570 walk step (`phoneBarFlags` at `browser-walk.ts:9524` holds the picker on only), and see it fail before the fix.

### 2. Crossing 40rem with the Data through toggletip open drops focus to the page body — LOW

- **Location:** `apps/web/src/ControlsBar.tsx:287-291`

```ts
  if (wasPhoneBar.current !== phoneBar) {
    const active = document.activeElement
    if (active !== null && (processed.current?.contains(active) ?? false)) {
      refocusProcessed.current = true
    }
  }
```

- **Attribution:** Introduced. With the flag off, `ProcessedLine` stays mounted inside `.controls-bar-range` across 40rem, so the open popup keeps focus (B4 flag-off probe). With the flag on, the line moves between the range (`inlineProcessed`, line 315) and its own bar row (`key="processed"`, line 415), so React remounts it, the Toggletip's Popover unmounts, and focus inside its portaled popup has nowhere to go. The carry logic added in `176d4056` (stillstats#570 pre-PR review 1 finding 1) checks focus inside the line only, and the popup is portaled outside it.
- **Real-world trigger:** On a phone in portrait (375 wide), tap the info button beside Data through. The popup takes focus as it opens (`Toggletip.tsx`, "it takes focus itself as it opens"). Then turn the phone to landscape (812 wide), which crosses 40rem. The same happens when you zoom on a laptop with the popup open. The popup closes and focus, including VoiceOver's, goes to the top of the document. The case is uncommon and recoverable, so LOW.

**Failure mode**. B4 in `node docs/reviews/stillstats-570/repro/phone-bar-chrome-2.ts`. Flag off, 720→375: `popupOpen: true, inPopup: true`. Flag on, 720→375 and 375→720: `popupOpen: false, onInfo: false, active: "BODY"`.

**Recommended fix**

```diff
--- a/apps/web/src/ControlsBar.tsx
+++ b/apps/web/src/ControlsBar.tsx
@@
   if (wasPhoneBar.current !== phoneBar) {
     const active = document.activeElement
-    if (active !== null && (processed.current?.contains(active) ?? false)) {
+    const popupId = processed.current?.querySelector('button')?.getAttribute('aria-controls')
+    const popup = popupId ? document.getElementById(popupId) : null
+    if (
+      active !== null &&
+      ((processed.current?.contains(active) ?? false) || (popup?.contains(active) ?? false))
+    ) {
       refocusProcessed.current = true
     }
   }
```

**Remediation brief**

- **Design intent:** When the bar's layout swaps at 40rem, focus that was on Data through goes back to its info button, whether it was on the button or inside the open toggletip popup. The popup closes because its line remounts. Focus then lands on the button, as the Toggletip promises when its popup closes. Base UI sets `aria-controls` on the open trigger to the popup's id (seen in Chrome: `aria-controls=_r_2i_` with `aria-expanded=true`), so the bar finds the popup without reaching into the Toggletip.
- **Full surface:** `apps/web/src/ControlsBar.tsx:287-291` only. The layout effect at 293-298 already focuses the button after commit.
- **Must preserve:** Focus on the info button across 40rem in both directions (`apps/web/src/phone-controls-bar.test.ts:275`, and review 1's `phone-bar-chrome.ts` info-button probes). No refocus when focus is elsewhere: the Change switch stays focused (`phone-controls-bar.test.ts`, "across a resize at 40rem, Format keeps its value and focus…"). A closed popup has no `aria-controls` target, so it falls back to the line check alone.
- **What the fix does not cover:** If Data through is no longer due after the same render (`showProcessed` false), there is no button to refocus, and focus stays where the browser puts it, as it does today for the button itself. Keeping the popup open across the swap would mean keeping `ProcessedLine` mounted in one place at both widths, which is a larger change of the layout. It is not recommended here.
- **Proof:** Add a happy-dom test beside `phone-controls-bar.test.ts:275`. Open the toggletip at 720×450, check that focus is inside the dialog, cross 40rem both ways (with the 721 step that test already uses), and expect `document.activeElement` to be the info button. Watch it fail before the fix. Then build and run `node docs/reviews/stillstats-570/repro/phone-bar-chrome-2.ts`. Both "flag on" B4 probes must print `"break":false`, with `onInfo: true`.

## Reviewed and Dismissed

- held: heading rows after narrowing across 40rem while scrolled past the list (B2): heading at 0 under the scrolled-away bar.
- held: heading rows after widening across 40rem while scrolled past the list (B2): heading at the sticky bar's bottom, 180.75.
- held: picker opens as its sheet from the phone bar at scroll 0 and 40px (B3): `.date-picker-sheet`, inside the window, topmost.
- held: Date range and Format share a row with the picker on, at 375 and 360, Last 28 days and 2025, channel and Audience (B1, 8 probes).
- held: review 1's Chrome probes re-run at HEAD (switch, info button and Format focus across 40rem, triple resize, heading hold, Next page landing, popups topmost, 320 overflow), `phone-bar-chrome.ts`, exit 0.
- cleared: import cycle. `controls-bar.ts:1-23` imports nothing that reaches `popup-layer.ts` or `heading-hold.ts`.
- cleared: "on … Retention" in the first acceptance criterion. The retention comparison has no controls bar at base or head (`App.tsx:1676` renders `RetentionComparison` with no `ControlsBar`, and its Format sits in `.comparison-controls`). stillstats#568 gives Retention to the second flag.
- cleared: "still sends `control_changed`". That name refers to `controlChangedEvent` (`video-list.ts:1160`), which the bar's `barChangeOf` sends. `phone-controls-bar.test.ts` asserts that `video_format_changed` is sent once and that Audience sends nothing.
- cleared: a JS and CSS mismatch at exactly 640px. The phone layout is driven by the class alone, from the same `twoMonthsQuery` (`custom-range.ts:50`) that sets `wide`. No CSS media query is involved.
- cleared: client settings fail to load. `flagOf` reads absent as off (`App.tsx:675`), so the bar keeps today's layout.
- cleared: a non-portaled popup under the phone bar's `z-index: 0`. Every bar popup goes through `PopoverPrimitive.Portal` (`components/ui/popover.tsx:40`), and review 1's toggletip and popover probes held topmost.
- cleared: render-phase reads of `document.activeElement` under a doubled render. They only set a ref to true, so a second pass is the same.
- cleared: a double submit of a Format choice. It is a navigation to a route, so a repeat is the same route.
- not run: Format's native select open while the phone rotates. Headless Chrome draws no native select menu to hold open.
- not run: the full browser walk (`pnpm test:browser`). Out of budget for this pass. Its stillstats#570 steps hold the picker on only (`browser-walk.ts:9524`), which finding 1 covers.

## Verdict

No break at MEDIUM or higher, so nothing here blocks the merge. Two LOW breaks are follow-ups: 1 (picker-off shared row, capped until the picker flag is off where the phone flag is on) and 2 (focus lost from an open Data through toggletip across 40rem).
