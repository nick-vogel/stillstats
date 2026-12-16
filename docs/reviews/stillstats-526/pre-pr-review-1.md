# Pre-PR review: stillstats#526 Match the date range picker to the direction C prototype (adversarial)

**Branch:** `stillstats-526-picker-matches-prototype` vs `origin/main` (merge-base `0b23cf70` Merge pull request #525 from nick-vogel/stillstats-521-picker-stays-closed)
**Reviewed at:** HEAD `e8c982d6` (stillstats#526 Match the date range picker's proportions to the prototype), clean working tree, 3 files total, +333 / −100 (`apps/site/test/screenshot/browser-walk.ts` +76 / −9, `apps/web/src/DateRangePicker.tsx` +10 / −1, `apps/web/src/app.css` +247 / −90)
**Reviewed against:** `nick-vogel/stillstats#526`, parent `nick-vogel/stillstats#493` ("Chosen direction", "Decisions (Nick, 2026-12-14)"), `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-16
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Layout, focus-ring geometry, contrast, and responsive attacks ran in headless Google Chrome (CDP) against the real built web app served by `apps/site/test/screenshot/stub-api.ts` (with an in-process HTTP proxy to vary `bounds` / `lastProcessedDay` / `creationDay` where needed). Action icon/check mutual exclusion, ARIA attributes, and tracking invariants ran in happy-dom through Vitest. Runs used Node v26.3.0; `package.json` specifies `>=24.22.1 <25`, and pnpm printed an engine warning on each run.

| Check                                                                                                                                                                                                                    | Method                                                                                                   | Result                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Setup: private-terms check on branch commits                                                                                                                                                                             | `node scripts/check-private-terms.mjs --range origin/main..HEAD` and `pnpm check:private`                | exit 0                                                                                                                                     |
| Setup: picker unit suites on HEAD                                                                                                                                                                                        | `pnpm exec vitest run apps/web/src/date-range-picker.test.ts apps/web/src/picker-year-of-months.test.ts` | 2 files passed, 32 tests passed                                                                                                            |
| Setup: web typecheck and repo lint                                                                                                                                                                                       | `pnpm --filter @creator-analytics/web typecheck && pnpm lint`                                            | exit 0 (56 pre-existing Biome warnings in unrelated `docs/reviews/` repros)                                                                |
| Setup / Attack 12: full headless Chrome browser walk on HEAD                                                                                                                                                             | `pnpm test:browser`                                                                                      | passed (271 steps, 0 CSP violations, all `stillstats#526` checks green)                                                                    |
| Attack 1: WCAG 2.1 contrast ratios in light and dark mode on `--bg-end`, selected month fill, selected year outline/tint, Recent rows, and action icons                                                                  | headless Chrome canvas pixel compositing (`oklch` + alpha) at 1440x900                                   | held (all measured pairs 5.03:1 to 11.84:1, above 4.5:1 AA)                                                                                |
| Attack 2: `:focus-visible` ring visibility (`2px` outline + `3px` offset) against every clipping ancestor across `main`, `after-publish`, and `custom` views at 1440x900, 375x812, and 375x667                           | headless Chrome bounding-box audit                                                                       | **broke** (Finding 1: 3px clipped off the top of focus rings in phone `after-publish` and `custom` views)                                  |
| Attack 3: Breakpoint boundary at exact 640px (`40rem`) and narrow desktop 641px–720px                                                                                                                                    | headless Chrome at 639, 640, 641, 680, 720px                                                             | **broke** at exact 640px (Finding 5: desktop Popover gets phone CSS, stacking columns and hiding icons); 641px–720px held                  |
| Attack 4: Phone fixed `2.75rem` row height with cross-year wrapping dates (`lastProcessedDay=2026-01-15`) in `en-GB` and `en-US` at 375px and 320px, plus `window=last365` (7 rows) at 375x812                           | headless Chrome + proxy `bounds` override                                                                | held                                                                                                                                       |
| Attack 5: Selected `Custom range` and `After publish` action buttons on 375px and 320px (width sweep 320px–375px), plus Audience (`showAfterPublish=false`) at 1440x900 and 375x812                                      | headless Chrome `Range` glyph measurement                                                                | **broke** at 320px–357px (Finding 3: selected `Custom range` text paints 6.7px over its chevron at 320px); 375px and Audience held         |
| Attack 6: No dated choices (`creationDay > lastProcessedDay` and `bounds === null`, so `yearOfMonths === null`) and 1-month channel (`shownYear === null`, `earlierYears === []`) at 1440x900                            | headless Chrome + proxy `bounds` override                                                                | **broke** when `yearOfMonths === null` (Finding 2: Recent trapped in left 311px beside a 335px blank right void); 1-month channel held     |
| Attack 7: Partial Dec `"1 to 13"` (`2026-12-13`) and partial Sept `"1 to 13"` (`2026-09-13`) selected at 1440x900, 720x450, 641x900, 375x812, 375x667, 320x568; hover on selected month; cell border gaps                | headless Chrome + proxy `bounds` override + mouse hover                                                  | held                                                                                                                                       |
| Attack 8: `Custom range` and `After publish` sub-views at 1440x900, 720x450, 375x812, 375x667 (header alignment without subtitle, calendar width, Apply reachability)                                                    | headless Chrome                                                                                          | **broke** on header title alignment (Finding 4: title sits 8.5px–11.3px above Back and Close when no subtitle is shown); calendar fit held |
| Attack 9: Flag off (`release_date_range_picker: false`) at 1440x900 light and 375x812 dark                                                                                                                               | headless Chrome                                                                                          | held                                                                                                                                       |
| Attack 10: `DateRangePicker.tsx` action icon / check mutual exclusion, `aria-hidden="true"`, accessible names, and zero spurious `track` calls across rolling, non-pinned custom, pinned month, and after-publish states | Vitest + happy-dom                                                                                       | held                                                                                                                                       |
| Attack 11: Viewport resize across `40rem` (`1440x900` → `375x812` → `1440x900`) while picker is open                                                                                                                     | headless Chrome                                                                                          | held                                                                                                                                       |
| Attacks cleared by reading, and checks not run                                                                                                                                                                           | see Reviewed and Dismissed                                                                               | —                                                                                                                                          |

**Overall:** The core prototype layout holds at the happy-path desktop (1440x900) and phone (375x812, 375x667) states tested by `browser-walk.ts`, contrast passes WCAG AA (5.03:1+) in both light and dark modes, and flag-off behaviour is untouched. However, adversarial execution in headless Chrome proved **five layout/accessibility breaks** in `apps/web/src/app.css` — three **MEDIUM** (phone focus rings clipped by 3px in `After publish` and `Custom range` views; desktop panel half-empty when `yearOfMonths` is absent; selected action labels colliding with their chevrons at 320px–333px) and two **LOW** (header title misaligned 8.5px above Back/Close whenever there is no subtitle; exact 640px viewport applying phone CSS to the desktop Popover). Fix the three MEDIUM breaks before merging.

## Confirmed Issues

### 1. Phone `.date-picker-scroll` clips the top 3px of `:focus-visible` rings in After publish and Custom range views — MEDIUM

- **Location:** `apps/web/src/app.css:4938-4940`
- **Attribution:** introduced. `git log --oneline --reverse -S'padding-block: 0.125rem' 0b23cf70..HEAD -- apps/web/src/app.css` returns `e8c982d6` (`stillstats#526 Match the date range picker's proportions to the prototype`). At `0b23cf70`, `.date-picker-scroll` kept `padding: 0.75rem 1rem` (`12px` top padding) at all widths with no override in `@media (max-width: 40rem)`.
- **Real-world trigger:** Any keyboard, Switch Control, or VoiceOver user on a phone (`< 40rem`, e.g., `375x812` or `375x667`) opens the picker while an After publish window is active (so initial focus lands directly inside `After publish`) or taps `After publish` / `Custom range` and moves focus to `"Publish day"`, `"Previous month"`, or `"Next month"`.

**Evidence** —

```css
/* apps/web/src/app.css:4933-4940 */
@media (max-width: 40rem) {
  .date-picker-header {
    padding-block: 0.6875rem 0.625rem;
  }

  .date-picker-scroll {
    padding-block: 0.125rem 0.625rem;
  }
```
```css
/* packages/visual-system/src/styles.css:230-234 */
:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
  border-radius: 0.25rem;
}
```

**Failure mode** — On phones (`<= 40rem`), `.date-picker-scroll` has `overflow-y: auto` and only `0.125rem` (`2px`) top padding. In `main` view, the non-focusable `<h3>Recent</h3>` sits above the first button, masking the tight padding. In `After publish` (`.date-picker-list`) and `Custom range` (`.date-picker-custom`), interactive buttons sit flush against `.date-picker-scroll`'s top padding edge (`2px` from the scrollport top). Because `:focus-visible` paints a `2px` outline at `outline-offset: 3px` (`5px` outside the button), the scroll container clips `3px` off the top — cutting away the entire top `2px` bar of the focus ring. Proved at both `375x812` and `375x667` on `"Publish day"` (`top: 551` vs scroll `top: 549`), `"Previous month"`, and `"Next month"` (`top: 464.3` vs scroll `top: 462.3`). Directly violates `#526`'s acceptance criterion: _"Focus rings stay visible on the white panel and on a filled selection."_

**Recommended fix** — Add top padding inside the phone media query only to direct children of `.date-picker-scroll` other than `.date-picker-columns`, leaving `main` view's exact `375x812` height (`617px` in `617px`) untouched:

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4937,6 +4937,10 @@
 
   .date-picker-scroll {
     padding-block: 0.125rem 0.625rem;
   }
+
+  .date-picker-scroll > :not(.date-picker-columns) {
+    padding-top: 0.375rem;
+  }
```

**Remediation brief**

- **Design intent:** On phones (`375x812`), `.date-picker-scroll` trims its top padding to `2px` so the `main` view (`Recent` + `Year of months`) fits on one screen without scrolling (`617px` scrollHeight in `617px` clientHeight, zero pixels to spare). Sub-views (`after-publish` and `custom`) are much shorter (~240px and ~417px total sheet height) and place focusable buttons directly at the top of `.date-picker-scroll`, so they need at least `5px` of top clearance (`2px` scroll padding + `6px` child top padding = `8px`) to keep the full `:focus-visible` ring inside the scrollport.
- **Full surface:** `apps/web/src/app.css:4938-4940` (inside the phone media query block). Direct children of `.date-picker-scroll` in `apps/web/src/DateRangePicker.tsx:418-482` are `.date-picker-columns` (`main`), `.date-picker-list` (`after-publish`), and `.date-picker-custom` (`custom`).
- **Must preserve:** `375x812` `main` view must still fit with `scrollHeight <= clientHeight` (pinned by `apps/site/test/screenshot/browser-walk.ts:8497` and guarded inside `01-phone-focus-ring-clip.ts`). Desktop (`1440x900`) `.date-picker-scroll` already has `0.875rem` (`14px`) vertical padding and stays untouched.
- **Do not touch:** Do not increase `.date-picker-scroll`'s own `padding-block-start` globally in the phone media query — `375x812` `main` view has 0px spare vertical headroom (`617px` in `617px`), so adding even 1px to `.date-picker-scroll` breaks `browser-walk.ts:8497`.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-526/repro/01-phone-focus-ring-clip.ts` (currently exits 1 with `375x812` and `375x667` clipping `"Publish day"`, `"Previous month"`, and `"Next month"` by `3px`; must exit 0 after fix).

---

### 2. Desktop panel leaves a 335px blank right half when `yearOfMonths` is absent — MEDIUM

- **Location:** `apps/web/src/app.css:4476`, `:4569-4580`
- **Attribution:** introduced. `git log --oneline --reverse -S'grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr)' 0b23cf70..HEAD -- apps/web/src/app.css` returns `e8c982d6` (`stillstats#526 Match the date range picker's proportions to the prototype`). At `0b23cf70`, `.date-picker-panel` had no fixed `width` and `.date-picker-columns` was `display: flex; gap: 1.5rem;`, so `.date-picker-recent` filled the panel cleanly when `.date-picker-year` was omitted.
- **Real-world trigger:** A newly connected creator whose channel has no processed days yet (`creationDay > lastProcessedDay` or `bounds === null`, explicitly supported by `apps/web/src/date-range-picker.ts:75`, `:254-259`, and `DateRangePicker.tsx:237`), or any desktop user who opens the picker before the initial summary request settles (or after a failed summary request), opens the picker at desktop width (`>= 40rem`, e.g., `1440x900`).

**Evidence** —

```css
/* apps/web/src/app.css:4569-4580 */
.date-picker-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
  min-width: 0;
}

.date-picker-recent {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding-inline-end: 1rem;
}
```

**Failure mode** — When `yearOfMonths` is `null`, `DateRangePicker.tsx:440` renders only `<section className="date-picker-recent">` inside `.date-picker-columns`. Because `.date-picker-panel` is fixed at `42.75rem` (`684px`) and `.date-picker-columns` unconditionally declares two tracks (`1fr` and `1.08fr`), `.date-picker-recent` is confined to `311px` on the left while `335px` of empty white void sits to its right, above a full-width `646px` `.date-picker-actions` footer. Proved in headless Chrome at `1440x900` with `{ lastProcessedDay: '2026-10-13', creationDay: '2026-10-14' }` (`panelWidth: 684, colsWidth: 646, recentWidth: 311, emptyRightPx: 335`).

**Recommended fix** — Collapse `.date-picker-columns` to one full-width column and drop `.date-picker-recent`'s trailing divider padding whenever `.date-picker-year` is not rendered (matching the `:has()` pattern already used across `apps/web/src/app.css:972`, `:1001`, `:1093`, `:3841`):

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4578,6 +4578,14 @@
   min-width: 0;
   padding-inline-end: 1rem;
 }
+
+.date-picker-columns:not(:has(> .date-picker-year)) {
+  grid-template-columns: minmax(0, 1fr);
+}
+
+.date-picker-columns:not(:has(> .date-picker-year)) .date-picker-recent {
+  padding-inline-end: 0;
+}
```

**Remediation brief**

- **Design intent:** On desktop, `.date-picker-panel` holds a stable `42.75rem` width across views (`main`, `after-publish`, `custom`). When `bounds` give dated choices, `.date-picker-columns` splits 1:1.08 between Recent and the year of months with a vertical divider; when `yearOfMonths` is `null`, Recent should span the full column width (just as `After publish`'s `.date-picker-list` does) rather than leaving an empty right half.
- **Full surface:** `apps/web/src/app.css:4569-4580`. `DateRangePicker.tsx:420-448` already renders `.date-picker-year` as a direct child of `.date-picker-columns` only when `yearOfMonths` is non-null.
- **Must preserve:** When `.date-picker-year` IS present (all dated channels), the 1:1.08 desktop split, `padding-inline-end: 1rem`, equal-height Recent rows matching the year column, and phone stacked layout must remain identical (`pnpm test:browser` checks all four sizes).
- **Do not touch:** Do not remove `.date-picker-panel`'s `width: 42.75rem` — that width is part of `#526`'s desktop proportion contract and keeps panel width stable when `bounds` load or when switching to `Custom range` / `After publish`.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-526/repro/02-null-bounds-half-empty-panel.ts` (currently exits 1 with `emptyRightPx: 335`; must exit 0 after fix).

---

### 3. Selected `Custom range` or `After publish` label overflows and paints over its chevron on narrow phone viewports (320px–357px) — MEDIUM

- **Location:** `apps/web/src/app.css:4887-4889`, `:4993-4996`
- **Attribution:** introduced. `git log --oneline --reverse -S'white-space: nowrap' 0b23cf70..HEAD -- apps/web/src/app.css` returns `014935ed` (`stillstats#526 Match the date range picker to the direction C prototype`), which added `.date-picker-actions-pair .date-picker-row-label { white-space: nowrap; }`; `e8c982d6` then removed `gap: 0.375rem` from `@media (max-width: 40rem) .date-picker-actions-pair .date-picker-action`, restoring the inherited `gap: 0.75rem` (`12px`). At `0b23cf70`, action labels had no `white-space: nowrap` and wrapped cleanly instead of colliding with the chevron.
- **Real-world trigger:** A creator on a narrow phone viewport (`320px`–`357px` wide — WCAG 2.1 Reflow width `320px`, iPhone SE 1st gen, or zoomed mobile) opens the picker with a non-pinned custom range active (`?window=custom&from=2026-10-01&to=2026-10-10`) or an After publish window active (after tapping Back to main).

**Evidence** —

```css
/* apps/web/src/app.css:4887-4889 */
.date-picker-actions-pair .date-picker-row-label {
  white-space: nowrap;
}
```
```css
/* apps/web/src/app.css:4993-4996 */
@media (max-width: 40rem) {
  .date-picker-actions-pair .date-picker-action {
    padding-inline: 0.4375rem;
    font-size: 0.9375rem;
  }
```

**Failure mode** — When an action button is selected on phones, `<CheckIcon className="size-4" />` (`16px` + `4px` gap) appears beside the label and the label switches to `font-weight: 600` (`98px` wide for `"Custom range"`). With `white-space: nowrap` and the inherited `0.75rem` (`12px`) flex gap between `.date-picker-row-main` and `.date-picker-action-chevron`, the label's flex box shrinks below `98px` at widths `<= 357px` (`clientWidth: 79, scrollWidth: 98` at `320px`) while the non-wrapping text paints straight across the gap and directly onto the right chevron (`textRect.right: 140.7` vs `chev.left: 134` -> **`6.7px` overlap** at `320px`, **`1.7px` overlap** at `330px`). Selected `"After publish"` also overflows its label box (`labelCut: true`) at `320px`. (`browser-walk.ts` missed this because it only tests `375px` with `window=last28`, where neither action carries a check.)

**Recommended fix** — Inside the phone media query, restore the tighter `0.375rem` action gap and allow `.date-picker-actions-pair .date-picker-row-label` to wrap when space runs out:

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4991,8 +4991,13 @@
   }
 
   .date-picker-actions-pair .date-picker-action {
+    gap: 0.375rem;
     padding-inline: 0.4375rem;
     font-size: 0.9375rem;
   }
