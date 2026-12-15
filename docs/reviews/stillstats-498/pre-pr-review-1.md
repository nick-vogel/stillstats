# Pre-PR review: stillstats#498 The date range picker (adversarial)

**Branch:** `stillstats-498-date-range-picker` vs `origin/main` (merge-base `e86ccdaf` Merge pull request #513 from nick-vogel/stillstats-497-earlier-dates-under-the-switch)
**Reviewed at:** HEAD `52b8199e` (stillstats#498 review pass 1 finding standards 6: update stale comments and drop narrating comments), clean working tree, 17 files total, +1823 / −202
**Reviewed against:** `nick-vogel/stillstats#498`, its parent `nick-vogel/stillstats#493` ("Chosen direction", "Decisions (Nick, 2026-12-14)" with item 3.16 and the 2026-12-15 additions), PR `nick-vogel/stillstats#514`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-15
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

Every browser run used headless Google Chrome 159 over the DevTools Protocol against the repo's stub API (`apps/site/test/screenshot/stub-api.ts`), whose sample channel has data through 13 October 2026, with staging's flag values (`apps/api/flags/staging.json`: production's, with `release_date_range_picker` on). No Safari, Firefox or real phone was run.

| Check                                                                                                                                                                                                                                           | Method                                                                                                                                                                                                                                                                      | Result                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Setup: the build the browser runs served is the head's                                                                                                                                                                                          | `find apps/web/src apps/web/index.html packages/api-types/src -newer apps/web/dist/index.html -type f`                                                                                                                                                                      | passed (no file newer than the build) |
| Setup: the changed web test files and `custom-range-focus.test.ts` on the head, registry defaults                                                                                                                                               | `env -u STILLSTATS_SUITE_FLAGS pnpm exec vitest run apps/web/src/date-range-picker.test.ts apps/web/src/calendar-month-windows.test.ts apps/web/src/card-change.test.ts apps/web/src/video-player.test.ts apps/web/src/app.test.ts apps/web/src/custom-range-focus.test.ts` | passed (6 files, 1297 tests)          |
| Setup: the private-terms check and Biome on this folder                                                                                                                                                                                         | `pnpm check:private` on the tracked tree, this folder's files piped to `node scripts/check-private-terms.mjs --stdin`, `pnpm exec biome check docs/reviews/stillstats-498`                                                                                                  | passed (exit 0, each)                 |
| Attack 1: the closed field's text at 12 window sizes from 1440x900 to 320x568, 9 addresses (row names, windows after publish, custom ranges on the channel, a video and Audience), in en-GB and en-US with the flag on and in en-GB with it off | Chrome, `scrollWidth` against `clientWidth` of the field's text                                                                                                                                                                                                             | **broke** (Issue 1)                   |
| Attack 2: a double press on a row, on Apply and on Close, with the mouse at 1440x900 and by touch at 375x812                                                                                                                                    | Chrome, two presses with no pause                                                                                                                                                                                                                                           | **broke** (Issue 2)                   |
| Attack 3: the keyboard focus ring on the field and 7 stops of the panel, and the contrast of the panel's 6 text styles, light and dark                                                                                                          | Chrome at 1440x900, computed outline, colours composited on a canvas                                                                                                                                                                                                        | held                                  |
| Attack 4: the Calendar's chunk fails to load in the Custom range view                                                                                                                                                                           | Chrome, `Network.setBlockedURLs`, 1440x900 and 375x812                                                                                                                                                                                                                      | held                                  |
| Attack 5: motion not reduced: Escape then Enter with no pause                                                                                                                                                                                   | Chrome at 1440x900 with `prefers-reduced-motion: no-preference`                                                                                                                                                                                                             | held                                  |
| Attack 6: the Custom range view sideways at 640, 660, 700, 760 and 1024 px wide                                                                                                                                                                 | Chrome, panel and Apply against the window's edges                                                                                                                                                                                                                          | held                                  |
| Attack 7: `shortRangeOf` and `recentDatesOf` over 104 locales, 6 range shapes and the 5 rolling rows, and 9 bounds states                                                                                                                       | plain `node` script importing `apps/web/src/date-range-picker.ts`, 1144 checks                                                                                                                                                                                              | held                                  |
| Attack 8: the bounds land while the picker is open, on the main view and on Custom range with one day picked                                                                                                                                    | happy-dom run of App with the summary and video list reads held                                                                                                                                                                                                             | held                                  |
| Attack 9: the screens' choices at their edges: the channel without engaged views on `?window=first28`, and Audience on `lifetime`, `first28`, `last365` and a one-day custom range                                                              | happy-dom run of App, 5 addresses                                                                                                                                                                                                                                           | held                                  |
| Attack 10: bounds at their edges: a channel created after its last processed day, and both first reads failing                                                                                                                                  | happy-dom run of App                                                                                                                                                                                                                                                        | held                                  |
| Attacks cleared by reading, and attacks not run                                                                                                                                                                                                 | see Reviewed and Dismissed                                                                                                                                                                                                                                                  | 8 cleared, 3 not run                  |

**Overall:** The picker's dates, its focus handling when data lands late, its failure path for the Calendar's chunk, its focus rings, its contrast and its narrow desktop layout all held. Two attacks broke. The closed field cuts off an applied custom range at tablet widths and on a 360 px wide phone, where the control it replaces showed the whole range: MEDIUM, a merge blocker. The second press of a double press on a row or on Close lands on the page under the picker, which on a phone opens a video: LOW, a follow-up. Both sit behind `release_date_range_picker`, which is off in production.

## Confirmed Issues

### 1. The closed field cuts off an applied custom range at tablet widths and on a 360 px phone — MEDIUM

- **Location:** `apps/web/src/DateRangePicker.tsx:362`
- **Attribution:** introduced. `git log --oneline --reverse -S'block truncate' e86ccdaf..HEAD -- apps/web/src/DateRangePicker.tsx` gives `bf41d77b` (stillstats#498 The date range picker, with Recent, Custom range and After publish), and the file does not exist at `e86ccdaf`. On the base the applied range has a button of its own with no truncation (`git show e86ccdaf:apps/web/src/ControlsBar.tsx`, lines 278 to 286, `{compactRangeTextOf(applied, new Date().getFullYear())}`), and the repro's flag-off block shows it whole at all 7 of its sizes.
- **Real-world trigger:** A creator on an iPad held upright (768x1024 or 834x1112), in a browser window 640 to 834 px wide, or on a 360 px wide Android phone, applies a custom range that carries its years: one that crosses a year, or ends outside the current year. Every range from December into January does, so each January a "last few weeks" custom range is one. On the 360 px phone, on the channel screen, the cut was measured for a range that also ends on the last processed day, which is where the Calendar's prefill leaves it: without the info button beside it the field has 235 px, and the widest of 144 sampled two-year ranges needs 223 px. MEDIUM: the control this ticket builds hides part of the value the ticket says it shows, on a plain user path, where the control it replaces showed it whole. It holds at the ticket's three named sizes (1440x900, 375x812, 375x667) and at 1440x900 zoomed to 200% (720x450). If Nick rules tablets and 360 px phones out of this ticket, it is a LOW follow-up.

**Evidence**

```tsx
// apps/web/src/DateRangePicker.tsx:354-363
const triggerProps = {
  id: triggerId,
  'data-slot': 'date-range-trigger',
  'aria-label': field.name,
  className: cn(
    'w-full min-w-0 cursor-pointer rounded-field! border border-input [background:transparent] py-[0.6rem] ps-[0.8rem] pe-[2.25rem] text-start font-sans text-base/[1.2] font-normal text-foreground [&:hover]:border-primary',
    open && 'border-primary',
  ),
  children: <span className="block truncate">{field.text}</span>,
}
```

**Failure mode**

The field shares one item of the bar with the processed line, and the item promises the date range only its 12rem basis (`processedTextFitsIn`, `apps/web/src/processed-line-fit.ts:28`, and `.controls-bar-range`, `apps/web/src/app.css:1648`). That was enough for the select, which said "Custom range" while the dates sat in the compact button. The picker puts the dates in the field, and `truncate` ends them with an ellipsis. Output of the repro on the head, for the range 28 December 2025 to 13 October 2026:

```
Flag on, en-GB: the field at /app?window=custom&from=2025-12-28&to=2026-10-13
  1440x900  whole  "28 Dec 2025 to 13 Oct 2026"  room 253 px, needs 253 px
  834x1112  CUT    "28 Dec 2025 to 13 Oct 2026"  room 154 px, needs 207 px
  768x1024  CUT    "28 Dec 2025 to 13 Oct 2026"  room 160 px, needs 207 px
  640x800  CUT    "28 Dec 2025 to 13 Oct 2026"  room 200 px, needs 207 px
  375x812  whole  "28 Dec 2025 to 13 Oct 2026"  room 218 px, needs 218 px
  375x667  whole  "28 Dec 2025 to 13 Oct 2026"  room 218 px, needs 218 px
  360x740  CUT    "28 Dec 2025 to 13 Oct 2026"  room 203 px, needs 207 px

Flag on, en-US: the field at /app?window=custom&from=2025-12-28&to=2026-10-13
  1440x900  whole  "Dec 28, 2025 to Oct 13, 2026"  room 249 px, needs 249 px
  834x1112  CUT    "Dec 28, 2025 to Oct 13, 2026"  room 154 px, needs 215 px
  768x1024  CUT    "Dec 28, 2025 to Oct 13, 2026"  room 156 px, needs 215 px
  640x800  CUT    "Dec 28, 2025 to Oct 13, 2026"  room 200 px, needs 215 px
  375x812  whole  "Dec 28, 2025 to Oct 13, 2026"  room 218 px, needs 218 px
  375x667  whole  "Dec 28, 2025 to Oct 13, 2026"  room 218 px, needs 218 px
  360x740  CUT    "Dec 28, 2025 to Oct 13, 2026"  room 203 px, needs 215 px

Flag off, en-GB: the compact button at /app?window=custom&from=2025-12-28&to=2026-10-13
  1440x900  whole  "28 Dec 2025 to 13 Oct 2026"
  834x1112  whole  "28 Dec 2025 to 13 Oct 2026"
  768x1024  whole  "28 Dec 2025 to 13 Oct 2026"
  640x800  whole  "28 Dec 2025 to 13 Oct 2026"
  375x812  whole  "28 Dec 2025 to 13 Oct 2026"
  375x667  whole  "28 Dec 2025 to 13 Oct 2026"
  360x740  whole  "28 Dec 2025 to 13 Oct 2026"

8 of 14 flag-on loads cut the applied range.
```

At 768x1024 the field has 160 px for a text of 207 px, so the end month and year are behind the ellipsis while "Data through 13 October 2026" shows beside it. At 360x740 in en-US the screenshot read "May 28, 2025 to Oct 13, 2…".

What else the wider run measured, each scoped to what was loaded:

- A range that ends before the last processed day has no info button beside it and so more room. Of the 12 sizes, "1 Nov 2024 to 30 Nov 2025" on the channel was cut at 834x1112 only, in both locales.
- On Audience the cross-year range was cut at 834x1112 (en-GB), and at 834x1112 and 320x568 (en-US). On a video's detail it was cut at 320x568 only.
- At 360x740, an estimate from the text's measured width against the field's 203 px, not from loading each address: of 36 start days in 2025 (days 1, 10 and 28 of each month) for a range ending 13 October 2026, 18 are too wide in en-GB and 25 in en-US. The two starts that were loaded (28 May and 28 September 2025) were cut in both locales.
- "First 365 days after publish" is cut by the field at 834, 768, 640 and 320 px wide. That one is pre-existing: at the same four widths the base's select has 138 to 183 px for a text of 198 px (an estimate from the text's measured width, since a select reports no overflow).
- The spoken name is whole at every size ("Date range, 28 December 2025 to 13 October 2026").

**Recommended fix**

Let the field's text wrap onto a second line where one line does not hold it, as the ticket has the panel's longer dates do.

```diff
--- a/apps/web/src/DateRangePicker.tsx
+++ b/apps/web/src/DateRangePicker.tsx
@@ -359,7 +359,7 @@
       'w-full min-w-0 cursor-pointer rounded-field! border border-input [background:transparent] py-[0.6rem] ps-[0.8rem] pe-[2.25rem] text-start font-sans text-base/[1.2] font-normal text-foreground [&:hover]:border-primary',
       open && 'border-primary',
     ),
-    children: <span className="block truncate">{field.text}</span>,
+    children: <span className="block">{field.text}</span>,
   }
```

This was run in Chrome on the head's build by setting the three properties `truncate` holds (`white-space`, `overflow`, `text-overflow`) to their defaults on the span through its style object, not by editing a tracked file. For the cross-year range at 834, 768, 640, 360 and 320 px wide the text sat on two lines, wholly inside the field and clear of the chevron, the field was 60 px tall in place of 40, the bar 19 or 20 px taller, the info button stayed inside the bar and the page had no sideways scroll. At 1440x900 and 375x812 the field stayed one line and 40 px.

**Remediation brief**

- **Design intent:** The closed field is the only place the bar names the applied range, since the picker removed the compact button (stillstats#498: "The field shows the selection: a row's name, or the dates in the compact form the date button uses today"; stillstats#493, Decisions, item 3.14). So the field shows its whole text at every width the app lays out, and it may grow in height to do it. The bar already wraps and reports its own height to the page (`apps/web/src/bar-height.ts`), so a taller bar needs no other change. Hiding the processed line's text cannot fix this: at 360 px that text is already hidden and the field is still 4 to 12 px short.
- **Full surface:** `apps/web/src/DateRangePicker.tsx:362` alone. The same span shows row names, so "First 365 days after publish" also wraps at 834, 768, 640 and 320 px wide, where the base's select cut it: intended, and measured as two lines there.
- **Must preserve:** The field's text and its `aria-label` (`apps/web/src/date-range-picker.test.ts`, the field assertions, and `apps/web/src/calendar-month-windows.test.ts`). One line and a 40 px field at 1440x900, 375x812 and 375x667, which the repro prints as "whole" before and after. The classes `min-w-0` on the field and its wrappers (`:359`, `:366`, `:370`), which let the bar shrink, and `pe-[2.25rem]`, which keeps the text clear of the chevron. The compact form's wording (`compactRangeTextOf`, `apps/web/src/custom-range.ts:126`), approved word for word.
- **Dropped on purpose:** The single-line height of the field at the widths above, and `truncate`'s guard against one unbroken word wider than the field. The field's text is a row name or two dates joined by " to ", so it always has a space to break at.
- **Do not touch:** `apps/web/src/processed-line-fit.ts` and `.controls-bar-range` (`apps/web/src/app.css:1648`): the 12rem basis is stillstats#385's rule for the processed line and holds for the flag-off select.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-498/repro/field-clips-custom-range.mjs` exits 1 now ("8 of 14 flag-on loads cut the applied range.") and must exit 0. happy-dom lays nothing out, so no vitest test can hold this. The repro needs Google Chrome, at `CHROME_PATH` or its default place on macOS.

### 2. The second press of a double press on a row, on Apply or on Close lands on the page under the picker — LOW

- **Location:** `apps/web/src/DateRangePicker.tsx:164` (`chooseWindow`), `:188` (`applyCustomRange`), `:233` (the Close button)
- **Attribution:** introduced for the rows and Close. `git log --oneline --reverse -S'onClick={() => onSelect(row.value)}' e86ccdaf..HEAD -- apps/web/src/DateRangePicker.tsx` gives `bf41d77b` (stillstats#498 The date range picker, with Recent, Custom range and After publish). On the base a window is chosen in the select's native menu, which no second press passes through. For Apply it is pre-existing, untouched: with the flag off, a double click on Apply in the custom range Popover also left focus on the page's body, where one click returns it to the compact button.
- **Real-world trigger:** A creator who double-clicks by habit, or taps a row twice on a phone. LOW: the range asked for is applied, nothing is lost, and Back undoes the rest. The touch runs are Chrome's phone emulation, not a real phone.

**Evidence**

```tsx
// apps/web/src/DateRangePicker.tsx:164-169
function chooseWindow(window: VideoWindow) {
  const step = windowPickedOf(route, window, bounds)
  setOpenForView(null)
  setDraft(step.draft)
  onMove(step.move)
}
```

**Failure mode**

The panel and the sheet have no closing transition (computed `transition-duration: 0s`), so the first press removes them and the second press, at the same point, lands on whatever the page holds there. Output of the repro on the head:

```
ok     phone 375x812, one tap on Last 7 days
       address /app/?window=last7
WRONG  phone 375x812, the video list under the sheet, double tap on Last 7 days
       address /app/videos/fk000000143?window=last7, wanted /app/?window=last7
WRONG  phone 375x812, the video list under the sheet, double tap on Last 90 days
       address /app/videos/fk000000143?window=last90, wanted /app/?window=last90
WRONG  phone 375x812, the video list under the sheet, double tap on Lifetime
       address /app/videos/fk000000142?window=lifetime, wanted /app/?window=lifetime
WRONG  phone 375x812, the video list under the sheet, double tap on Close
       address /app/videos/fk000000144, wanted /app/
WRONG  desktop 1440x900, double click on Last 24 months
       address /app/?window=last24months&card=engagedViews,views, wanted /app/?window=last24months
```

On the phone the creator asked for a range, or only closed the sheet, and is on a video's page. On desktop the second click pressed the Views card under the panel and changed which cards the chart draws, with a second history entry. In the other desktop runs, each one double click: Last 90 days left focus on the Engaged views card, Close left focus on the Engaged views card, and Apply applied its range once and left focus on the page's body, where the ticket has focus return to the field. A double tap on the sheet's backdrop changed nothing.

**Recommended fix**

After a press closes the picker, ignore the next mouse-made press for a moment. A click made by the keyboard has a `detail` of 0 and passes.

```diff
--- a/apps/web/src/DateRangePicker.tsx
+++ b/apps/web/src/DateRangePicker.tsx
@@ -40,6 +40,23 @@
 function firstListButtonIn(popup: HTMLElement | null): HTMLButtonElement | null {
   return popup?.querySelector<HTMLButtonElement>('[data-slot="picker-list"] button') ?? null
 }
 
+const pressGuardMs = 400
+
+function ignoreNextPress(): void {
+  const until = performance.now() + pressGuardMs
+  const swallow = (event: MouseEvent) => {
+    if (event.detail === 0 || performance.now() >= until) return
+    event.preventDefault()
+    event.stopPropagation()
+  }
+  document.addEventListener('mousedown', swallow, true)
+  document.addEventListener('click', swallow, true)
+  setTimeout(() => {
+    document.removeEventListener('mousedown', swallow, true)
+    document.removeEventListener('click', swallow, true)
+  }, pressGuardMs)
+}
+
 function ChoiceRow({
@@ -164,6 +181,7 @@
   function chooseWindow(window: VideoWindow) {
     const step = windowPickedOf(route, window, bounds)
+    ignoreNextPress()
     setOpenForView(null)
     setDraft(step.draft)
     onMove(step.move)
@@ -191,6 +209,7 @@
       setDraft(step.draft)
       return
     }
+    ignoreNextPress()
     setOpenForView(null)
     setDraft(step.draft)
     onMove(step.move)
@@ -230,7 +249,10 @@
             type="button"
             className="date-picker-icon-button date-picker-close"
             aria-label={pickerText.closeName}
-            onClick={closePicker}
+            onClick={() => {
+              ignoreNextPress()
+              closePicker()
+            }}
           >
```

The same logic was run in Chrome on the head's build as a script added to the page, armed by a mouse-made click on a row or on Apply, not by editing a tracked file. With it: the phone double tap on Last 7 days stayed on `/app/?window=last7` with focus on the field, the desktop double click on Last 24 months ended on `/app/?window=last24months` with focus on the field, a double click on Apply ended with focus on the field, Enter on a row followed at once by Enter on the field still reopened the picker, and a press on the Audience link about 700 ms after a choice still went to Audience. The Close button's arm was not run.

**Remediation brief**

- **Design intent:** A choice is one press with one result: the picker closes, the address changes once and focus returns to the field (stillstats#498, "A row applies at once"), and a dismissal leaves the report alone (stillstats#493, "Dismissing leaves the report alone"). The picker closes with no transition, so the guard cannot lean on a closing animation, which reduced motion would remove anyway. Swallowing `mousedown` as well as `click` is what keeps focus on the field.
- **Full surface:** `apps/web/src/DateRangePicker.tsx:164` (`chooseWindow`, which the Recent rows and the After publish rows both call), `:194` (the success branch of `applyCustomRange`, after the error return at `:192`), `:233` (the Close button's `onClick`). Not `closePicker` itself (`:150`), which Escape and a press outside also reach through `handleOpenChange` (`:156`): a press outside the desktop panel is meant to reach the page.
- **Must preserve:** One address write and one event per choice (`apps/web/src/date-range-picker.test.ts`, the tests that assert the whole `track` call list). Keyboard use: Enter or Space on a row, and Enter on the field straight after. Focus back on the field after a row, Apply and Close. The flag-off Popover in `apps/web/src/ControlsBar.tsx`, which this diff does not touch.
- **The fix's own failure:** A deliberate mouse press anywhere within 400 ms of a choice is ignored once, and the creator presses again. A test that dispatches a click with a `detail` above 0 within 400 ms of a picker choice would see it swallowed: the suites use `element.click()`, whose `detail` is 0, so run `pnpm exec vitest run apps/web/src` after the change and treat any new failure as this.
- **Do not touch:** The select and the custom range Popover with the flag off. The other popups of the app, which were not attacked here.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-498/repro/double-press-reaches-the-page.mjs` exits 1 now ("5 wrong.") and must exit 0. happy-dom removes the row with the panel, so a second `click()` there reaches nothing and no vitest test can hold this. The repro needs Google Chrome, at `CHROME_PATH` or its default place on macOS.

## Reviewed and Dismissed

- held: keyboard focus ring and contrast. Chrome at 1440x900, light and dark: the field and the 7 panel stops reached by Tab each drew a 2 px solid outline, and the lowest contrast of the 6 text styles measured was 4.75 to 1 (the check on the selected row, light).
- held: the Calendar's chunk fails. The first failure reloads the page, as `apps/web/src/chunk-error.ts` does for every chunk. The second shows "This view could not load" inside the panel at 1440x900 and inside the sheet at 375x812, with Back, Close and Reload reached by Tab, and Back returned to the main view with focus on Custom range.
- held: motion not reduced. The panel has no transition to race, and Escape then Enter with no pause left the panel open with focus on the selected row.
- held: Custom range sideways. At 640, 660, 700, 760 and 1024 px wide the two-month view was 570 px wide, inside the window, with Apply inside it and no sideways scroll.
- held: dates across locales. 104 locales, 6 range shapes and the 5 rolling rows gave no empty, repeated or run-together text. Persian and two Chinese locales keep their own joining word, as `longRangeOf` already does. A young channel, a channel created on its last processed day, no creation day, 29 February 2024 and the first week of January each gave the dates `calendarWindowRangeOf` resolves.
- held: bounds landing late. With the picker open before the first answers, the field stayed the same element, the panel stayed open, focus stayed on the same row, and the rows gained their dates and "Data through 12 December 2026". On Custom range a day picked before the bounds landed was kept, with "Pick an end day.".
- held: screens' choices at their edges. Without engaged views, `?window=first28` opened After publish with that one window checked, Back gave both actions, and after Lifetime the After publish action was gone. Audience moved `lifetime` and `first28` to Last 28 days, kept `last365` as its own checked row, and opened a one-day custom range with Custom range pressed.
- held: bounds at their edges. A channel created after its last processed day showed the rows with no dates, and with both first reads failing the picker still opened and a row sent one `video_window_changed` event. On that new channel Apply on an untouched Custom range answers "The end day is before the start day.", which comes from `prefillOf` and `customRangeErrorOf` in `apps/web/src/custom-range.ts`, a file this branch does not change.
- cleared: `apps/web/src/windows.ts:25-27`, `windowOptions` is now built from `windowLabels`, whose 13 keys are all non-numeric strings, so the order is the order written, the base's.
- cleared: `apps/web/src/components/ui/popover.tsx:48`, `collisionAvoidance` is passed as given, and `undefined` from the wrapper's other callers leaves Base UI's default.
- cleared: `apps/web/src/ControlsBar.tsx:84`, the processed line reads the flex basis of the element before it, and the picker's wrapper (`apps/web/src/DateRangePicker.tsx:366`) carries the select's `flex-[1_1_12rem]`.
- cleared: `apps/web/src/route.ts:637-641`, `audienceRouteOf` moves Lifetime and a window after publish to Last 28 days before the picker reads the route, so `initialPickerViewOf` cannot open an empty After publish view on Audience.
- cleared: `apps/web/src/date-range-picker.ts:83-87` against `packages/api-types/src/days.ts:102-109`, the rows' dates and the API's read share `calendarWindowRangeOf`, and differ only for a channel created after its last processed day, where the rows show no dates.
- cleared: `apps/web/src/controls-bar.ts:246`, choosing the row already selected gives no move, so `ControlsBar.tsx:200-204` writes no address and sends no event.
- cleared: `apps/site/test/screenshot/browser-walk.ts`, the repo's walk never sets `release_date_range_picker`, so its select and compact button steps (`:3277`) still run against the flag-off control.
- cleared: two writers, a retry and a partial write. The picker saves nothing: it writes the address and local state only (`DateRangePicker.tsx:106-109`), and `date-range-picker.ts` is pure and synchronous, so these angles have nothing to reach.
- not run: VoiceOver on macOS and iOS (the ticket's fifth criterion). No screen reader can be driven from here.
- not run: Safari, Firefox, and a real iPhone or Android phone. Only headless Chrome was at hand, so the double tap in Issue 2 and the widths in Issue 1 are Chrome's.
- not run: the rows' dates across a year boundary, laid out in a browser. The stub channel's last processed day is a constant in a tracked file, so the plain script gave the strings ("26 Dec 2025 to 1 Jan 2026") and nothing measured their fit in the 352 px panel.

## Verdict

Two proven breaks: one MEDIUM and one LOW.

- **Merge blocker (MEDIUM):** Issue 1, the closed field cuts off an applied custom range at tablet widths and on a 360 px phone.
- **Follow-up (LOW):** Issue 2, the second press of a double press reaches the page under the picker.

## Remediation, 2026-12-15

Scope: finding 1 (MEDIUM) only. Finding 2 (LOW) stays unfixed.

| Finding    | Commit                                                                                               | Proof                                                                                                                                                                                                                                                    | Comments added | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `37f0bc5d` stillstats#498 pre-PR review 1 finding 1: let the closed picker field wrap a custom range | red→green: `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-498/repro/field-clips-custom-range.mjs` (exit 1, 8 of 14 cut -> exit 0, 0 of 14 cut); headless Chrome walk at 1440x900, 375x812, 375x667 held at 1 line and 40 px | 0              | proved by execution |
| 2 (LOW)    | deferred                                                                                             | none                                                                                                                                                                                                                                                     | none           | not worked, LOW     |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Finding 1, closed date range picker field wrapping: dropped `truncate` from the closed field's text span in `apps/web/src/DateRangePicker.tsx` so custom ranges and long row names wrap onto a second line at narrow widths instead of clipping behind an ellipsis, matching how the picker's panel wraps longer dates while keeping `processed-line-fit.ts` and `.controls-bar-range`'s 12rem basis untouched.
