# Pre-PR review: stillstats#499 The picker's year of months and year buttons (adversarial)

**Branch:** `stillstats-499-year-of-months` vs `origin/main` (merge-base `a2800602` Merge pull request #514 from nick-vogel/stillstats-498-date-range-picker)
**Reviewed at:** HEAD `4de15aca` (stillstats#499 review pass 1 finding standards 2: wait for 2025 before the walk presses November), clean working tree, 7 files total, +1571 / −80
**Reviewed against:** `nick-vogel/stillstats#499`, its parent `nick-vogel/stillstats#493` ("Chosen direction", "Date and link behaviour", "Decisions (Nick, 2026-12-14)" including items 3.16 and 3.17), PR `nick-vogel/stillstats#517`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-15
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Every browser run used headless Google Chrome over the DevTools Protocol against the repo's stub API (`apps/site/test/screenshot/stub-api.ts`), whose sample channel runs from 19 August 2024 through 13 October 2026, with staging's flag values (`apps/api/flags/staging.json`: production's, with `release_date_range_picker` on). No Safari, Firefox or real phone was run.

| Check                                                                                                                                                                                                                                                                                              | Method                                                                                                                                                                                                                                                                                 | Result                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Setup: the build the browser runs served is the head's                                                                                                                                                                                                                                             | `find apps/web/src apps/web/index.html packages/api-types/src -newer apps/web/dist/index.html -type f`                                                                                                                                                                                 | passed (no file newer than the build)                          |
| Setup: the changed web test files and adjacent comparison/grouping suites on HEAD, registry defaults                                                                                                                                                                                               | `env -u STILLSTATS_SUITE_FLAGS pnpm exec vitest run apps/web/src/picker-year-of-months.test.ts apps/web/src/date-range-picker.test.ts apps/web/src/controls-bar.test.ts apps/web/src/change-switch-dates.test.ts apps/web/src/card-change.test.ts apps/web/src/chart-grouping.test.ts` | passed (6 files, 585 tests)                                    |
| Setup: the private-terms check and Biome on this folder                                                                                                                                                                                                                                            | `pnpm check:private` on the tracked tree, this folder's files piped to `node scripts/check-private-terms.mjs --stdin`, `pnpm exec biome check docs/reviews/stillstats-499`                                                                                                             | passed (exit 0, each)                                          |
| Attack 1: desktop and phone layout of the wider, taller panel across 25 viewport/screen/locale combinations (1440x900 down to 320x568, `last365`, video detail, Audience, selected Sept, en-GB and en-US)                                                                                          | Chrome, bounding boxes, `scrollWidth` vs `clientWidth`, 4-column alignment and column placement                                                                                                                                                                                        | **broke** (Issue 1)                                            |
| Attack 2: channel bounds arriving after the desktop picker is already open (1440x900 and 680x800, `last28` and pinned `Nov 2025`), when the panel widens from 352 px to 618 px                                                                                                                     | Chrome with held summary and videos fetches                                                                                                                                                                                                                                            | held                                                           |
| Attack 3: dates around leap days (`2024-02-28`, `2024-02-29`, `2000-02`, `2100-02`), year edges (`2026-12-31`, `2027-01-01`, `2027-01-31`, `2027-02-01`), single-day partial months/years, mid-year creation, multi-year/out-of-bounds ranges, and `creationDay === null` browsing past year `100` | plain `node` script importing `apps/web/src/date-range-picker.ts` and `packages/api-types/src/days.ts`                                                                                                                                                                                 | **broke** (Issue 3)                                            |
| Attack 4: `yearOfMonthsOf` and `pickerFieldOf` across 104 BCP 47 locales (four years plus single-day channel)                                                                                                                                                                                      | plain `node` script checking labels, dates, spoken names and key uniqueness                                                                                                                                                                                                            | held                                                           |
| Attack 5: bookmarked month, partial month (`1 to 12 Dec`) and year-to-date links after newer processed days arrive, plus API-refused out-of-bounds month links                                                                                                                                     | happy-dom run of `App` against `fake-api.ts`                                                                                                                                                                                                                                           | held                                                           |
| Attack 6: processed line, Change switch count and earlier dates, `"Too new"` cards, and chart grouping (including saved-preference fallback and restoration) for pinned months, partial months, leap year 2024, `Part of 2022` and a 1-day partial month                                           | happy-dom run of `App` with `release_date_range_picker`, `release_card_comparison` and `release_chart_grouping` on                                                                                                                                                                     | held                                                           |
| Attack 7: bounds updating (`lastProcessedDay` advancing from 12 Dec to 13 Dec) while the picker stays open with keyboard focus on `Dec`, plus bounds landing on a pinned month and `browsedYear` reset on reopen                                                                                   | happy-dom run of `App` with summary fetch held                                                                                                                                                                                                                                         | **broke** (Issue 2)                                            |
| Attack 8: single-check invariant across `shownYear`, `earlierYears` (browsing 2025 -> 2026 -> 2024 with 2025 selected) and Custom range                                                                                                                                                            | happy-dom run of `App`                                                                                                                                                                                                                                                                 | held                                                           |
| Attack 9: keyboard focus rings on all 15 year-of-months Tab stops and text/icon contrast ratios in light and dark mode                                                                                                                                                                             | Chrome at 1440x900, computed outline and canvas-composited luminance ratios                                                                                                                                                                                                            | held                                                           |
| Attack 10: screen-specific contracts across Channel list, Video detail, Audience (`listWindow` preserved, zero tracking events) and `first28` -> Back -> month                                                                                                                                     | happy-dom run of `App`                                                                                                                                                                                                                                                                 | held                                                           |
| Attack 11: production flag values on the picker suites (ticket AC 6)                                                                                                                                                                                                                               | `STILLSTATS_SUITE_FLAGS="$(cat apps/api/flags/production.json)" pnpm exec vitest run apps/web/src/picker-year-of-months.test.ts apps/web/src/date-range-picker.test.ts apps/web/src/change-switch-dates.test.ts`                                                                       | passed (3 files, 55 tests)                                     |
| Attack 12: `720x450` (1440x900 at 200% zoom) height comparison against `$BASE` and live DOM verification of Issue 1's CSS fix across 640 px–1440 px                                                                                                                                                | Chrome, toggling `[data-slot="picker-year"]` and inline styles                                                                                                                                                                                                                         | held (`720x450` pre-existing, untouched; Issue 1 fix verified) |
| Attacks cleared by reading, and attacks not run                                                                                                                                                                                                                                                    | see Reviewed and Dismissed                                                                                                                                                                                                                                                             | 6 cleared, 3 not run                                           |

**Overall:** The year-of-months dates, leap-day and year-edge boundaries, 104-locale formatting, old-link stability when new days arrive, processed line, comparison switch, chart grouping, single-check rule, contrast, focus rings, dynamic bounds arrival and production-flag isolation all held. Three attacks broke, all **LOW** follow-ups with no merge blocker: narrow desktop widths 640–654 px stack or slightly overflow the year column horizontally, a partial month button loses focus if `lastProcessedDay` advances between two in-flight answers while the picker is open, and `creationDay === null` has no floor before year `100` and crashes at year `-1`.

## Confirmed Issues

### 1. The desktop picker stacks vertically at 640 px (40rem) and overflows horizontally from 641 px to 654 px wide — LOW

- **Location:** `apps/web/src/app.css:4550`, `apps/web/src/app.css:4640`, `apps/web/src/app.css:4816`
- **Attribution:** horizontal overflow at 641–654 px is **introduced** (`git log --oneline --reverse -S'calc(50vw - 2.5rem)' a2800602..HEAD -- apps/web/src/app.css` gives `a0aca95c` stillstats#499 The picker's year of months and year buttons; at `a2800602`, `.date-picker-recent` had `min-width: 0` and `.date-picker-year` did not exist). Vertical stacking at exact 640 px is **pre-existing, exposed**: `@media (max-width: 40rem)` already existed at `a2800602:apps/web/src/app.css:4673`, where there was only one column so `flex-direction: column` had no visible column effect; `a0aca95c` added the second column `.date-picker-year` and added it to that media query at `:4822`, exposing the overlap with `twoMonthsQuery = '(min-width: 40rem)'`.
- **Real-world trigger:** A creator viewing the app in a 1280 px laptop window zoomed to 200% (exact 640 px CSS width) or a narrow split-screen browser window 641–654 px wide. LOW: at 640 px every control remains reachable in a 352 px stacked panel, and at 641–654 px the overflow is 1–4.8 px on the right edge of the year column with no label text clipped (`cut: []`); every width from 655 px up (including 720x450, 768x1024, 1440x900) and 639 px down (including 375x812, 375x667, 360x740, 320x568) holds cleanly.

**Evidence**

```css
/* apps/web/src/app.css:4543-4551 */
.date-picker-recent {
  flex: 1 1 18rem;
  display: grid;
  align-content: start;
  gap: 0.375rem;
  min-width: min(18rem, calc(50vw - 2.5rem));
}

/* apps/web/src/app.css:4635-4641 */
.date-picker-year {
  flex: 0 1 17rem;
  display: grid;
  align-content: start;
  gap: 0.5rem;
  min-width: min(17rem, calc(50vw - 2.5rem));
}
```

**Failure mode**

`PopoverContent` (`apps/web/src/components/ui/popover.tsx:53`) caps the panel's outer width at `calc(100vw - 2 * var(--gutter))`, where `--gutter` (`packages/visual-system/src/styles.css:82`) is `clamp(1.25rem, 4vw, 2.5rem)` (`25.64 px` at `641 px`). Subtracting the `2 px` border, `2rem` scroll padding (`32 px`) and `1.5rem` column gap (`24 px`) leaves `100vw - 2 * var(--gutter) - 3.5rem - 2px` (`531.7 px` at `641 px`) for both columns combined. `.date-picker-recent` (`min(18rem, 50vw - 2.5rem)` = `280.5 px`) plus `.date-picker-year` (`272 px`) demands `552.5 px`, overflowing `.date-picker-scroll` horizontally from 641 px through 654 px. At exact 640 px, `matchMedia('(min-width: 40rem)')` renders the desktop `Popover`, while `@media (max-width: 40rem)` also matches and switches `.date-picker-columns` to `flex-direction: column` and `.date-picker-actions-pair` to phone pills. Output of the repro on HEAD:

```
Flag on, en-GB: desktop panel at /app/?window=custom&from=2026-09-01&to=2026-09-30
   640x800  STACKED   panel 352 px, recent 318 px, year 318 px
   641x800  OVERFLOW (593 > 588, +4.8 px)  panel 589.7 px, recent 280.5 px, year 272 px
   645x800  OVERFLOW (595 > 591, +3.1 px)  panel 593.4 px, recent 282.5 px, year 272 px
   650x800  OVERFLOW (597 > 596, +1 px)  panel 598 px, recent 285 px, year 272 px
   655x800  ok        panel 602.6 px, recent 287.5 px, year 272 px
  1440x800  ok        panel 618 px, recent 288 px, year 272 px

Flag on, en-US: desktop panel at /app/?window=custom&from=2026-09-01&to=2026-09-30
   640x800  STACKED   panel 352 px, recent 318 px, year 318 px
   641x800  OVERFLOW (593 > 588, +4.8 px)  panel 589.7 px, recent 280.5 px, year 272 px
   645x800  OVERFLOW (595 > 591, +3.1 px)  panel 593.4 px, recent 282.5 px, year 272 px
   650x800  OVERFLOW (597 > 596, +1 px)  panel 598 px, recent 285 px, year 272 px
   655x800  ok        panel 602.6 px, recent 287.5 px, year 272 px
  1440x800  ok        panel 618 px, recent 288 px, year 272 px

8 of 12 desktop loads failed.
```

**Recommended fix**

Account for `var(--gutter)`, the scroll padding, the column gap and the border in both columns' `min-width`, and narrow the phone-sheet media query to strictly below `40rem` so it matches `twoMonthsQuery = '(min-width: 40rem)'`.

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4547,7 +4547,7 @@
   gap: 0.375rem;
   /* The panel takes its width from its columns' least widths, not their bases, so Recent holds
      room for a row's name and dates on one line beside the year of months, down to 40rem. */
-  min-width: min(18rem, calc(50vw - 2.5rem));
+  min-width: min(18rem, calc(50vw - var(--gutter) - 1.875rem));
 }
 
 .date-picker-section-heading {
@@ -4637,7 +4637,7 @@
   display: grid;
   align-content: start;
   gap: 0.5rem;
-  min-width: min(17rem, calc(50vw - 2.5rem));
+  min-width: min(17rem, calc(50vw - var(--gutter) - 1.875rem));
 }
 
 .date-picker-year-bar {
@@ -4813,7 +4813,7 @@
   font-variant-numeric: tabular-nums;
 }
 
-@media (max-width: 40rem) {
+@media (width < 40rem) {
   .date-picker-columns {
     flex-direction: column;
   }
```

Verified in Chrome on the head's build by setting those properties through element styles on `.date-picker-columns`, `.date-picker-recent` and `.date-picker-year` (no tracked files edited): at 640, 641, 645, 650, 655, 680 and 1440 px in `en-GB` and `en-US` with `Sept` selected, the two columns sat beside each other with `scrollWidth === clientWidth`, `16 px` right padding inside `.date-picker-scroll`, four aligned month columns and zero clipped labels.

**Remediation brief**

- **Design intent:** The desktop picker renders as a two-column anchored `Popover` from `40rem` (`640 px`) up (`twoMonthsQuery` in `apps/web/src/custom-range.ts:50`), and as a stacked `DialogSheet` strictly below `40rem`. Both columns must fit inside `PopoverContent`'s `max-w-[calc(100vw-2*var(--gutter))]` with zero horizontal scroll from `40rem` up, while keeping the full `18rem` + `17rem` (`618 px` panel) at wider viewports (`>= 692 px`).
- **Full surface:** `apps/web/src/app.css:4550`, `:4640` and `:4816`. `twoMonthsQuery` (`apps/web/src/custom-range.ts:50`) stays `(min-width: 40rem)`.
- **Must preserve:** Side-by-side layout at 1440x900, 720x450 and 768x1024 with the same `618 px` panel width (`288 px` Recent + `272 px` year of months); stacked phone sheet with `2.75rem` touch targets and bordered side-by-side actions at `<= 639 px` (375x812, 375x667, 360x740, 320x568); all `browser-walk.ts` stillstats#499 checks.
- **Dropped on purpose:** The `40rem`-exact inclusive match of `@media (max-width: 40rem)` on `.date-picker-*`, which contradicted `min-width: 40rem`.
- **Do not touch:** The other `@media (max-width: 40rem)` rules elsewhere in `apps/web/src/app.css` (lines 1865, 1880, 1941, 3075, 3101), which are unrelated to the picker.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-499/repro/narrow-desktop-overflow.mjs` exits 1 now (`8 of 12 desktop loads failed.`) and must exit 0. Needs Google Chrome at `CHROME_PATH` or its default macOS path.

### 2. A partial month cell loses its element and keyboard focus when `lastProcessedDay` advances while the picker is open — LOW

- **Location:** `apps/web/src/DateRangePicker.tsx:192`
- **Attribution:** **introduced** (`git log --oneline --reverse -S'key={month.name}' a2800602..HEAD -- apps/web/src/DateRangePicker.tsx` gives `a0aca95c` stillstats#499 The picker's year of months and year buttons; `YearOfMonthsSection` does not exist at `a2800602`).
- **Real-world trigger:** A creator opens the picker while two in-flight requests (such as the video list and the channel summary) straddle YouTube's daily rollover, so the first answer delivers `lastProcessedDay: 2026-12-12` and the second delivers `2026-12-13`, while keyboard focus is on the partial current month (`Dec`). LOW: narrow timing window, the picker stays open and one Tab or click recovers.

**Evidence**

```tsx
// apps/web/src/DateRangePicker.tsx:190-198
{shown.months.map((month) => (
  <PeriodButton
    key={month.name}
    period={month}
    kind="month"
    selected={isPeriodSelected(month, route)}
    onSelect={onSelect}
  />
))}
```

**Failure mode**

For a partial month, `month.name` includes the day range (`"1 to 12 December 2026"`). When `lastProcessedDay` changes from `'2026-12-12'` to `'2026-12-13'`, `month.name` changes to `"1 to 13 December 2026"`. Because `key={month.name}` changes, React unmounts the focused `<button>` for December and mounts a new element, dropping `document.activeElement` to `document.body`. Output of the repro on HEAD:

```
FAIL  docs/reviews/stillstats-499/repro/partial-month-focus-drop.test.ts
  AssertionError: expected <button aria-label="1 to 13 December 2026"> to be <button aria-label="1 to 12 December 2026">
```

**Recommended fix**

Key each month cell by its calendar year and month number (`${shown.year}-${index + 1}`), which is stable across bounds updates within the same year.

```diff
--- a/apps/web/src/DateRangePicker.tsx
+++ b/apps/web/src/DateRangePicker.tsx
@@ -187,9 +187,9 @@
         )}
       </div>
       <div className="date-picker-months" data-slot="picker-months">
-        {shown.months.map((month) => (
+        {shown.months.map((month, index) => (
           <PeriodButton
-            key={month.name}
+            key={`${shown.year}-${index + 1}`}
             period={month}
             kind="month"
             selected={isPeriodSelected(month, route)}
```

**Remediation brief**

- **Design intent:** `shown.months` always holds the 12 calendar months of `shown.year` in January–December order (`yearOfMonthsOf` in `apps/web/src/date-range-picker.ts:352`). A bounds update while the picker is open must update the cell's text, `aria-label` and `range` in place without unmounting the focused button, matching how `ChoiceRow` (`DateRangePicker.tsx:424`, keyed by `row.value`) and `earlierYears` (`DateRangePicker.tsx:214`, keyed by `year.label`) already preserve element identity across bounds updates.
- **Full surface:** `apps/web/src/DateRangePicker.tsx:190-192` alone. `shownYear` (`:203`) is a single conditional node without a dynamic key and `earlierYears` (`:214`) is keyed by `year.label` (`String(year)`), so both are already stable across bounds updates.
- **Must preserve:** All existing picker tests (`apps/web/src/picker-year-of-months.test.ts`, `apps/web/src/date-range-picker.test.ts`), unique keys across months and fresh keys when browsing to another year.
- **Do not touch:** `month.name` in `apps/web/src/date-range-picker.ts` (the spoken accessible name is approved in stillstats#493 Decisions item 3.13).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-499/repro/vitest.config.ts --root .` fails now (`1 failed`) and must pass.

### 3. With no creation day, `yearOfMonthsOf` shifts years 0–99 into 1900–1999, emits invalid dates for negative years, and throws `RangeError` at year `-1` — LOW

- **Location:** `apps/web/src/date-range-picker.ts:180`, `:183`, `:206`, `:269`, `:351`, `:361`, `:364`
- **Attribution:** **introduced** (`git log --oneline --reverse -S'export function yearOfMonthsOf' a2800602..HEAD -- apps/web/src/date-range-picker.ts` gives `a0aca95c` stillstats#499 The picker's year of months and year buttons; none of `dayOf`, `monthNameOf`, `monthCellOf` or `yearOfMonthsOf` exist at `a2800602`).
- **Real-world trigger:** No plausible real-world user path: requires a channel with `creationDay: null` and either 2,027 clicks on Previous year or a hand-crafted URL such as `?window=custom&from=0000-01-01&to=0000-12-31` followed by one click on Previous year (which crashes the React tree). Capped at **LOW** per the rubric's no-plausible-user-path rule.

**Evidence**

```ts
// apps/web/src/date-range-picker.ts:349-366
const first = firstYearOf(bounds)
const last = lastYearOf(bounds)
const shown = Math.min(Math.max(year, first ?? year), last)
...
  earlierYears: [shown - 1, shown - 2]
    .map((each) => earlierYearButtonOf(each, bounds, locale))
    .filter((each): each is PickerPeriod => each !== null),
  previous: first === null || shown > first,
```

**Failure mode**

When `creationDay` is `null`, `first` is `null` so `yearOfMonthsOf` leaves `shown`, `earlierYears` and `previous` unbounded below. `Date.UTC(year, ...)` adds 1900 to two-digit years `0..99` (so year `99` speaks `"January 1999"`), `dayOf(-1, 1, 1)` produces `"00-1-01-01"` (not a valid `YYYY-MM-DD` day), and at `year = -1` `shownYearButtonOf` passes `"00-1-01-01T00:00:00Z"` into `Intl.DateTimeFormat.prototype.formatRangeToParts`, throwing `RangeError: Invalid time value`. Output of the repro on HEAD:

```
WRONG  year=99: shown=99 but jan.name="January 1999"
WRONG  year=1: shown=1 but jan.name="January 1901"
WRONG  year=1: invalid range on "-1": {"from":"00-1-01-01","to":"00-1-12-31"}
WRONG  year=0: shown=0 but jan.name="January 1900"
WRONG  year=0: invalid range on "-1": {"from":"00-1-01-01","to":"00-1-12-31"}
WRONG  year=0: invalid range on "-2": {"from":"00-2-01-01","to":"00-2-12-31"}
WRONG  year=-1: threw RangeError: Invalid time value

7 failure(s).
```

**Recommended fix**

Give the open lower bound (`creationDay === null`) a floor of year `100` (the lowest year safe from JavaScript's `Date.UTC(0..99)` 1900 shift and negative ISO years), and omit `earlierYears` below that floor.

```diff
--- a/apps/web/src/date-range-picker.ts
+++ b/apps/web/src/date-range-picker.ts
@@ -331,6 +331,8 @@
   return Number(lastProcessedDay.slice(0, 4))
 }
 
+const earliestOpenYear = 100
+
 /**
  * The year of months for `year` (stillstats#499), kept between the channel's creation year and the
  * year of its last processed day, or null until the bounds give a processed day on or after the
@@ -346,9 +348,9 @@
   locale?: string,
 ): YearOfMonths | null {
   if (!hasDatedChoices(bounds)) return null
-  const first = firstYearOf(bounds)
+  const first = firstYearOf(bounds) ?? earliestOpenYear
   const last = lastYearOf(bounds)
-  const shown = Math.min(Math.max(year, first ?? year), last)
+  const shown = Math.min(Math.max(year, first), last)
   const months = Array.from({ length: 12 }, (_, index) =>
     monthCellOf(shown, index + 1, bounds, locale),
   )
@@ -359,9 +361,10 @@
     months,
     shownYear: coveredByMonth ? null : shownYear,
     earlierYears: [shown - 1, shown - 2]
+      .filter((each) => each >= first)
       .map((each) => earlierYearButtonOf(each, bounds, locale))
       .filter((each): each is PickerPeriod => each !== null),
-    previous: first === null || shown > first,
+    previous: shown > first,
     next: shown < last,
   }
 }
```

**Remediation brief**

- **Design intent:** When Google gives no creation day (`creationDay: null`), browsing earlier years stays open across all real historical years (stillstats#499, "With no creation day, the Calendar's open lower bound applies"), while `yearOfMonthsOf` must never hand `Date.UTC` a two-digit year `0..99` or emit a non-ISO date string. Clamping the open floor to `100` keeps every 3- and 4-digit year open (including `2016` and earlier tested in `picker-year-of-months.test.ts:413-427`) while disabling Previous year at `100` and omitting earlier-year buttons below `100`.
- **Full surface:** `apps/web/src/date-range-picker.ts:334-367` (`yearOfMonthsOf`). `pinnedYearOf` (`:373-379`) already checks `shown?.year === year`, so a crafted URL for year `0..99` cleanly falls back to `lastYearOf(bounds)` and checks Custom range instead of throwing.
- **Must preserve:** `apps/web/src/picker-year-of-months.test.ts` (especially `"with no creation day the earlier years stay open"` at `:413`), and all `creationDay !== null` bounds clipping (when `creationDay` is set, `firstYearOf(bounds)` is used unchanged and `earlierYears` already filters years before `creationDay` via `clippedOf`).
- **Dropped on purpose:** Browsing below year `100` when `creationDay === null`.
- **Do not touch:** `apps/web/src/CustomRangeCalendar.tsx` or `apps/web/src/custom-range.ts` (`monthSpanOf` leaves `start: null` for `react-day-picker`, which enforces its own lower bound).
- **Proof:** `node docs/reviews/stillstats-499/repro/open-lower-bound-crash.mjs` exits 1 now (`7 failure(s).`) and must exit 0.

## Reviewed and Dismissed

- held: bounds arriving after the desktop picker is open (Attack 2). Chrome at 1440x900 (`last28` and pinned `Nov 2025`) and 680x800 (`last28`) with summary and videos fetches held: opening showed the 352 px single-column panel; releasing the fetches mounted `.date-picker-year` cleanly (618 px wide, inside the viewport, `offscreenRight: false`), moved the single check from `Custom range` to `November 2025` on the pinned route and kept the panel open.
- held: leap days, year boundaries, single-day partial periods, mid-year creation, multi-year and out-of-bounds custom ranges (Attack 3, excluding `creationDay === null` below year 100 in Issue 3). `2024-02-29`, `2025-02-28`, `2000-02-29`, `2100-02-28`, partial `1 to 28 February 2024`, `2027-01-01` (`"1"`, `shownYear: null`), `2027-01-31` (`shownYear: null`), `2027-02-01` (`"2027 to date"`, `"1 Jan to 1 Feb"`), `2026-12-31` (`"All of 2026"`), single-day channel (`2026-12-12`), `creationDay: 2022-12-31`, `creationDay: 2026-05-03` (`"Part of 2026"`) and `creationDay: 2024-12-01` all resolved with exact ranges, labels and spoken names.
- held: 104-locale sweep (Attack 4). Across 104 BCP 47 locales, 4 years and a 1-day channel, `yearOfMonthsOf` and `pickerFieldOf` produced no empty strings, no `"Invalid Date"`, 12 unique month names per year and properly replaced range separators (hyphens in `lt-LT`, `ky-KG` and `uz-UZ` are part of each locale's own date format, alongside `" to "`).
- held: old links after new days arrive (Attack 5). In happy-dom, `?window=custom&from=2026-11-01&to=2026-11-30` stayed in November 2026 when `2027-01-15` arrived; `?window=custom&from=2026-12-01&to=2026-12-12` stayed on the 12th when `2026-12-15` arrived, hid the processed line and moved the check to Custom range; `2026-01-01..2026-12-12` moved the check to Custom range after 2026 completed; an API-refused out-of-bounds month link (`400 { error: 'invalid_range' }`) fell back to Last 28 days.
- held: processed line, comparison switch and chart grouping for pinned periods (Attack 6). In happy-dom with `release_date_range_picker`, `release_card_comparison` and `release_chart_grouping` on: November 2026 hid the processed line, showed `"Compare to the previous 30 days"` / `"2 to 31 October 2026"` and fell back from saved Month grouping to Week (then restored Month on `2025`); `1 to 12 December 2026` showed the processed line, `"Compare to the previous 12 days"` / `"19 to 30 November 2026"` and Day-only grouping; leap year `2024` showed `"Compare to the previous 366 days"` / `"31 December 2022 to 31 December 2023"`; `Part of 2022` showed `"Compare to the previous 243 days"` / `"2 September 2021 to 2 May 2022"` with `"Too new"` on every card; and `1 December 2026` used singular `"Compare to the previous day"` / `"30 November 2026"`.
- held: single-check invariant across `earlierYears` (Attack 8). With `2025` selected, reopening checked `"All of 2025"` alone (1 check), Next year to `2026` checked `"2025"` in `earlierYears` alone (1 check) and Previous year to `2024` showed 0 checks (Custom range stayed unchecked).
- held: keyboard focus rings and contrast in light and dark mode (Attack 9). Chrome at 1440x900: all 15 year-of-months Tab stops drew a visible focus outline (`missingRing: 0`), and the lowest measured contrast ratio was `4.72:1` light (`selectedCheck`) and `5.19:1` dark (`selectedCheck`), with all text labels and dates `>= 6.36:1`.
- held: screen contracts and After publish transition (Attack 10). On Audience, choosing a month preserved `listWindow=lifetime` and sent zero `track` events; from `first28`, opening landed in After publish, Back showed the main view with the year of months, and picking November applied and reopened on 2026 with November checked; clicking an already-selected month closed without navigation or events, and `browsedYear` reset on reopen.
- held: production flag values (Attack 11). `picker-year-of-months.test.ts`, `date-range-picker.test.ts` and `change-switch-dates.test.ts` passed (3 files, 55 tests) under `STILLSTATS_SUITE_FLAGS="$(cat apps/api/flags/production.json)"`.
- held: `720x450` (1440x900 at 200% zoom) short scroll box (Attack 12). On `/app/?window=last28`, the trigger sits at `top: 229`, so Base UI opens the panel above it at `220 px` tall (`39 px` scroll box between the `83 px` header and `96 px` actions). Hiding `[data-slot="picker-year"]` gave the exact same `220 px` panel and `39 px` scroll box (`scrollContentH: 285 px` vs `324 px`), confirming this is pre-existing and untouched from stillstats#498 (`a2800602`).
- cleared: `apps/web/src/DateRangePicker.tsx:159-160`, disabled Previous/Next year arrows use `aria-disabled={!enabled}` and guard `onClick` with `enabled ? ... : undefined`, keeping keyboard focus on the arrow at boundary years and ignoring activation.
- cleared: `apps/web/src/DateRangePicker.tsx:327-333`, `choosePeriod` runs `customApplyOf(route, range.from, range.to, bounds)` and returns early on error without closing or navigating, and `ControlsBar.tsx:200-204` skips `navigate` and `track` when `applied` is `null` (already on view).
- cleared: `apps/web/src/date-range-picker.ts:355-360`, `coveredByMonth` omits `shownYear` whenever any month cell covers the same clipped range as the displayed year (covering both January-to-date and single-month young channels).
- cleared: `apps/web/src/ControlsBar.tsx:60-66`, `useChannelBounds` keys stored bounds by `channelId`, returning `null` immediately on channel switch so no bounds carry across channels (also verified in `picker-year-of-months.test.ts:530`).
- cleared: `apps/web/src/DateRangePicker.tsx:195`, `:206`, `:217`, `:370` and `apps/web/src/date-range-picker.ts:395-408`, a custom range that matches any month or year button sets `isCustomRangeSelected` to `false`, so no state can show two checks simultaneously.
- cleared: two writers, retries and partial writes. The year of months writes only the URL route and local component state (`DateRangePicker.tsx:261`, `:332`), and `date-range-picker.ts` is pure and synchronous, so server-side write concurrency angles do not apply.
- not run: VoiceOver on macOS and iOS (epic #493 acceptance check 5). No screen reader can be driven from headless Chrome.
- not run: Safari, Firefox and physical iOS/Android devices. Only headless Google Chrome was run.
- not run: `pnpm test:browser` full end-to-end walk. The standalone Chrome attacks exercised the new picker panel across 25 viewport/screen/locale states and dynamic bounds arrival directly against `apps/web/dist` and `stub-api.ts`.

## Verdict

Three proven breaks, all **LOW** (zero CRITICAL, zero HIGH, zero MEDIUM; **no merge blockers**):

- **Follow-up (LOW):** Issue 1, the desktop picker stacks vertically at 640 px (40rem) and overflows horizontally by 1–4.8 px from 641 px to 654 px wide.
- **Follow-up (LOW):** Issue 2, a partial month cell drops keyboard focus if `lastProcessedDay` advances while the picker stays open.
- **Follow-up (LOW):** Issue 3, with `creationDay === null`, `yearOfMonthsOf` shifts years 0–99 into 1900–1999, emits invalid ISO dates for negative years and throws `RangeError` at year `-1`.