+
+  .date-picker-actions-pair .date-picker-row-label {
+    white-space: normal;
+  }
```

**Remediation brief**

- **Design intent:** `Custom range` and `After publish` sit side by side at both desktop and phone widths. At `375px`, even a selected action has `112.5px` of label width (`168.5 - 14 - 16 - 4 - 6 - 16`) for `"Custom range"` (`98px` bold), so `white-space: normal` stays strictly on a single line at `375px` while letting narrower screens (`320px`–`357px`) wrap cleanly onto two lines instead of painting text over the chevron.
- **Full surface:** `apps/web/src/app.css:4993-4996` (inside the phone media query). Desktop (`>= 40rem`) keeps `white-space: nowrap` from `:4887-4889`.
- **Must preserve:** At `375x812` and `375x667`, both actions stay side by side on a single line (unselected and selected), `375x812` `main` view keeps `scrollHeight <= clientHeight`, and desktop (`1440x900`, `720x450`) keeps `white-space: nowrap` and its `1.875rem` gap (`pnpm test:browser`).
- **Do not touch:** Do not remove `.date-picker-check` from selected phone actions — `#526` and the comment at `app.css:4932` require a selected action to keep its check.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-526/repro/03-narrow-phone-selected-action-overlap.ts` (currently exits 1 with `"Custom range"` overlapping its chevron by `6.7px` and both selected labels reporting `labelCut: true` at `320px`; must exit 0 after fix).

