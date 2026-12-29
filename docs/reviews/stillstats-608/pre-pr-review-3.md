# Pre-PR review: stillstats#608 Open the date range picker as the sheet on a short screen (adversarial re-check)

**Branch:** `stillstats-608-short-screen-sheet` vs `origin/main` (merge-base `3df938982e08d8b2ffc769374021f8923aaf9648`, Merge pull request #592 from nick-vogel/stillstats-501-remove-picker-flag)
**Reviewed at:** HEAD `857fa61eada2bfc3eecc56ab1f746ed97616f861` (stillstats#608 Format the gate doc's closure table), 0 uncommitted changes, 10 files total vs merge-base (+833 / −18)
**Re-checked doc:** `docs/reviews/stillstats-608/pre-pr-review-2.md` (added at `7f664aa64dd76d5f8895eb0bd0a6ac4f0347e69a`, stillstats#608 pre-PR review 2)
**Fix commits in scope:** 1 commit — `67fb262892777576077fdde3b3a94fc082be6edd` (stillstats#608 pre-PR review 2 finding 1: keep focus on the closed Date range field across 40rem tall), 2 files changed (+89 / −2); matches `docs/reviews/stillstats-608/pre-pr-review-2.md`'s remediation closure table.
**Reviewed against:** `docs/reviews/stillstats-608/pre-pr-review-2.md` finding 1, `docs/reviews/stillstats-608/repro/`
**Date:** 2026-12-21
**Reviewer:** Gemini 4 Neon (high), adversarial re-check

## Prior-review closure

- **Fully fixed (1 of 1):** Finding 1 (`The closed Date range trigger drops keyboard focus to document.body when the viewport crosses 40rem height` — MEDIUM), fixed by `67fb262892777576077fdde3b3a94fc082be6edd`.
- **Partially fixed:** 0.
- **Untouched:** 0.

## What was verified and how

| Check                                                                                | Method                                                                                                                                                                                                                                                                       | Result                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finding 1 preserved unit repro (happy-dom)                                           | `pnpm exec vitest run --config docs/reviews/stillstats-608/repro/vitest.config.ts --root .` (`docs/reviews/stillstats-608/repro/trigger-focus-on-height-cross.test.ts`)                                                                                                      | Held: 1 of 1 passed (`document.activeElement` stays on `[data-slot="date-range-trigger"]` in both directions)                                                                           |
| Finding 1 preserved real-browser repro (Chrome)                                      | `VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-608/repro/trigger-focus-chrome.ts`                                                                                                     | Held: `{"afterShort":{"kept":true,"activeTag":"BUTTON"},"afterTall":{"kept":true,"activeTag":"BUTTON"}}`, exit 0                                                                        |
| Finding 1 new regression tests & picker/controls suites                              | `pnpm exec vitest run apps/web/src/date-range-picker.test.ts apps/web/src/phone-controls-bar.test.ts apps/web/src/custom-range-focus.test.ts`                                                                                                                                | Held: 35 of 35 passed (25 in `date-range-picker.test.ts` including the 2 new `stillstats#608` focus tests, 8 in `phone-controls-bar.test.ts`, 2 in `custom-range-focus.test.ts`)        |
| Remaining web suites touching `ControlsBar` / `DateRangePicker`                      | `pnpm exec vitest run apps/web/src/components.test.ts apps/web/src/heading-hold.test.ts apps/web/src/app.test.ts`                                                                                                                                                            | Held: 913 of 913 passed across 3 test files (165 + 18 + 730)                                                                                                                            |
| Typecheck, lint, and private terms check                                             | `pnpm --filter @creator-analytics/web typecheck`, `pnpm exec biome check apps/web/src/DateRangePicker.tsx apps/web/src/date-range-picker.test.ts`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`                                                               | Held: all exited 0; 0 diagnostics on both fix files                                                                                                                                     |
| Regression check: parent (`67fb2628^`) vs HEAD (`67fb2628`) `DateRangePicker`        | Side-by-side happy-dom vitest harness in a temporary directory importing `git show 67fb2628^:apps/web/src/DateRangePicker.tsx` vs HEAD across SSR, continuous `1440x900 -> 720x450 -> 1440x900`, height-only `1440x639 <-> 1440x640`, external focus, and open-picker resize | Held: parent failed all 4 closed-trigger crossings (`false`) and HEAD passed all 4 (`true`); SSR, external focus preservation, and open-picker resize matched parent identically        |
| Regression check: continuous crossings, sibling focus, & open-picker resize (Chrome) | Headless Chrome CDP probe against built `apps/web/dist` on `/app/?window=last28`: continuous `1440x900 -> 720x450 -> 1440x900 -> 1440x639 -> 1440x640` without refocusing, Format radio focus across crossings, and open-picker resize                                       | Held: `continuous: { r1..r4: true }`, `other: { otherShort: true, otherTall: true }`, `openShort: { inSheet: true, onTrigger: false }`, `openTall: { inPanel: true, onTrigger: false }` |

**Overall:** Commit `67fb262892777576077fdde3b3a94fc082be6edd` cleanly closes Finding 1 from `docs/reviews/stillstats-608/pre-pr-review-2.md` by tracking closed-field focus during a `usePickerPanel()` flip and refocusing `[data-slot="date-range-trigger"]` in `useLayoutEffect`, matching `FormatControl` and `ProcessedLine` in `ControlsBar.tsx`. Both preserved repros (happy-dom and real headless Chrome) now pass, all 948 unit and integration tests touching `DateRangePicker` and `ControlsBar` pass, and side-by-side parent-vs-HEAD and real-Chrome checks confirm zero regressions across SSR, sibling control focus, and open-picker resizes.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1 preserved unit repro (`docs/reviews/stillstats-608/repro/trigger-focus-on-height-cross.test.ts`) — passed at HEAD, confirming the closed Date range trigger retains focus across the `40rem` height crossing in both directions.
- held: Finding 1 preserved Chrome repro (`docs/reviews/stillstats-608/repro/trigger-focus-chrome.ts`) — printed `{"afterShort":{"kept":true,"activeTag":"BUTTON"},"afterTall":{"kept":true,"activeTag":"BUTTON"}}` and exited 0 against the freshly built `apps/web/dist`.
- held: Parent (`67fb2628^`) vs HEAD (`67fb2628`) comparison on `apps/web/src/DateRangePicker.tsx` — HEAD fixed both `1440x900 <-> 720x450` and height-only `1440x639 <-> 1440x640` focus loss while matching `67fb2628^` identically on SSR `renderToString`, external control focus preservation, and open-picker resize (`panel <-> sheet`).
- held: Real Chrome continuous round-trip and regression probe on `/app/?window=last28` — continuous `1440x900 -> 720x450 -> 1440x900 -> 1440x639 -> 1440x640` kept focus on the trigger without manual refocusing, focus on the Format radio stayed untouched across both crossings, and an open picker kept focus inside the sheet/panel rather than pulling it back to the trigger.
- held: Existing and new suites plus static checks (`date-range-picker.test.ts` 25, `phone-controls-bar.test.ts` 8, `custom-range-focus.test.ts` 2, `components.test.ts` 165, `heading-hold.test.ts` 18, `app.test.ts` 730; web `typecheck`, `biome check`, `pnpm lint`, and `pnpm check:private --range origin/main..HEAD`) — 948 of 948 tests passed and all static checks exited 0.

## Verdict

No proven break and no regression. Finding 1 from `docs/reviews/stillstats-608/pre-pr-review-2.md` is closed (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW); ready to merge.
