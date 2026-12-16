# Pre-PR review: stillstats#529 Keep the latest three years in the date range picker's year buttons (adversarial)

**Branch:** `stillstats-529-latest-three-years` vs `origin/main` (merge-base `aeee7174` Merge pull request #527 from nick-vogel/stillstats-526-picker-matches-prototype)
**Reviewed at:** HEAD `2429e35a` (stillstats#529 Keep the latest three years in the date range picker's year buttons), clean working tree, 6 files total, +545 / −39
**Reviewed against:** `nick-vogel/stillstats#529`, parent `nick-vogel/stillstats#493` (Decisions, items 3 and 4; Acceptance checks), `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-16
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Model, locale, and `$BASE` differential attacks ran directly under Node (`--experimental-strip-types`) against `apps/web/src/date-range-picker.ts`. Interactive state transitions, channel switches, late-arriving bounds, and screen-specific navigation ran in happy-dom via Vitest. Layout, text wrapping, responsive fit, and real `Tab` / `Shift+Tab` `:focus-visible` ring geometry ran in headless Google Chrome (CDP) against the real built web app served by `apps/site/test/screenshot/stub-api.ts` with an in-process HTTP proxy to vary `creationDay` and `lastProcessedDay`. Runs used Node v26.3.0; `package.json` specifies `>=24.22.1 <25`, and pnpm printed an engine warning on each run.

| Check                                                                                                                                                                                                                                                                                                                                     | Method                                                                                                                                            | Result                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: private-terms check on branch commits                                                                                                                                                                                                                                                                                              | `node scripts/check-private-terms.mjs --range origin/main..HEAD` and `pnpm check:private`                                                         | exit 0                                                                                                                                                                                                |
| Setup: picker unit suites on HEAD                                                                                                                                                                                                                                                                                                         | `pnpm exec vitest run apps/web/src/date-range-picker.test.ts apps/web/src/picker-year-of-months.test.ts apps/web/src/picker-latest-years.test.ts` | 3 files passed, 39 tests passed                                                                                                                                                                       |
| Setup: web typecheck and repo lint                                                                                                                                                                                                                                                                                                        | `pnpm --filter @creator-analytics/web typecheck && pnpm lint`                                                                                     | exit 0 (56 pre-existing Biome warnings in unrelated `docs/reviews/` repros)                                                                                                                           |
| Setup / Attack 8: full headless Chrome browser walk on HEAD                                                                                                                                                                                                                                                                               | `pnpm test:browser`                                                                                                                               | passed (277 steps, 0 CSP violations, both `stillstats#529` checks green)                                                                                                                              |
| Attack 1: Real `Tab` and `Shift+Tab` `:focus-visible` ring visibility inside `.date-picker-scroll` when browsed back to an older year across `375x812`, `1280x720`, `375x667`, and `720x450`                                                                                                                                              | headless Chrome CDP keyboard dispatch + bounding-box audit                                                                                        | **broke** (Finding 1: 5px focus ring clipped on 4 stops at `375x812`, 5 stops at `1280x720`, 4 stops at `375x667`, 12 stops at `720x450`; `0` clips at `375x812` and `1280x720` default `2026` state) |
| Attack 2: Pure model edge-input sweep on `yearOfMonthsOf`, `pickerYearOf`, `isCustomRangeSelected`, and `isPeriodSelected` across 23 channel/date shapes (1-day, 1-month, Dec–Jan cross-year, 1/2/3/4/6-year, Jan 1/31, Feb 1, Dec 31, leap day, `creationDay: null`, awaiting first day, `null` bounds)                                  | Node script against `apps/web/src/date-range-picker.ts`                                                                                           | held (0 duplicate keys, 0 duplicate ranges, single-check and reopen invariants held across every year and range)                                                                                      |
| Attack 3: Multi-locale sweep across 27 BCP 47 locales (including `en-GB`, `en-US`, `de-DE`, `ja-JP`, `ar-EG`, `he-IL`, `zh-CN`, `ru-RU`) on `wideYearButtonOf`, `earlierYearButtonOf`, and `yearOfMonthsOf`                                                                                                                               | Node script against `apps/web/src/date-range-picker.ts`                                                                                           | held (0 empty strings, 0 `"Invalid Date"` outputs)                                                                                                                                                    |
| Attack 4: Differential identity at the channel's latest year (`HEAD` vs `$BASE` `aeee7174`) across 20 channel/bounds shapes                                                                                                                                                                                                               | Node differential harness comparing `git show aeee7174:apps/web/src/date-range-picker.ts` and HEAD                                                | held (0 diffs at `year = last`)                                                                                                                                                                       |
| Attack 5: Interactive state transitions, re-clicking an already-active latest-three year while browsed to `2021`, `Custom range` + `Back` preserving `2021`, late-arriving bounds on a bookmarked older year, switching from a 6-year channel browsed to `2021` to a 1-year channel, Audience/VideoDetail navigation, and flag-off gating | Vitest + happy-dom (`DateRangePicker` inside `App`)                                                                                               | held (6/6 tests passed)                                                                                                                                                                               |
| Attack 6: Browsed-back layout, text wrapping, overflow, dark mode, selected checkmark width (`Part of 2021` with `18 Sept to 31 Dec`, `2026 to date`, clipped `2024`), `en-US` locale, Audience screen, and `375x812` default no-scroll promise across `1440x900`, `1280x720`, `720x450`, `641x900`, `375x812`, `375x667`, and `320x568`  | headless Chrome CDP layout audit                                                                                                                  | held (`375x812` default `617/617` across 2-, 3-, and 6-year channels; 0 text clips, 0 label/date wraps, 0 horizontal overflows)                                                                       |
| Attacks cleared by reading                                                                                                                                                                                                                                                                                                                | see Reviewed and Dismissed                                                                                                                        | —                                                                                                                                                                                                     |

**Overall:** The core `#529` model (`yearOfMonthsOf`, `pinnedYearOf`, `isCustomRangeSelected`, `isPeriodSelected`), React rendering (`YearOfMonthsSection`), flag-off gating, default-state byte-identity at the latest year, and multi-viewport button layout all held under exhaustive execution. However, real keyboard navigation in headless Chrome proved **one MEDIUM break**: because `.date-picker-scroll` sets `overflow-y: auto` without `scroll-padding-block`, the extra full-width year button introduced by `#529` pushes both `375x812` phones and `1280x720` laptops into scrolling and slices all `5px` (`2px` outline + `3px` offset) off the top or bottom of `:focus-visible` rings when tabbing to scrolled buttons. Adding `scroll-padding-block: 0.5rem` to `.date-picker-scroll` resolves all four affected viewports with zero layout change; fix this before merging.

## Confirmed Issues

### 1. `.date-picker-scroll` clips the 5px `:focus-visible` ring of buttons scrolled into view by keyboard navigation — MEDIUM

- **Location:** `apps/web/src/app.css:4560-4565`
- **Attribution:** pre-existing, exposed. `git show aeee7174:apps/web/src/app.css | grep -n -A6 '^\.date-picker-scroll {'` shows `.date-picker-scroll` already lacked `scroll-padding-block` on `$BASE` (affecting short screens that already scrolled, such as `375x667` and `720x450`). This branch exposes the defect on both primary viewports: `#529`'s extra full-width `shownYear` button adds `52px` on phones (`375x812` grows from `617px/617px` with `0` clipped rings to `669px/618px` with `4` clipped rings) and `54px` on desktop (`1280x720` grows from `360px/352px` with `0` clipped rings to `414px/352px` with `5` clipped rings).
- **Real-world trigger:** A keyboard or Switch Control user on a `375x812` phone or `1280x720` laptop (or a `375x667` short phone / `720x450` 200%-zoomed desktop) opens the picker on a channel with four or more years, browses back to a year older than the latest three (e.g. `2021`), and presses `Tab` or `Shift+Tab` to move through `Recent`, the year arrows, the months, and the year buttons.

**Evidence** —

```css
/* apps/web/src/app.css:4560-4565 */
.date-picker-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 0.875rem var(--picker-inset);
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

**Failure mode** — When `Tab` or `Shift+Tab` moves focus to a button outside `.date-picker-scroll`'s visible scrollport, the browser scrolls the button's border box flush against the scrollport's top or bottom edge (`0px` clearance), leaving its `5px` `:focus-visible` ring (`2px` outline at `3px` offset) completely outside the `overflow-y: auto` clipping rect — even though `.date-picker-scroll` still has unused scroll padding (`10px` at the bottom on phones, `14px` top and bottom on desktop). Proved by executing `node docs/reviews/stillstats-529/repro/01-scroll-focus-ring-clip.ts`:

- `375x812` browsed to `2021` (`scrollHeight 669` in `clientHeight 618`): `All of 2025` and `All of 2024` have `bottomClip: 5px` on both `Tab` and `Shift+Tab` (`scrollTop` stops at `41` out of `maxScroll 51`, clipping the entire bottom bar of the ring). Default `2026` has `0` clips.
- `1280x720` browsed to `2021` (`scrollHeight 414` in `clientHeight 352`): `Lifetime`, `All of 2025`, and `All of 2024` have `bottomClip: 5px`, and `Previous year` and `Next year` have `topClip: 5px`. Default `2026` has `0` clips.
- `375x667` browsed to `2021`: `September 2021`–`December 2021` have `bottomClip: 5px`.
- `720x450` browsed to `2021`: 12 stops across `Recent`, months, and `2026 to date` have `bottomClip: 5px`.

Directly breaks `#529` item 3 ("Everything else stays as decided… the #526 look", where `#526` requires focus rings to stay visible) and `#493`'s keyboard/zoom/short-phone acceptance check.

**Recommended fix** —

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -4561,6 +4561,7 @@
   flex: 1 1 auto;
   min-height: 0;
   overflow-y: auto;
+  scroll-padding-block: 0.5rem;
   padding: 0.875rem var(--picker-inset);
 }
```

**Remediation brief**

- **Design intent:** `.date-picker-scroll` is the single vertical scrollport for both the desktop popover panel and the phone modal sheet, and every focusable button inside it inherits `:focus-visible` with `outline: 2px solid var(--accent); outline-offset: 3px` (`5px` outside the border box). `scroll-padding-block: 0.5rem` (`8px`) tells the browser's focus-scroll algorithm to stop at least `8px` inside the scrollport edge without altering layout height or `scrollHeight`. Because `.date-picker-scroll` already provides `14px` top/bottom padding on desktop, `10px` bottom padding on phones, the `29px` `Recent` heading above the first `main`-view button on phones, and `8px` (`2px + 6px`) top padding on phone `After publish` and `Custom range` views (`apps/web/src/app.css:4950-4952`), every edge has at least `8px` of real scrollable clearance so the fix cannot stall short of `5px`. Verified in headless Chrome that adding `scroll-padding-block: 0.5rem` drops clipped focus rings from `25` to `0` across all four viewports on both `Tab` and `Shift+Tab`.
- **Full surface:** `apps/web/src/app.css:4560-4565` (`.date-picker-scroll`, shared by both desktop `.date-picker-panel` and phone `.date-picker-sheet`).
- **Must preserve:** `375x812` default state (`2026`) must stay non-scrolling (`scrollHeight <= clientHeight`, pinned by `apps/site/test/screenshot/browser-walk.ts` `#499`/`#526` checks and guarded inside `01-scroll-focus-ring-clip.ts`); `After publish` and `Custom range` phone focus rings (`browser-walk.ts:8827-8891`); desktop and phone `#529` layout and Tab order (`browser-walk.ts:8637-8821`).
- **Do not touch:** Do not increase `.date-picker-scroll`'s `padding-block` in the `@media (max-width: 40rem)` block (`apps/web/src/app.css:4946-4948`), because `375x812` default `main` view has `0px` spare headroom (`617px` in `617px`). Do not alter `date-range-picker.ts` year-button selection or `browser-walk.ts` `Fetch.enable` cleanup (see Reviewed and Dismissed).
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-529/repro/01-scroll-focus-ring-clip.ts` (currently exits `1` with 4, 5, 4, and 12 clipped focus rings at `375x812`, `1280x720`, `375x667`, and `720x450`; must exit `0` after the fix).

## Reviewed and Dismissed

- held: pure model edge-input sweep on `yearOfMonthsOf`, `pickerYearOf`, `isCustomRangeSelected`, and `isPeriodSelected` (Attack 2: 23 channel/date shapes including 1-day, 1-month, Dec–Jan cross-year, 1/2/3/4/6-year, Jan 1/31, Feb 1, Dec 31, leap day, `creationDay: null`, awaiting first day, and `null` bounds produced 0 duplicate React keys, 0 duplicate ranges on screen, and preserved the single-check and reopen invariants across every browsable year).
- held: multi-locale sweep across 27 BCP 47 locales (Attack 3: `wideYearButtonOf`, `earlierYearButtonOf`, and `yearOfMonthsOf` produced no empty strings and no `"Invalid Date"` across all 27 locales and 5 years).
- held: differential identity at the channel's latest year against `$BASE` `aeee7174` (Attack 4: 0 differences across all 20 channel/bounds shapes when comparing `yearOfMonthsOf(last, bounds, 'en-GB')` between `$BASE` and HEAD).
- held: interactive state transitions, concurrency, screen navigation, and flag-off gating in happy-dom (Attack 5: re-clicking already-active `2025` while browsed to `2021` closes cleanly with 0 reads/tracks and reopens on `2025`; picking `2026 to date` from `2021` applies once and focuses `2026 to date` on reopen; `Custom range` → `Back` preserves `2021`; late-arriving bounds open directly on a bookmarked `2021` range with `Part of 2021` checked; switching from a 6-year channel browsed to `2021` to a 1-year channel closes and resets `browsedYear`; `Audience` and `VideoDetail` preserve `listWindow` / `page`; flag off renders no picker).
- held: browsed-back layout, wrapping, dark mode, selected checkmark width, `en-US` locale, Audience layout, and `375x812` default no-scroll promise across 7 viewports (Attack 6: headless Chrome confirmed `375x812` default `617/617` on 2-, 3-, and 6-year channels, 0 label/date wraps or clips even on selected `Part of 2021` with `18 Sept to 31 Dec` and selected clipped `2024` at `320x568` and `641x900`, and 0 horizontal overflows).
- held: full headless Chrome browser walk on HEAD (Attack 8: `pnpm test:browser` passed all 277 steps with 0 CSP violations, including both `stillstats#529` steps at `1440x900` and `375x812`).
- cleared: `apps/site/test/screenshot/browser-walk.ts:8198` and `:8644-8818`, `Fetch.enable` inside the `stillstats#529` step has no matching `Fetch.disable` in its own `finally`, but runs inside `withPicker` → `withFlags`, whose `finally` at `:8198` always calls `await send('Fetch.disable')` before the next step.
- cleared: `apps/web/src/DateRangePicker.tsx:206-225`, React keys on `wideYears` (`year.name`) and `earlierYears` (`year.label`) cannot collide because `shownYear` is non-null only when `shown < last - 2`, so `shownYear` and `latestYear` always belong to distinct years, and `earlierYears` maps `[last - 1, last - 2]`.
- cleared: `apps/web/src/date-range-picker.ts:363` and `:389`, `yearOfMonthsOf` receiving `NaN` or malformed dates from URL params is unreachable through `App` because `route.ts:211-215` validates `from`/`to` via `customRangeOfDays` and falls back to `defaultVideoWindow` on any malformed date.
- cleared: `apps/web/src/date-range-picker.ts:361-379`, with `creationDay === null` browsing past year `100` to `0`/`-1` is pre-existing and untouched (already tracked as a LOW follow-up in `docs/reviews/stillstats-499/pre-pr-review-1.md`, Finding 3, and slightly narrowed here because `earlierYears` now uses `last - 1`/`last - 2` instead of `shown - 1`/`shown - 2`).

## Verdict

**Not ready to merge as-is.** One confirmed **MEDIUM** break (merge blocker):

- **Merge blocker (MEDIUM):** Finding 1 — `.date-picker-scroll` lacks `scroll-padding-block`, so browsing back to an older year and tabbing through the scrolled picker clips all `5px` off `:focus-visible` rings at `375x812`, `1280x720`, `375x667`, and `720x450`.
- **Follow-ups (LOW):** none.

## Remediation, 2026-12-16

Scope: finding 1 (MEDIUM), the only finding. The fix was checked against the approved layouts: every picker box (147 each) in six default states (1440x900 and 375x812, Last 28 days in light and dark, September 2026 pinned in light) measures the same to 0.01px before and after, none of them scrolls, and the 375x812 sheet still fits with no scroll (617px in 617px).

| Finding    | Commit                                                                                                            | Proof                                                                                                                                                                                                                                                                                                                                                                  | Comments added                                                                                   | Verify verdict      |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------- |
| 1 (MEDIUM) | `25b5fa29` stillstats#529 pre-PR review 1 finding 1: Keep focus rings whole when Tab scrolls the picker's choices | red→green: `pnpm test:browser`, step "browsed back to 2021, Tab and Shift+Tab show whole focus rings" at 375x812, 375x667 and 720x450 (rings 5px past the scroll box at all three -> passes, 280 steps); `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-529/repro/01-scroll-focus-ring-clip.ts` exit 1 (4, 5, 4 and 12 clipped) -> exit 0 | 0 in CSS; 1 walk step header and 1 helper doc, the file's convention; 1 line on `pressKey`'s doc | proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Finding 1, focus rings cut when Tab scrolls the choices' box: `scroll-padding-block: 0.5rem` on `.date-picker-scroll`, the brief's fix, shared by the desktop panel and the phone sheet. It changes no layout, so the phone block's 2px top padding and the stillstats#526 first-child padding stay as they are.
- The walk reaches the scrolling state with the stillstats#529 step's creation-day rewrite, and drops 1280x720: in the walk's page the panel has room for its 414px at that size and does not scroll, so 720x450 covers the desktop panel. The review's repro still covers 1280x720 and passes.
- The focus ring reading is one walk helper, `focusedRing`, shared with the stillstats#526 step.