---

### 4. Header title sits 8.5px–11.3px above Back and Close buttons whenever `.date-picker-subtitle` is absent — LOW

- **Location:** `apps/web/src/app.css:4513-4550`
- **Attribution:** introduced. `git log --oneline --reverse -S'display: contents' 0b23cf70..HEAD -- apps/web/src/app.css` returns `e8c982d6` (`stillstats#526 Match the date range picker's proportions to the prototype`). At `0b23cf70`, `.date-picker-header-bar` was `display: flex; align-items: center;`, keeping Back, the title, and Close centered on the same horizontal midline whether or not a subtitle rendered.
- **Real-world trigger:** Every user on desktop or phone who opens `"Custom range"` (which never renders `.date-picker-subtitle`, `DateRangePicker.tsx:410-415`), or opens the picker on `main` while `bounds` are `null`.

**Evidence** —

```css
/* apps/web/src/app.css:4527-4549 */
.date-picker-header-bar > .date-picker-icon-button:first-child:not(.date-picker-close) {
  grid-column: 1;
  grid-row: 1 / span 2;
  margin-inline: -0.5625rem 0.3125rem;
}

.date-picker-title {
  grid-column: 2;
  grid-row: 1;
```

**Failure mode** — Back and Close are `44px` tall and span `grid-row: 1 / span 2`, while `.date-picker-title` (`27px` tall) sits only in `grid-row: 1`. When `.date-picker-subtitle` is absent, CSS Grid creates an empty second track to absorb the extra height of the `span 2` buttons, leaving `.date-picker-title` flush toward the top of the header instead of centered with Back and Close. Proved in headless Chrome: in `Custom range` view at `1440x900` and `375x812`, `titleCenterY - closeCenterY = -8.5px` and `titleCenterY - backCenterY = -8.5px` (and `-11.3px` on `main` when `bounds === null`).

