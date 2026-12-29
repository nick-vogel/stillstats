# Pre-PR review: stillstats#572 On a phone, the chart's controls open in a Chart options sheet (adversarial)

**Branch:** `stillstats-572-chart-options-sheet` vs `origin/main` (merge-base `5a310810`, Merge pull request #585 from nick-vogel/stillstats-571-phone-chart-first)  
**Reviewed at:** HEAD `e116b82937c481238505d144870dde111f1b7795` (stillstats#572 code review pass 2 (Codex re-check): finding 3 closed, nothing new), 0 modified and 0 untracked files at start, 16 files total, +1528 / −18  
**Reviewed against:** stillstats#572, parent stillstats#568, `docs/research/filters-and-controls.md` ("C. Chart first", "On a phone or at 200% zoom", "What the three directions share"), and repository rules (`.claude/rules/`).  
**Date:** 2026-12-19  
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                | Method                                                                                                                                                                                                                                                                                                | Result                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout, scope and private terms                                                                                    | Verified `origin` (`nick-vogel/stillstats`), read `git diff 5a310810 -- ':!docs/reviews/'`, traced callers with `git grep`, ran `pnpm check:private --range 5a310810ef06d9cdc012679094c7974cb646a501..HEAD`.                                                                                          | Clean start; private-terms check passed.                                                                                                    |
| Branch unit suites at HEAD                                                                                           | Ran `pnpm --filter @creator-analytics/web exec vitest run src/chart-options.test.ts src/phone-chart-options.test.ts src/placeholder.test.ts src/phone-chart-first.test.ts`.                                                                                                                           | 87 passed across 4 files.                                                                                                                   |
| 1. `OptionsSheet` `"Group by"` fit and touch targets at 320px and 375px                                              | Opened Chart options in headless Chrome against `apps/web/dist` at `320×568` and `375×812` on `/app/?window=last365&group=quarter`, measuring `[data-slot="radio-group"]`, each `[role="radio"]`, toggles, modes, Close, and Done; compared with `release_phone_controls: false`.                     | Broke, finding 1 (`Quarter` overflows right border by 4.7px at 320px; radio segments are 38.4px tall).                                      |
| 2. `OptionsSheetButton` icon sizing under `"<Period> · Running total"`                                               | Measured `<SlidersHorizontalIcon>` and button boxes in headless Chrome at `375×812` and `320×568` for `Weekly · Running total`, `Monthly · Running total`, and `Quarterly · Running total`.                                                                                                           | Broke, finding 2 (SVG squishes from `16×16px` to `9.4–10.1×16px`).                                                                          |
| 3. `MetricCharts` transient empty-days unmount of `OptionsSheet`                                                     | Mounted `MetricCharts` (`phone={true}`) in happy-dom, opened Chart options, updated `days` to `[]` (hitting `if (!charts                                                                                                                                                                              |                                                                                                                                             | !first) return null`), then restored `days` on the same instance. | Broke, finding 3 (sheet spontaneously reopens; LOW, no user path in `<App>`). |
| 4. `MetricCharts` with `phone={true}` and zero applicable controls                                                   | Mounted `MetricCharts` (`phone={true}`, `choice={undefined}`, `grouped={false}`, `shown={['rpm']}`) in happy-dom and opened the rendered `"Chart options, Daily"` button.                                                                                                                             | Broke, finding 4 (renders button opening an empty sheet body; LOW, no user path in `<App>`).                                                |
| 5. Long chart headings and info-button heading at 320px                                                              | Measured `Engaged views and views`, `Impressions click-through rate`, `Impressions click-through rate by quarter` (custom CTR-first layout), `Average view duration`, `Net subscribers` with `format=video` (`Toggletip` info button), `Estimated revenue`, and `VideoDetail` at `320×568` in Chrome. | Held (no heading/button overlap, no info-button overlap, no horizontal document overflow).                                                  |
| 6. `OptionsSheet` keyboard/short-viewport clearance and Shift+Tab trap                                               | Resized open sheet to `320×260` in Chrome to simulate an on-screen keyboard and sent real `Shift+Tab` keystrokes inside the open sheet.                                                                                                                                                               | Held (title, Close, and Done stay inside `[0, 260]` while body scrolls; `Shift+Tab` wraps inside sheet from first toggle -> Close -> Done). |
| 7. `375×812` first-screen plot visibility under variants                                                             | Loaded `2025`, `Last 28 days`, `2025` + `Quarterly · Running total`, and `2025` + `format=video` at `375×812` (`scrollY = 0`) in Chrome.                                                                                                                                                              | Held (plot top at 721.7–756.1px, inside 812px).                                                                                             |
| 8. Resize across 40rem while sheet is open                                                                           | Opened sheet on phone and resized to `1440×900` (and back to `375×812`) in both happy-dom and real Chrome; checked scroll lock, `inert`, `aria-hidden`, scrollability, and reopen.                                                                                                                    | Held (sheet closes, page remains scrollable with no stale `inert`/`aria-hidden`, stays closed on resize back, reopens cleanly).             |
| 9. Chart-first reorder on turning off the only chart inside the sheet                                                | On channel screen at `375×812` with default `chartChoice` (`engagedViews`), turned off `Engaged views and views` inside the sheet (collapsing chart-first order to saved order), then dismissed with Done.                                                                                            | Held (sheet stays open with focus on pressed toggle; Done returns focus to the moved Chart options button).                                 |
| 10. Fallback chart (`aria-disabled`) on `VideoDetail` inside the sheet                                               | Loaded `VideoDetail` on phone with channel-only `chartChoice: ['views']` (`engagedViews` fallback `aria-disabled="true"`), pressed fallback then `Watch hours`.                                                                                                                                       | Held (fallback press sends nothing and leaves sheet open; `Watch hours` adds chart and clears fallback).                                    |
| 11. Failed preference save and idempotent double-click inside sheet                                                  | Failed `PATCH /api/preferences` while sheet was open, and clicked already-selected `Daily` mode in happy-dom.                                                                                                                                                                                         | Held (idempotent press sends 0 events; failed save keeps sheet open and usable).                                                            |
| 12. `VideoDetail` parity (`>= 40rem` / flag off) and `OptionsSheet` `tabbable` against Base UI `Select` & `Checkbox` | Tested `VideoDetail` at `1440×900` (flag on), `720×450` (flag on), `375×812` (flag off); tested `OptionsSheet` `focusOnOpen` with Base UI `Select` and disabled-then-enabled `Checkbox`.                                                                                                              | Held (`VideoDetail` keeps inline controls; `Select` and `Checkbox` focus visible tabbable controls, never hidden inputs).                   |

**Overall:** The sheet lifecycle, focus trap, focus return across chart-first reordering, resize cleanup, desktop/flag-off parity, and 375×812 first-screen plot placement all hold under execution. Two MEDIUM visual/layout breaks on real phone paths were proved in headless Chrome: inside `OptionsSheet` at 320px wide, `"Group by"` overflows its bordered container by 4.7px and its segments are 38.4px tall (below the 44px touch target); and `OptionsSheetButton` squishes its slider icon from 16×16px to 9.4–10.1×16px on every `"<Period> · Running total"` label across all phone widths. Two LOW component-level `MetricCharts` edge cases have no user path in `<App>` today and can follow up separately.

## Confirmed Issues

### 1. Inside `OptionsSheet` at 320px wide, `"Group by"` overflows its bordered box by 4.7px and its segments are 38.4px tall — MEDIUM

- **Location:** `apps/web/src/app.css:3835-3840` (styling `.options-sheet` controls; interacts with `apps/web/src/components/ui/radio-group.tsx:18-20`).
- **Attribution:** Introduced. `git show 5a310810:apps/web/src/app.css | grep -n options-sheet` returns no match; `.options-sheet` and its control rules were added in `37c433ab` (`stillstats#572 On a phone, the chart's controls open in a Chart options sheet`). At `320×568` with `release_phone_controls: false`, the toolbar's `[data-slot="radio-group"]` expands to `293.7px` so `Quarter` sits inside its border (`quarterRight: 312.7 <= rgRight: 313.7`), whereas inside `.options-sheet-body`'s `288px` grid track (`320px − 2×16px`), `Quarter` overflows the right border by `4.7px`.
- **Real-world trigger:** Any creator on a 320px-wide phone (e.g., iPhone SE, explicitly tested in #572's acceptance criteria) who opens Chart options on the channel screen for any date range of 180+ days (such as 2025 or Last 365 days), where all four `"Group by"` options (`Day`, `Week`, `Month`, `Quarter`) render.

**Evidence**

```css
.options-sheet .chart-toggles .button,
.options-sheet .metric-charts-modes .button {
  min-height: 2.75rem;
  padding: 0.5rem 1rem;
  font-size: 0.9375rem;
}
```

```tsx
const radioGroupClasses = 'flex rounded-field border border-input'
const radioGroupItemClasses =
  'relative flex-auto cursor-pointer rounded-none! px-[0.9rem] py-[0.6rem] text-center font-sans text-base/[1.2] font-normal whitespace-nowrap text-muted-foreground not-first:border-s not-first:border-input first-of-type:rounded-s-[0.7rem]! last-of-type:rounded-e-[0.7rem]! data-checked:bg-primary data-checked:text-primary-foreground [&:hover:not([data-checked])]:text-foreground'
```

**Failure mode**

At `320×568` with `window=last365&group=quarter`, `.options-sheet-body` has `padding: 1rem 1rem`, constraining `[data-slot="radio-group"]` to `288px` outer width (`286px` inner `clientWidth`, `left: 16`, `right: 304`). Because each `[data-slot="radio-group-item"]` keeps `px-[0.9rem]` (`14.4px` per side, `115.2px` total horizontal padding across four segments) and `whitespace-nowrap`, the four segments sum to `292px` (`scrollWidth: 292 > clientWidth: 286`). `Quarter` extends to `right: 308.7px`, protruding `4.7px` past `[data-slot="radio-group"]`'s right border into the sheet's right gutter; when `Quarter` is selected, its filled accent background breaks outside the rounded border. Additionally, `.options-sheet` sets `min-height: 2.75rem` (44px) on `.chart-toggles .button`, `.metric-charts-modes .button`, `.options-sheet-close`, and `.options-sheet-done`, but omits `[data-slot="radio-group-item"]`, leaving all four radio segments at `38.4px` tall instead of the 44px touch target promised by `docs/research/filters-and-controls.md` ("What the three directions share").

**Recommended fix**

Add an `.options-sheet [data-slot="radio-group-item"]` rule in `apps/web/src/app.css` alongside the other sheet control sizing rules so segmented controls inside any options sheet use `min-height: 2.75rem`, centre their labels vertically, and tighten inline padding to `0.5rem` (verified in Chrome at `320×568`: `scrollWidth: 286 === clientWidth: 286`, `Quarter` `right: 303 <= rgRight: 304`, every segment `height: 44px`).

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -3837,6 +3837,14 @@
   min-height: 2.75rem;
   padding: 0.5rem 1rem;
   font-size: 0.9375rem;
 }
+
+.options-sheet [data-slot="radio-group-item"] {
+  display: inline-flex;
+  align-items: center;
+  justify-content: center;
+  min-height: 2.75rem;
+  padding-inline: 0.5rem;
+}
 
 .options-sheet-footer {
```

**Remediation brief**

- **Design intent:** `.options-sheet` is the shared phone bottom sheet for Chart options and the upcoming video-list Filters and Columns sheets. Because its portal renders outside `.app` and sits inside a 320px-capable phone viewport with `1rem` horizontal inset, `app.css` sizes every interactive control inside `.options-sheet` to a 44px (`2.75rem`) touch target and ensures controls fit the `288px` inner width at `320px` without overflowing their own borders. Keeping this override scoped under `.options-sheet` leaves desktop/toolbar `SegmentedControl` and `SegmentedControlPlace` unchanged so placeholder-vs-landed parity on desktop and flag-off views is preserved.
- **Full surface:**
  - `apps/web/src/app.css:3835-3841` (add `.options-sheet [data-slot="radio-group-item"]` rule; unlayered CSS outranks Tailwind `@layer utilities` `px-[0.9rem]`/`py-[0.6rem]` from `apps/web/src/components/ui/radio-group.tsx:20`).
  - `apps/site/test/screenshot/browser-walk.ts:12780-12825` (extend the #572 sheet walk at 320px to assert `[data-slot="radio-group"]` does not overflow and segments are `>= 44px` tall).
- **Must preserve:**
  - Desktop and flag-off `SegmentedControl` (`apps/web/src/components/ui/radio-group.tsx:18-20`) and `SegmentedControlPlace` (`apps/web/src/SegmentedControl.tsx:60-81`) dimensions must remain untouched so existing placeholder-vs-landed height checks in `apps/site/test/screenshot/browser-walk.ts` (toolbar and Format segments) keep matching.
  - `first-of-type:rounded-s-[0.7rem]!`, `last-of-type:rounded-e-[0.7rem]!`, `not-first:border-s`, `data-checked:bg-primary`, and `:focus-visible` outlines on `[data-slot="radio-group-item"]` must remain intact.
  - `pnpm --filter @creator-analytics/web exec vitest run src/phone-chart-options.test.ts src/placeholder.test.ts` and `pnpm test:browser`.
- **Do not touch:** Do not alter `radioGroupItemClasses` globally in `apps/web/src/components/ui/radio-group.tsx` (that would shift toolbar and Format segment geometry across desktop and placeholder parity checks).
- **Proof:** Rebuild `@creator-analytics/web` (`pnpm --filter @creator-analytics/web build`), then run `node docs/reviews/stillstats-572/repro/repro-browser.ts groupby` from the repo root. Fails on HEAD (`Quarter right 308.7 exceeds radio group right 304 (scrollWidth 292 > clientWidth 286)` and `radio segment height is 38.4px, expected >= 44px`); must exit 0 with `PASS` after the fix.

### 2. `OptionsSheetButton` squishes its slider icon from 16×16px down to 9.4–10.1×16px whenever both grouping and Running total apply — MEDIUM

- **Location:** `apps/web/src/OptionsSheet.tsx:54` (`<SlidersHorizontalIcon className="size-4" aria-hidden="true" />`), constrained by `apps/web/src/app.css:3740-3748` (`.app .options-sheet-button`).
- **Attribution:** Introduced. `git show 5a310810:apps/web/src/OptionsSheet.tsx` fails (file added in `37c433ab`, `stillstats#572 On a phone, the chart's controls open in a Chart options sheet`); `max-width: 8.75rem` was added in `b5f2864d` (`stillstats#572 code review pass 1 finding 3: the button's longest name never runs into a long heading`).
- **Real-world trigger:** Any creator on any phone width (`< 40rem`, including `375×812` and `320×568`) viewing the channel screen on a 14+ day range who selects `Week`, `Month`, or `Quarter` together with `Running total` in Chart options — one of the primary states called out in #572 (`"Quarterly · Running total"`).

**Evidence**

```tsx
      onClick={() => sheet.setOpen(true)}
    >
      <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
      <span>{text}</span>
    </button>
```

```css
.app .options-sheet-button {
  flex: none;
  max-width: 8.75rem;
  min-height: 2.75rem;
  padding: 0.375rem 0.625rem;
  font-size: 0.9375rem;
  line-height: 1;
  text-align: start;
}
```

**Failure mode**

`.button` (`packages/visual-system/src/styles.css:265-269`) is `display: inline-flex; gap: 0.5rem`. Unlike `<Button>` (`apps/web/src/components/ui/button.tsx:8`, which sets `[&_svg]:shrink-0`) and `SelectTrigger` (`apps/web/src/components/ui/select.tsx:25`, which sets `shrink-0`), `OptionsSheetButton` renders a raw `<button>` whose `<SlidersHorizontalIcon className="size-4" />` keeps the default `flex-shrink: 1`. When the label is `"Weekly · Running total"`, `"Monthly · Running total"`, or `"Quarterly · Running total"`, the button hits `max-width: 8.75rem` (`140px`) and flex-shrink compresses the SVG horizontally while keeping its `16px` height: in headless Chrome at `375×812` and `320×568`, the icon renders at `10.1×16px` (`Weekly · Running total`), `9.9×16px` (`Monthly · Running total`), and `9.4×16px` (`Quarterly · Running total`).

**Recommended fix**

Add `shrink-0` to `<SlidersHorizontalIcon>` in `apps/web/src/OptionsSheet.tsx:54` (matching `SelectTrigger` and `Button`). Audited in Chrome at `320×568` on both `Engaged views and views` and `Subscribers gained` across `Weekly`, `Monthly`, and `Quarterly · Running total`: the icon stays `16×16px`, the button stays `140×44px`, the label stays 2 lines inside the button, the heading row stays `44px`, no heading meets the button, and document overflow remains false.

```diff
--- a/apps/web/src/OptionsSheet.tsx
+++ b/apps/web/src/OptionsSheet.tsx
@@ -51,7 +51,7 @@
       aria-expanded={sheet.open}
       onClick={() => sheet.setOpen(true)}
     >
-      <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
+      <SlidersHorizontalIcon className="size-4 shrink-0" aria-hidden="true" />
       <span>{text}</span>
     </button>
   )
```

**Remediation brief**

- **Design intent:** `OptionsSheetButton` caps its width at `8.75rem` (`140px`) so `"Quarterly · Running total"` wraps to two lines inside a `44px` tall button while leaving `132px` for the first chart's heading at `320px`. That width budget (`140 − 20 padding − 2 border − 16 icon − 8 gap = 94px` for `"Running total"`, `91px` in Switzer) assumes the 16px icon never shrinks. Adding `shrink-0` keeps the icon square at `16×16px` and forces all horizontal compression onto the wrapping `<span>`.
- **Full surface:**
  - `apps/web/src/OptionsSheet.tsx:54` (add `shrink-0` to `SlidersHorizontalIcon`; `OptionsSheetButton` is shared by Chart options and upcoming Filters/Columns sheets).
  - `apps/site/test/screenshot/browser-walk.ts:12892-12935` (assert `svg` inside `button.options-sheet-button` keeps its `16×16px` square width in the 320px heading-row step).
- **Must preserve:**
  - At `320×568` for `Subscribers gained` and `Engaged views and views` under `Quarter` + `Running total`, the heading row stays `44px` tall, `labelInside` stays true, `h2` never meets the button, and `document.documentElement.scrollWidth <= innerWidth + 1` (pinned by `apps/site/test/screenshot/browser-walk.ts:12867-12944`).
  - `pnpm --filter @creator-analytics/web exec vitest run src/phone-chart-options.test.ts src/chart-options.test.ts` and `pnpm test:browser`.
- **Do not touch:** Do not widen `.app .options-sheet-button`'s `max-width: 8.75rem` (that would steal width from the `132px` heading budget at `320px` and regress pass 1 finding 3).
- **Proof:** Rebuild `@creator-analytics/web` (`pnpm --filter @creator-analytics/web build`), then run `node docs/reviews/stillstats-572/repro/repro-browser.ts icon` from the repo root. Fails on HEAD (`svg width is 10.1px / 9.9px / 9.4px (height 16px), expected 16px`); must exit 0 with `PASS` after the fix.

### 3. `MetricCharts` leaves `useOptionsSheet` open when charts transiently disappear, reopening the sheet spontaneously if charts return — LOW

- **Location:** `apps/web/src/MetricCharts.tsx:541,663-667`.
- **Attribution:** Introduced. `git show 5a310810:apps/web/src/MetricCharts.tsx | grep -n useOptionsSheet` returns no match; `useOptionsSheet(phone && part !== 'table')` was added in `37c433ab` (`stillstats#572 On a phone, the chart's controls open in a Chart options sheet`).
- **Real-world trigger:** No plausible user path in `<App>` today: both `ChannelSummaryFigures` (`apps/web/src/ChannelSummaryFigures.tsx:630-634,742-763`) and `VideoDetail` (`apps/web/src/VideoDetail.tsx:759,832-844`) read via `useViewInSavedCurrency` (`apps/web/src/preferences.ts:410`), which sets `view` to `null` before every route or currency refetch and unmounts `MetricCharts`. LOW, capped: upgrade to MEDIUM if any caller keeps a single `MetricCharts` instance mounted across empty-to-populated `days` or `chartsShown` transitions (check via `git grep '<MetricCharts\|<Charts' apps/web/src/`).

**Evidence**

```tsx
  // Held here, not in the button, so a choice that moves the button keeps the sheet open.
  const optionsSheet = useOptionsSheet(phone && part !== 'table')
```

```tsx
  const first = days[0]
  const chartsShown = drawn.length > 0 || metrics.has('engagedViews') || metrics.has('watchTime')
  const tableShown =
    viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
  if (!(part !== 'table' && chartsShown) && !(part !== 'charts' && tableShown)) return null
  if (!charts || !first) return null
```

**Failure mode**

When `MetricCharts` is mounted with `phone={true}`, the user opens the Chart options sheet (`optionsSheet.open === true`), and `days` transiently becomes `[]` (so `if (!charts || !first) return null` unmounts `<OptionsSheet>`), `useOptionsSheet(phone && part !== 'table')` still receives `active === true` and never clears `open`. When `days` is populated again on the same mounted `MetricCharts` instance, `<OptionsSheet>` remounts with `open={true}` and spontaneously opens the modal sheet without user action.

**Recommended fix**

Pass `phone && part !== 'table' && chartsShown && Boolean(charts && first)` (computed after `charts` and `chartsShown`, since `useOptionsSheet` is already a hook called unconditionally on every render — place the `useOptionsSheet` call after `chartsShown` and before the early returns).

```diff
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
@@ -537,8 +537,6 @@
   const { mode, changeMode } = useChartMode(route, navigate)
   const showChartsId = useId()
   const modesLabelId = useId()
-  // Held here, not in the button, so a choice that moves the button keeps the sheet open.
-  const optionsSheet = useOptionsSheet(phone && part !== 'table')
   const { saved } = usePreferences()
   const adsAndPremiumOnly = rpmAdsAndPremiumOnlyOf(saved)
   const metrics = metricSetOf(saved)
@@ -663,6 +661,7 @@
   const chartsShown = drawn.length > 0 || metrics.has('engagedViews') || metrics.has('watchTime')
   const tableShown =
     viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
+  const optionsSheet = useOptionsSheet(phone && part !== 'table' && chartsShown && Boolean(charts && first))
   if (!(part !== 'table' && chartsShown) && !(part !== 'charts' && tableShown)) return null
   if (!charts || !first) return null
```

**Remediation brief**

- **Design intent:** `useOptionsSheet(active)` closes its `open` state whenever the sheet is no longer mounted, so returning to an active state never pops the dialog open unexpectedly. In `MetricCharts`, the sheet is mounted only when `phone && part !== 'table' && chartsShown && Boolean(charts && first)` (and when at least one control exists, if finding 4 is fixed together).
- **Full surface:**
  - `apps/web/src/MetricCharts.tsx:541,663-668` (move `useOptionsSheet` below `chartsShown` and before the early returns at line 666, passing the full render condition; keep all hooks strictly above the early returns).
- **Must preserve:**
  - Hook order stays unconditional on every render (no hook after an early `return`).
  - Turning off the first or last chart inside the open sheet keeps `chartsShown`, `charts`, and `first` truthy, so the sheet stays open with focus on the pressed toggle (`apps/web/src/phone-chart-options.test.ts`).
  - Resizing across 40rem still sets `active` to `false` and closes the sheet.
- **Do not touch:** `apps/web/src/OptionsSheet.tsx`'s `useOptionsSheet` implementation itself (it already resets `open` cleanly when `active` becomes `false`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-572/repro/vitest.config.ts --root . -t "Finding 3"`. Fails on HEAD (`expected <div role="dialog" ...> to be null`); must pass after the fix.

### 4. `MetricCharts` with `phone={true}` renders a `"Chart options, Daily"` button that opens an empty sheet when no controls apply — LOW

- **Location:** `apps/web/src/MetricCharts.tsx:686-722`.
- **Attribution:** Introduced. `git show 5a310810:apps/web/src/MetricCharts.tsx | grep -n optionsSheet` returns no match; added in `37c433ab` (`stillstats#572 On a phone, the chart's controls open in a Chart options sheet`).
- **Real-world trigger:** No plausible user path in `<App>` today: both `ChannelSummaryFigures` (`apps/web/src/ChannelSummaryFigures.tsx:227`, where `chartsCard` is `true` for the `charts` card) and `VideoDetail` (`apps/web/src/VideoDetail.tsx:263`, `chartsCard = true`) always pass a defined `choice` with at least one drawn chart whenever `chartsShown` is true. LOW, capped: upgrade to MEDIUM if any caller renders `<MetricCharts phone />` without `choice` (check via `git grep '<MetricCharts\|<Charts' apps/web/src/`).

**Evidence**

```tsx
  const groupingShown = offered.length > 1
  const button = chartOptionsButtonOf({ grouping, groupingShown, mode, modesShown })
  const sheet = phone && part !== 'table' && (
    <OptionsSheet
      sheet={optionsSheet}
      title={chartOptionsText.title}
      closeName={chartOptionsText.closeName}
      doneText={chartOptionsText.done}
      slot="chart-options-sheet"
    >
      {choice && (
```

**Failure mode**

When a caller renders `<MetricCharts phone />` with `choice={undefined}`, `grouped={false}` (`groupingShown === false`), and only rate charts shown (`modesShown === false`, e.g., `shown={['rpm']}`), `sheet` is still constructed with an empty `.options-sheet-body` (`childElementCount === 0`), and `sheetButton` renders a `"Chart options, Daily"` button on the first chart heading that opens a dialog containing only its title, Close, and Done.

**Recommended fix**

Gate `sheet` (and `useOptionsSheet`'s `active` flag, if combined with finding 3) on `hasOptions` (`Boolean(choice?.charts.length || groupingShown || modesShown)`).

```diff
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
@@ -685,7 +685,8 @@
   // (stillstats#572). With one grouping offered, as on one video, there is no "Group by".
   const groupingShown = offered.length > 1
   const button = chartOptionsButtonOf({ grouping, groupingShown, mode, modesShown })
-  const sheet = phone && part !== 'table' && (
+  const hasOptions = Boolean(choice?.charts.length || groupingShown || modesShown)
+  const sheet = phone && part !== 'table' && hasOptions && (
     <OptionsSheet
       sheet={optionsSheet}
       title={chartOptionsText.title}
```

**Remediation brief**

- **Design intent:** The Chart options button and sheet replace the desktop heading toggles, `"Group by"`, and `"Show numbers as"` toolbar on phones. When none of those three groups has any control to show, the desktop path renders an empty fragment; the phone path should likewise omit the button and sheet rather than opening a dead sheet with an empty body.
- **Full surface:**
  - `apps/web/src/MetricCharts.tsx:686-722` (gate `sheet` on `hasOptions`, which also gates `sheetButton` and `sheetRow`; if fixing finding 3 at the same time, include `hasOptions` in `useOptionsSheet`'s `active` argument).
- **Must preserve:**
  - Every chart turned off (`chartChoice: []`) still has `choice.charts.length > 0` whenever `drawn.length > 0`, so `sheetRow` and the Chart options button still appear over the empty state (`apps/web/src/phone-chart-options.test.ts`).
  - Rate-only chart on one video with `choice` present still has `choice.charts.length > 0`, so the button and sheet still appear with `"Show charts"`.
- **Do not touch:** `apps/web/src/Placeholder.tsx` (`MetricChartsPlaceholder` already returns `null` when `expected.length === 0` and `part === 'charts'`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-572/repro/vitest.config.ts --root . -t "Finding 4"`. Fails on HEAD (`AssertionError: expected 0 to be greater than 0`); must pass after the fix.

## Reviewed and Dismissed

- held: Long chart headings and `Net subscribers` with its `Toggletip` info button at `320×568` in Chrome (`Engaged views and views`, `Impressions click-through rate`, `Impressions click-through rate by quarter` in a custom CTR-first layout, `Average view duration`, `Net subscribers` + `format=video`, `Estimated revenue`, and `VideoDetail`) all wrapped cleanly without meeting the button or overflowing the window.
- held: Short keyboard viewport (`320×260`) and backward `Shift+Tab` trap in Chrome kept `.options-sheet-title`, `.options-sheet-close`, and `.options-sheet-done` inside `[0, 260]` while `.options-sheet-body` scrolled (`scrollHeight > clientHeight`), and `Shift+Tab` wrapped cleanly from first toggle -> Close -> Done inside the sheet.
- held: First-screen plot visibility at `375×812` in Chrome held across `2025`, `Last 28 days`, `2025` + `Quarterly · Running total`, and `2025` + `format=video` (`plotTop` 721.7–756.1px < 812px).
- held: Resizing from phone (`375×812` / `320×568`) to desktop (`1440×900`) while `OptionsSheet` was open closed the sheet cleanly in both happy-dom and Chrome, leaving `body`/`#root` unlocked and scrollable (`window.scrollY === 200`), stayed closed on resize back to phone, and reopened normally.
- held: Turning off the sole active chart (`Engaged views and views`) inside the sheet on the phone channel screen (which collapses chart-first order back to saved layout order in `SummaryGrid`) kept the sheet open with focus on the pressed toggle, and Done returned focus to the moved Chart options button.
- held: Fallback chart (`aria-disabled="true"` `Engaged views and views` on `VideoDetail` with saved channel-only `chartChoice: ['views']`) ignored presses inside the sheet without sending events or closing the sheet, and toggling `Watch hours` added its chart and cleared the fallback.
- held: Failed preference save (`PATCH /api/preferences` failure) and idempotent click on already-active `Daily` inside the open sheet sent no spurious events and kept the sheet open and usable.
- held: `VideoDetail` parity at `1440×900` (flag on), `720×450` (flag on), and `375×812` (flag off) kept `.chart-toggles` and `.metric-charts-modes` with no Chart options button; `OptionsSheet`'s `tabbable` selector with Base UI `Select` and disabled-then-enabled `Checkbox` focused visible tabbable elements rather than hidden inputs.

## Verdict

**Not ready to merge:** 2 MEDIUM merge blockers, 2 LOW follow-ups.

- **Merge blockers (fix before merge):**
  1. Finding 1 (MEDIUM) — `"Group by"` overflows its bordered box by 4.7px at 320px inside `OptionsSheet`, and its radio segments are 38.4px tall instead of 44px.
  2. Finding 2 (MEDIUM) — `OptionsSheetButton` squishes its slider icon from 16×16px to 9.4–10.1×16px whenever both grouping and Running total apply.
- **Follow-ups (non-blocking):**
  3. Finding 3 (LOW) — `MetricCharts` does not close `useOptionsSheet` on transient empty-days / `!chartsShown` returns (no user path in `<App>`).
  4. Finding 4 (LOW) — `MetricCharts` with `phone={true}` renders a button opening an empty sheet when `choice` is omitted, `grouped` is false, and `modesShown` is false (no user path in `<App>`).
