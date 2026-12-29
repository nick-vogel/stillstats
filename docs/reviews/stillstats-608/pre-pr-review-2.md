# Pre-PR review: stillstats#608 Open the date range picker as the sheet on a short screen (adversarial)

**Branch:** `stillstats-608-short-screen-sheet` vs `origin/main` (merge-base `3df938982e08d8b2ffc769374021f8923aaf9648`, Merge pull request #592 from nick-vogel/stillstats-501-remove-picker-flag)
**Reviewed at:** HEAD `3f293e79b037783c77db617d1ed0f351cf58f9f2` (stillstats#608 pre-PR review 1), 0 uncommitted changes, 6 files total, +357 / −16
**Reviewed against:** [stillstats#608](https://github.com/nick-vogel/stillstats/issues/608) and its acceptance criteria, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-21
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check                                                                                     | Method                                                                                                                                                                                                                                                  | Result                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: picker and phone controls unit suites                                              | `pnpm exec vitest run apps/web/src/date-range-picker.test.ts apps/web/src/phone-controls-bar.test.ts apps/web/src/custom-range-focus.test.ts`                                                                                                           | 33 of 33 passed                                                                                                                                                                                                                               |
| Setup: lint, web typecheck, private terms                                                 | `pnpm lint`, `pnpm --filter @creator-analytics/web typecheck`, `pnpm check:private --range 3df938982e08d8b2ffc769374021f8923aaf9648..HEAD`                                                                                                              | All exited 0 (no new lint diagnostics in changed files)                                                                                                                                                                                       |
| Setup: real Chrome harness                                                                | Served built `apps/web/dist` via `apps/site/test/screenshot/stub-api.ts` and drove headless Chrome over CDP                                                                                                                                             | Ran every Chrome probe below                                                                                                                                                                                                                  |
| Attack 1: 40rem..44rem height band (640..703px) & exact boundary                          | Chrome probe on `/app/?window=last28` across 15 viewports (`640x639`, `639x640`, `640x640`, `641x640`, `720x640`..`1440x640`, `1280x680`, `1280x703`, `1280x704`, `1280x720`, `1024x768`, `1440x900`), with and without What's new banner               | Held: sheet opens below 640px (`445px` scroll box at `640x639`); panel opens from 640px up (`312/360px` choices' height at `1280x640` without banner, `211/360px` with banner; `360/360px` at `1280x703`, `1280x720`, `1024x768`, `1440x900`) |
| Attack 2: resize/zoom crossing 40rem height while picker is open                          | Chrome probe: `1440x900 -> 720x450` and `720x450 -> 1440x900` in Main, Custom range (with half-picked draft) and After publish, plus Escape, Close, second-press toggle, click-outside, and 35-Tab focus trap                                           | Held: sheet/panel swaps cleanly, anchors under trigger (`l: 281, t: 217`), preserves `view` and `draft`, keeps focus trapped in sheet (0 escapes across 35 Tabs), clears `aria-hidden` on close, and returns focus to trigger                 |
| Attack 3: Custom range & After publish geometry and focus rings in short wide sheets      | Chrome probe at `640x375`, `667x320`, `667x375`, `812x375`, `844x390`, `720x450`, `1440x500`                                                                                                                                                            | Held: 2-month calendar (`528px` wide) fits with 0 horizontal overflow, Apply is reachable and clickable after scrolling, and 0 focus rings clip in Main, After publish, or Custom range                                                       |
| Attack 4: `release_phone_controls` ON vs OFF across narrow, short wide, and desktop sizes | Chrome probe with `release_phone_controls: true` at `375x812`, `667x375`, `812x375`, `844x390`, `720x450`, `1440x900`, plus Audience and Video detail screens                                                                                           | Held: `controls-bar-phone` and Format select apply only at `375x812` (`width < 40rem`), leaving 40rem-wide short screens unchanged while opening the picker sheet                                                                             |
| Attack 5: scrolled page & other `ControlsBar` screens (Audience, Video detail)            | Chrome probe on `/app/audience?window=last28`, `/app/videos/fk000000001?window=last28`, and `/app/?window=last28` scrolled `600px` at `1280x640`, `1280x720`, `720x640`, `720x450`, `667x375`                                                           | Held: sticky bar keeps panel `314..360px` choices' height at `>= 640px` and opens sheet at `720x450` and `667x375`                                                                                                                            |
| Attack 6: closed trigger keyboard focus across 40rem height crossing                      | Chrome (`docs/reviews/stillstats-608/repro/trigger-focus-chrome.ts`) and happy-dom (`docs/reviews/stillstats-608/repro/trigger-focus-on-height-cross.test.ts`): focus closed Date range trigger, resize `1440x900 -> 720x450` and `720x450 -> 1440x900` | **Broke** in both directions: `document.activeElement` drops from the Date range button to `BODY`                                                                                                                                             |
| Attack 7: `DateRangePicker` direct caller contract (`wide={false}` on `1024x768`)         | `git grep DateRangePicker` + happy-dom unit probe                                                                                                                                                                                                       | Cleared / held: `ControlsBar.tsx:249` is the sole caller and always passes `wide={useWideViewport()}`                                                                                                                                         |
| Attack 8: SSR `renderToString`, listener cleanup, and rapid viewport flips                | Happy-dom unit probe (`renderToString`, `matchMedia` listener spy on mount/unmount, rapid 3-resize sequence)                                                                                                                                            | Held: SSR renders trigger cleanly via `getServerSnapshot`, every `'change'` listener is removed on unmount, rapid flips settle on `false`                                                                                                     |
| Attack 9: exact boundary values of `pickerPanelQuery`                                     | Happy-dom unit probe (`0x0`, `639x640`, `640x639`, `639x639`, `640x640`, `1440x639`, `1440x640`, `3840x2160`)                                                                                                                                           | Held: matches `>= 640px` wide AND `>= 640px` tall                                                                                                                                                                                             |
| Attack 10: new tests in `date-range-picker.test.ts` can go red against `$BASE`            | Inspected `$BASE` (`3df93898:apps/web/src/DateRangePicker.tsx:569`, `if (wide)`) against new tests (`date-range-picker.test.ts:467-522`)                                                                                                                | Cleared / held: on `$BASE`, `wide` is `true` at `667x375`, `812x375`, `844x390`, and `720x450`, so all 5 short-screen tests fail red against `$BASE`                                                                                          |

**Overall:** The short-screen sheet threshold, layout, Custom range and After publish views, focus rings, `release_phone_controls` isolation, open-picker transitions, SSR, and listener cleanup all hold up in real Chrome and happy-dom. One proven break: when the closed Date range button holds keyboard focus and the viewport crosses the `40rem` height threshold (such as desktop 200% zoom, `1440x900` to `720x450`, or zooming back out), `DateRangePicker` unmounts `<Popover>` and mounts `<Dialog>` (or vice versa), dropping keyboard focus to `document.body`. Carry focus onto the newly mounted trigger button in a layout effect, mirroring `FormatControl` and `ProcessedLine` in `ControlsBar.tsx`, before merging.

## Confirmed Issues

### 1. The closed Date range trigger drops keyboard focus to `document.body` when the viewport crosses 40rem height — MEDIUM

- **Location:** `apps/web/src/DateRangePicker.tsx:264`, `apps/web/src/DateRangePicker.tsx:558-605`
- **Attribution:** Pre-existing, exposed by `10e52e3b` (`stillstats#608 Open the date range picker as the sheet on a short screen`). On `$BASE`, `DateRangePicker.tsx:569` branched on `if (wide)` (`git show 3df938982e08d8b2ffc769374021f8923aaf9648:apps/web/src/DateRangePicker.tsx | grep -n -A8 'if (wide)'`), which already unmounted `<Popover>` for `<Dialog>` on width crossings across `40rem`, while desktop 200% zoom (`1440x900` <-> `720x450`) and desktop vertical resizes kept `wide === true` and preserved focus on the trigger. `git log --oneline --reverse -S'usePickerPanel' 3df938982e08d8b2ffc769374021f8923aaf9648..HEAD` names `10e52e3b`, which switches the branch to `if (panel)` (`usePickerPanel()`), exposing the focus drop to desktop 200% zoom and height resizes across `40rem`.
- **Real-world trigger:** A keyboard or screen-reader user tabs to the Date range field on a desktop window (`1440x900`) and zooms the browser to 200% (`720x450`, one of the ticket's explicit cases) or resizes the window height across `640px` (or zooms back out to 100%). The trigger `<button>` is unmounted and replaced, so focus silently lands on `<body>` and the next Tab restarts from the top of the page — the same focus-loss defect already fixed for `FormatControl` and `ProcessedLine` (`176d4056`) in `ControlsBar.tsx`.

**Evidence**

```tsx
const panel = usePickerPanel()
...
if (panel) {
  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      {fieldWrap(<PopoverTrigger {...triggerProps} />)}
```

```tsx
return (
  <Dialog open={open} onOpenChange={handleOpenChange}>
    {fieldWrap(<DialogTrigger {...triggerProps} />)}
```

**Failure mode** — On `/app/?window=last28` at `1440x900` with focus on `[data-slot="date-range-trigger"]`, changing the viewport to `720x450` (200% zoom) replaces `<Popover><PopoverTrigger>` with `<Dialog><DialogTrigger>`. Because the root component type changes, React unmounts the old button and mounts a new one (`sameNode: false`), and nothing restores focus: `document.activeElement` becomes `BODY`. The reverse transition (`720x450` -> `1440x900`) does the same. Proved in real Chrome (`node docs/reviews/stillstats-608/repro/trigger-focus-chrome.ts` -> `{"afterShort":{"kept":false,"activeTag":"BODY"},"afterTall":{"kept":false,"activeTag":"BODY"}}`, exit 1) and in happy-dom (`pnpm exec vitest run --config docs/reviews/stillstats-608/repro/vitest.config.ts --root .` -> fails with `expected <body> to be <button data-slot="date-range-trigger">`, exit 1).

**Recommended fix** — Attach a `fieldRef` to the `.date-picker-field` wrapper, record during render when `panel` flips while `!open` and focus is inside `fieldRef`, and restore focus to `[data-slot="date-range-trigger"]` in a `useLayoutEffect` keyed on `[panel]`, matching `FormatControl` (`ControlsBar.tsx:118-140`) and `ProcessedLine` (`ControlsBar.tsx:216-230`, commit `176d4056`).

```diff
-import { type ReactNode, Suspense, useEffect, useId, useRef, useState } from 'react'
+import {
+  type ReactNode,
+  Suspense,
+  useEffect,
+  useId,
+  useLayoutEffect,
+  useRef,
+  useState,
+} from 'react'
```

```diff
   const popupRef = useRef<HTMLDivElement>(null)
   const customActionRef = useRef<HTMLButtonElement>(null)
   const afterPublishActionRef = useRef<HTMLButtonElement>(null)
   const pendingFocus = useRef<'selected' | 'custom-action' | 'after-publish-action' | null>(null)
+  const fieldRef = useRef<HTMLDivElement>(null)
+  const wasPanel = useRef(panel)
+  const refocusTrigger = useRef(false)
+  if (wasPanel.current !== panel) {
+    const active = document.activeElement
+    if (!open && active !== null && (fieldRef.current?.contains(active) ?? false)) {
+      refocusTrigger.current = true
+    }
+  }
+  useLayoutEffect(() => {
+    wasPanel.current = panel
+    if (!refocusTrigger.current) return
+    refocusTrigger.current = false
+    fieldRef.current?.querySelector<HTMLButtonElement>('[data-slot="date-range-trigger"]')?.focus()
+  }, [panel])
```

```diff
   const fieldWrap = (button: ReactNode) => (
-    <div className="date-picker-field min-w-0 flex-[1_1_12rem] grid gap-[0.35rem] text-[0.875rem] text-muted-foreground">
+    <div
+      ref={fieldRef}
+      className="date-picker-field min-w-0 flex-[1_1_12rem] grid gap-[0.35rem] text-[0.875rem] text-muted-foreground"
+    >
```

**Remediation brief**

- **Design intent:** `DateRangePicker` switches between a non-modal `<Popover>` (at `>= 40rem` wide and `>= 40rem` tall, `pickerPanelQuery`) and a modal `<Dialog>` bottom sheet on any narrower or shorter screen. Because `<Popover>` and `<Dialog>` are distinct root components, crossing either `40rem` edge remounts the trigger button. Consistent with `FormatControl` and `ProcessedLine` in `ControlsBar.tsx` (commit `176d4056`), when a viewport crossing remounts a closed control in the controls bar, its owner checks `document.activeElement` during the flipping render and refocuses the replacement button in `useLayoutEffect`. Guarding on `!open` ensures an open picker's internal focus (`initialFocus` / `FocusDayOnShow`) is never pulled back to the trigger; checking `fieldRef.current?.contains(active)` ensures focus elsewhere on the page is never stolen; `wasPanel.current === panel` on initial render ensures `document` is never touched during SSR.
- **Full surface:**
  - `apps/web/src/DateRangePicker.tsx:12` (import `useLayoutEffect`)
  - `apps/web/src/DateRangePicker.tsx:289` (add `fieldRef`, `wasPanel`, `refocusTrigger`, and `useLayoutEffect` after `pendingFocus`)
  - `apps/web/src/DateRangePicker.tsx:559` (attach `ref={fieldRef}` to `.date-picker-field`)
  - `apps/web/src/date-range-picker.test.ts` (port the red-before-green test beside lines `508-522`, covering both directions and verifying focus elsewhere is not stolen)
- **Must preserve:**
  - Open-picker focus management (`date-range-picker.test.ts`: opening focuses the selected row, Back returns focus to Custom range / After publish, Close and Escape return focus to the trigger, `custom-range-focus.test.ts`: lazy Calendar chunk focuses the active day).
  - Open-picker resize transition (`panel <-> sheet` while open keeps focus inside the popup, preserves `view` and `draft`, and returns focus to the trigger on Close/Escape).
  - SSR rendering (`renderToString(<ControlsBar ... />)` does not read `document` on initial render).
  - No focus move when `panel` flips while another control (such as Format or Change switch) holds focus.
  - `phone-controls-bar.test.ts` (8 tests) and `date-range-picker.test.ts` (23 tests) stay green.
- **Do not touch:** `apps/web/src/wide-viewport.ts` (`pickerPanelQuery` and `usePickerPanel`), `apps/web/src/ControlsBar.tsx`, and the `<Popover>` / `<Dialog>` open-state transition (all held in Chrome and happy-dom; see Reviewed and Dismissed).
- **Fallback case:** If `DateRangePicker` unmounts in the same commit as a `panel` flip (for example, navigating to a screen without `ControlsBar`), `useLayoutEffect` does not run and `fieldRef.current` is `null`; the destination screen's own route-focus effect owns focus.
- **Proof:** Red on HEAD, must pass green after the fix:
  - `pnpm exec vitest run --config docs/reviews/stillstats-608/repro/vitest.config.ts --root .`
  - `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-608/repro/trigger-focus-chrome.ts`

## Reviewed and Dismissed

- held: Attack 1 (40rem..44rem height band and exact boundary in Chrome across 15 sizes from `640x639` to `1440x900`, with and without the What's new banner) — below `640px` tall the sheet opens (`scrollCh: 445px` at `640x639`); from `640px` tall up, the panel gets `312/360px` choices' height at `1280x640` without banner (`211/360px` with banner) and full `360/360px` with zero scroll at `1280x703`, `1280x720`, `1024x768`, and `1440x900`. At exact `640x640`, `@media (max-width: 40rem)` stacking inside the panel is pre-existing on `$BASE` for `width = 640px` and still yields `224px` of choices' height.
- held: Attack 2 (viewport crossing `40rem` height while the picker is open in Chrome: `1440x900 -> 720x450` and `720x450 -> 1440x900` in Main, Custom range with a half-picked draft, and After publish) — `<Dialog>` and `<Popover>` swap cleanly, the panel re-anchors under the trigger (`l: 281, t: 217`), `view` and `draft` survive, Escape / Close / click-outside / second trigger press all close and restore focus to the trigger, and 35 Tabs stay trapped inside the sheet (0 escapes after Base UI's one-frame focus guard). Unmounting `CustomRangeCalendar` on the swap resets local `paged` month only (preserving `draft`), which is pre-existing on width swaps.
- held: Attack 3 (Custom range, After publish, and focus rings inside `.date-picker-sheet` on short wide screens in Chrome at `640x375`, `667x320`, `667x375`, `812x375`, `844x390`, `720x450`, `1440x500`) — the 2-month calendar (`528px` wide) fits without sideways overflow (`scrollSw === scrollCw`), Apply is reachable and clickable after scrolling, and 0 focus rings clip in Main, After publish, or Custom range.
- held: Attack 4 (`release_phone_controls` ON vs OFF in Chrome at `375x812`, `667x375`, `812x375`, `844x390`, `720x450`, `1440x900`, plus `phone-controls-bar.test.ts`) — `usePhoneLayout` still reads `useWideViewport()`, so `controls-bar-phone` and the Format select render only below `40rem` width (`375x812`) while all short wide screens keep the desktop controls bar and open the picker sheet.
- held: Attack 5 (other `ControlsBar` screens and scrolled page in Chrome: `/app/audience?window=last28`, `/app/videos/fk000000001?window=last28`, and `/app/?window=last28` scrolled `600px`) — panel choices get `314..360px` at `>= 640px` tall and the sheet opens at `720x450` and `667x375`.
- cleared: Attack 7 (`DateRangePicker` `wide` prop vs `usePickerPanel()` caller contract) — `git grep DateRangePicker` confirms `apps/web/src/ControlsBar.tsx:249` is the only caller, and it always passes `wide={useWideViewport()}`; a direct render with `wide={false}` at `1024x768` behaves as documented (`usePickerPanel()` chooses panel vs sheet, `wide` chooses 1 vs 2 Calendar months).
- held: Attack 8 (SSR `renderToString`, `MediaQueryList` listener cleanup on unmount, and rapid back-to-back viewport flips in happy-dom) — SSR renders cleanly via `getServerSnapshot`, every added `'change'` listener is removed on unmount, and rapid flips settle on the latest viewport.
- held: Attack 9 (exact boundary values of `pickerPanelQuery` in happy-dom: `0x0`, `639x640`, `640x639`, `639x639`, `640x640`, `1440x639`, `1440x640`, `3840x2160`) — `pickerPanelQuery` returns `true` iff width `>= 640` and height `>= 640`.
- cleared: Attack 10 (`date-range-picker.test.ts:467-522` red-check against `$BASE`) — `apps/web/src/DateRangePicker.tsx:569` on `$BASE` uses `if (wide)`, which is `true` for all four short wide sizes (`667x375`, `812x375`, `844x390`, `720x450`), so all five new short-screen tests fail red against `$BASE`. Note that `date-range-picker.test.ts:508-522` exercises the shrink via the next click's re-render rather than happy-dom's `'change'` event (happy-dom's `MediaQueryList` listener starts at `matches: false` until a wide resize), which is why it did not catch Attack 6; Chrome confirmed the live `'change'` listener fires in production.

## Verdict

One proven break, **MEDIUM** (merge blocker): the closed Date range trigger drops keyboard focus to `document.body` when the viewport crosses the `40rem` height threshold in either direction (such as desktop 200% zoom). Fix it in `apps/web/src/DateRangePicker.tsx` per Finding 1's remediation brief, port the failing repro into `apps/web/src/date-range-picker.test.ts` red first, and re-verify before merging.

## Remediation — 2026-12-21

| Finding    | Commit                                                                 | Proof                                                                                                                                                                                                                                                                                                                           | Comments added | Verify verdict      |
| ---------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `67fb2628` keep focus on the closed Date range field across 40rem tall | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-608/repro/vitest.config.ts --root .`, `pnpm exec vitest run apps/web/src/date-range-picker.test.ts -t '40rem tall'` (red on `7f664aa6` with focus on `<body>`), and the Chrome repro `{"afterShort":{"kept":true,...},"afterTall":{"kept":true,...}}`, exit 0 | 0              | proved by execution |

Preserve suites: `date-range-picker.test.ts` (25), `phone-controls-bar.test.ts` (8), `custom-range-focus.test.ts` (2), and the full `pnpm exec vitest run` suite (304 files, 7901 passed, 1 expected fail) green; `pnpm typecheck` and `pnpm check:private --range origin/main..HEAD` clean. No agent verify: a MEDIUM fix proved by execution, outside a shared computation core.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Focus across a panel/sheet remount of the closed Date range trigger: `DateRangePicker` notes during the render where `usePickerPanel()` flips whether the closed field holds focus, and refocuses `[data-slot="date-range-trigger"]` in a `useLayoutEffect` keyed on `panel`, mirroring `FormatControl` and `ProcessedLine` in `ControlsBar.tsx` (`176d4056`).