**Recommended fix** — Span `.date-picker-title` across both grid rows when `.date-picker-header` has no `.date-picker-subtitle`:

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4542,6 +4542,10 @@
   color: var(--ink);
 }
 
+.date-picker-header:not(:has(.date-picker-subtitle)) .date-picker-title {
+  grid-row: 1 / span 2;
+}
+
 .date-picker-close {
```

**Remediation brief**

- **Design intent:** In `.date-picker-header`, Back and Close span both header rows so they stay vertically centered across title + subtitle when a subtitle is present (`main` with bounds, `after-publish`). When no subtitle is rendered (`custom`, or `main` without bounds), the title should center on that same midline.
- **Full surface:** `apps/web/src/app.css:4533-4544`. All three picker views share `.date-picker-header` (`DateRangePicker.tsx:386-416`).
- **Must preserve:** When `.date-picker-subtitle` IS present (`main` with bounds and `after-publish`), title remains in `grid-row: 1`, subtitle in `grid-row: 2`, and Back/Close centered across both rows (`pnpm test:browser`).
- **Do not touch:** Do not drop `display: contents` on `.date-picker-header-bar` — that is what centers Back and Close vertically across both the title and subtitle lines when a subtitle exists.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-526/repro/04-header-title-alignment-without-subtitle.ts` (currently exits 1 with `-8.5px` offset at `1440x900` and `375x812`; must exit 0 after fix).

---

### 5. Exact 640px (`40rem`) viewport applies phone-sheet CSS to the desktop Popover, stacking columns and hiding desktop action icons — LOW

- **Location:** `apps/web/src/app.css:4933` (paired with `apps/web/src/custom-range.ts:50`)
- **Attribution:** pre-existing, exposed/widened. At `0b23cf70`, `twoMonthsQuery = '(min-width: 40rem)'` (`apps/web/src/custom-range.ts:50`) and `@media (max-width: 40rem)` (`apps/web/src/app.css:4816`) already overlapped at exact `640px` (`40rem`), stacking columns inside the desktop Popover. Commit `e8c982d6` widened the mismatch by adding `.date-picker-action-icon { display: none; }`, `.date-picker-scroll { padding-block: 0.125rem 0.625rem; }`, `.date-picker-recent { border-bottom: 1px solid var(--line); }`, and `.date-picker-recent .date-picker-list { grid-auto-rows: 2.75rem; }` to `@media (max-width: 40rem)`.
- **Real-world trigger:** A desktop user with a browser window or split-screen pane sized to exactly `640px` wide (at default `16px` root font size, `40rem`) opens the picker.

**Evidence** —

```ts
// apps/web/src/custom-range.ts:50
export const twoMonthsQuery = '(min-width: 40rem)'
```
```css
/* apps/web/src/app.css:4933, 5002-5004 */
@media (max-width: 40rem) {
  ...
  .date-picker-action-icon {
    display: none;
  }
}
```

**Failure mode** — At `640px`, `matchMedia('(min-width: 40rem)').matches` is `true`, so `DateRangePicker` mounts the desktop `Popover` (`data-slot="date-range-panel"`). Simultaneously, `@media (max-width: 40rem)` matches, overriding the desktop Popover with phone-sheet CSS: `.date-picker-columns` stacks vertically (`columnsLayout: "stacked"`), both `.date-picker-action-icon` SVGs disappear (`iconsVisible: [false, false]`), and the Popover inherits the phone padding and fixed row heights. At `639px` it renders the phone sheet and at `641px` it renders the desktop panel side by side with icons.

**Recommended fix** — Replace `@media (max-width: 40rem)` with `@media (width < 40rem)` (the exact complement of `(min-width: 40rem)`, matching the repo's existing Media Queries Level 4 range syntax in `apps/site/src/shell.css:151` and `apps/site/src/styles.css:282`):

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4930,7 +4930,7 @@
 
 /* The phone sheet stacks Recent over the year with a line between them, and drops the actions'
    icons, as the prototype's 375 render does; a selected action keeps its check. */
-@media (max-width: 40rem) {
+@media (width < 40rem) {
   .date-picker-header {
```

**Remediation brief**

- **Design intent:** `twoMonthsQuery = '(min-width: 40rem)'` switches `DateRangePicker` between `.date-picker-panel` (`>= 40rem`) and `.date-picker-sheet` (`< 40rem`). The CSS phone rules must apply strictly below `40rem` so there is no 1px width where the desktop Popover receives phone-sheet styles.
- **Full surface:** `apps/web/src/app.css:4933` for the picker. (Other `@media (max-width: 40rem)` blocks elsewhere in `app.css` are unrelated to the picker and out of scope for `#526`.)
- **Must preserve:** Everything at `< 40rem` (`639px`, `375px`, `320px`) continues to match the phone block; everything at `>= 40rem` (`640px`, `641px`, `720px`, `1440px`) renders the desktop panel side by side with its action icons (`pnpm test:browser`).
- **Do not touch:** Do not change `twoMonthsQuery` in `apps/web/src/custom-range.ts:50` — it governs `CustomRangeCalendar`'s 1-vs-2-month switch and matches `DateRangePicker.tsx:233`'s `>= 40rem` contract.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-526/repro/05-exact-40rem-breakpoint-overlap.ts` (currently exits 1 at `640px` with `columnsLayout: "stacked"` and `iconsVisible: [false, false]`; must exit 0 after fix).

## Reviewed and Dismissed

- held: WCAG 2.1 contrast ratios in light and dark mode (Attack 1). Measured via Chrome canvas pixel compositing over `--bg-end` (`oklch(1 0 0)` light, `oklch(0.19 0.032 288)` dark): selected year button `--accent` on `--bg-glow` scored `5.03:1` (light) and `5.38:1` (dark); selected month fill `--on-accent` on `--accent` scored `5.73:1` (light) and `8.33:1` (dark); selected Recent row label/dates scored `11.84:1` / `5.58:1` (light) and `9.23:1` / `5.85:1` (dark); unselected row dates scored `7.15:1` / `9.56:1`; action icons scored `6.44:1` / `8.78:1`. Every pair exceeds 4.5:1 AA.
- held: phone fixed `grid-auto-rows: 2.75rem` with cross-year dates and `last365` (Attack 4). With `lastProcessedDay: '2026-01-15'` (`"19 Dec 2025 to 15 Jan 2026"` in `en-GB`, `"Dec 19, 2025 to Jan 15, 2026"` in `en-US`) and `Last 28 days` selected, dates stayed single-line at `375px` (`18.9px` tall) and wrapped to two lines (`37.8px` tall) at `320px` while still fitting inside the `44px` button with zero overflow and zero overlap with adjacent rows. With `window=last365` (7 Recent rows) at `375x812`, `.date-picker-scroll` scrolled cleanly (`661px` in `618px`) with both actions on screen.
- held: partial December `"1 to 13"` and partial September `"1 to 13"` selected, hover state, and cell border gaps (Attack 7). With `lastProcessedDay: '2026-12-13'` across `1440x900`, `720x450`, `375x812`, and `375x667`, selected Dec kept its `--accent` fill (`oklch(0.49 0.06 308)`) and `--on-accent` ink under hover, `"1 to 13"` did not clip or overflow, all month cells maintained a `7px` horizontal and vertical gap (no touching borders), and `"2026 to date"` kept its dates on the same row. Selected `"Sept"` `"1 to 13"` also fit without clipping at `641x900`, `375x812`, and `320x568`.
- held: flag off (`release_date_range_picker: false`) (Attack 9). At `1440x900` light and `375x812` dark, the native `<select>` rendered (`selectValue: "last28"`) with no `[data-slot="date-range-trigger"]` and no `.date-picker-*` rules mounted.
- held: `DateRangePicker.tsx` action icon/check mutual exclusion, ARIA, and tracking (Attack 10). In Vitest/happy-dom across rolling (`last28`), non-pinned custom (`2026-10-01..2026-10-10`), pinned month (`2026-09-01..2026-09-30`), and after-publish (`first7` → Back), each action rendered either its `aria-hidden="true"` icon or its check SVG (never both), preserved exact accessible names `"Custom range"` and `"After publish"`, and triggered zero `track` calls on open or view switch.
- held: viewport resize across `40rem` while picker is open (Attack 11). Shrinking `1440x900` → `375x812` swapped cleanly from `[data-slot="date-range-panel"]` to `[data-slot="date-range-sheet"]` with its modal backdrop, and growing back to `1440x900` restored the desktop Popover with the dialog backdrop removed.
- held: `pnpm test:browser` full walk on HEAD (Attack 12). All 271 steps passed with 0 CSP violations, including the updated `#526` checks at `1440x900`, `375x812`, `375x667`, and `720x450`.
- cleared: `apps/web/src/DateRangePicker.tsx:504-506`, `:525-527`, copy and date arithmetic (`#493` Decisions 1–3). The branch adds two `aria-hidden="true"` icons and touches no copy strings, accessible names, or date calculations.
- cleared: `apps/web/src/DateRangePicker.tsx:504-506`, `:525-527`, concurrency / double-submit / failure paths / partial writes. The TSX diff is pure conditional icon rendering with no state writes, network requests, or event handlers added or altered.
- cleared: `apps/web/src/app.css:4467-4489`, cascade order of `--bg-end`, sheet height, and radius. `app.css` is unlayered while Tailwind utilities (`bg-background`, `max-h-[85dvh]`, `rounded-t-[1.25rem]`) sit in `@layer utilities` (`apps/web/src/app.css:5-7`), so unlayered `.date-picker-panel` and `.date-picker-sheet` rules reliably outrank the utility classes in both `PopoverContent` and `DialogSheet`.
- cleared: `apps/web/src/app.css:4660-4674`, Recent row flush alignment and equal height. `.date-picker-recent .date-picker-check:empty` uses `width: 0; margin-inline-end: -0.4375rem;` (cancelling `.date-picker-row-main`'s `0.4375rem` gap while preserving the `1rem` height) and logical properties (`margin-inline-end`, `padding-inline`) so RTL and LTR behave symmetrically.
- not run: visual pixel comparison against the direction C prototype renders. The prototype lives outside the repository on Nick's Mac (`stillstats#526`), so proportion and aesthetic fidelity to those mock-ups remain Nick's screenshot review.
- not run: Safari, Firefox, and iOS real-device rendering (including `env(safe-area-inset-bottom)`). Only headless Google Chrome on macOS was driven here.
- not run: VoiceOver on macOS and iOS (`#493` acceptance check 5). No screen reader can be driven from this environment.

## Verdict

**Not ready to merge as-is:** 0 CRITICAL, 0 HIGH, **3 MEDIUM** (merge blockers: Findings 1, 2, 3), **2 LOW** (follow-ups: Findings 4, 5). Remediate Findings 1–3 (and optionally Findings 4–5, which are each 1–3 lines in the same stylesheet) before merging PR #526.

## Remediation, 2026-12-16

Scope: findings 1 to 3 (MEDIUM). Findings 4 and 5 (LOW) stay unfixed. Each fix was checked against the approved layouts: every picker box in the eight approved states (1440x900 and 375x812, light and dark, a pinned month and Last 28 days selected) measures the same to 0.01px before and after, and the 375x812 main sheet still fits with no scroll.

| Finding    | Commit                                                                                                                                     | Proof                                                                                                                                                                                                                                                           | Comments added                                      | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `d8b46bd7` stillstats#526 pre-PR review 1 finding 1: Keep focus rings whole in the phone sheet's After publish and Custom range views      | red→green: `pnpm test:browser`, step "After publish and Custom range show whole focus rings" at 375x812 and 375x667 ("Publish day" ring 3px past the scroll box -> passes); `node docs/reviews/stillstats-526/repro/01-phone-focus-ring-clip.ts` exits 0        | 0 in CSS; 1 walk step header, the file's convention | proved by execution |
| 2 (MEDIUM) | `220361e4` stillstats#526 pre-PR review 1 finding 2: Let Recent fill the desktop panel when there is no year of months                     | red→green: `pnpm test:browser`, step "Recent alone fills the desktop panel" with the summary and video list held (last row right 594.6px against 946px -> passes); `node docs/reviews/stillstats-526/repro/02-null-bounds-half-empty-panel.ts` exits 0          | 0 in CSS; 1 walk step header                        | proved by execution |
| 3 (MEDIUM) | `50c67e3b` stillstats#526 pre-PR review 1 finding 3: Wrap a selected action's name on narrow phones instead of running it onto its chevron | red→green: `pnpm test:browser`, step "a selected action keeps its name clear of its chevron at 320x568" (selected Custom range cut and onto its chevron -> passes); `node docs/reviews/stillstats-526/repro/03-narrow-phone-selected-action-overlap.ts` exits 0 | 0 in CSS; 1 walk step header                        | proved by execution |
| 4 (LOW)    | deferred                                                                                                                                   | none                                                                                                                                                                                                                                                            | none                                                | not worked, LOW     |
| 5 (LOW)    | deferred                                                                                                                                   | none                                                                                                                                                                                                                                                            | none                                                | not worked, LOW     |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Finding 1, phone focus rings at the scroll box's top: top padding on the scroll box's first child in the phone block, `.date-picker-scroll > :not(.date-picker-columns)`, so the main sheet's exact 375x812 height is untouched; the scroll box's own padding stays 2px.
- Finding 2, Recent with no year of months: `.date-picker-columns:not(:has(> .date-picker-year))` takes one track and drops Recent's divider padding, the stylesheet's existing `:has()` shape; the panel's fixed 42.75rem width stays.
- Finding 3, selected action names at 320px: the pair's names may wrap inside the phone block only, and the action's gap returns to 0.375rem there; desktop keeps `white-space: nowrap`.
- The browser walk proves each one in real layout: the no-bounds state is reached by holding the summary and video list reads with `Fetch.enable`, the walk's existing held-read pattern, since both reads hand the bar its bounds.
