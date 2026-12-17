# Pre-PR review: stillstats#533 Compare a calendar pick with the matching earlier period (adversarial)

**Branch:** `stillstats-533-matching-comparison` vs `origin/main` (merge-base `e1d48978` Merge pull request #530 from nick-vogel/stillstats-529-latest-three-years)
**Reviewed at:** HEAD `44342dfb` (Merge remote-tracking branch 'origin/main' into stillstats-533-matching-comparison), clean working tree, 26 files total, +1828 / −268
**Reviewed against:** `nick-vogel/stillstats#533`, parent `nick-vogel/stillstats#493` (Decisions, item 3; Acceptance checks), `docs/research/filters-and-controls.md`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-16
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Pure computation, leap-cycle, extreme-year, lagging-history, multi-locale, and `$BASE` flag-off differential attacks ran directly under Node (`--experimental-strip-types`) against `packages/api-types/src/index.ts`, `apps/api/src/channel-history.ts`, `apps/web/src/card-change.ts`, `apps/web/src/channel-summary.ts`, and `apps/site/test/screenshot/stub-api.ts`. Interactive concurrency, failure paths, channel switching, saved-link stability, screen navigation, and malformed URL rendering ran in happy-dom via Vitest. Visual layout, focus-ring geometry, click/touch hit targets, popover stacking, and WCAG 2.1 sRGB contrast ratios ran in headless Google Chrome (CDP) against the built web app served by `apps/site/test/screenshot/stub-api.ts`. Runs used Node v26.3.0; `package.json` specifies `>=24.22.1 <25`, and pnpm printed an engine warning on each run.

| Check                                                                                                                                                                                                                                                       | Method                                                                                                                                                                                                                                                                                                                                       | Result                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: private-terms check on working tree                                                                                                                                                                                                                  | `pnpm check:private`                                                                                                                                                                                                                                                                                                                         | exit 0                                                                                                                                                                                                                                                |
| Setup: lint and workspace typecheck                                                                                                                                                                                                                         | `pnpm lint && pnpm typecheck`                                                                                                                                                                                                                                                                                                                | exit 0 (55 pre-existing Biome warnings in unrelated `docs/reviews/` repros; 0 errors)                                                                                                                                                                 |
| Setup: shared and web unit suites on HEAD                                                                                                                                                                                                                   | `pnpm exec vitest run packages/api-types/src/earlier-range.test.ts apps/web/src/earlier-words.test.ts apps/web/src/change-switch-dates.test.ts apps/web/src/earlier-line.test.ts apps/web/src/calendar-month-windows.test.ts apps/web/src/change-switch-focus.test.ts apps/web/src/card-change.test.ts apps/web/src/channel-summary.test.ts` | 8 files passed, 677 tests passed                                                                                                                                                                                                                      |
| Setup: API summary and stored-history suites on HEAD                                                                                                                                                                                                        | `pnpm exec vitest run apps/api/src/channel-history.test.ts apps/api/src/channel-summary.test.ts`                                                                                                                                                                                                                                             | 2 files passed, 162 tests passed                                                                                                                                                                                                                      |
| Setup / Attack 10: full headless Chrome browser walk on HEAD                                                                                                                                                                                                | `pnpm test:browser`                                                                                                                                                                                                                                                                                                                          | passed (280 steps, 0 CSP violations)                                                                                                                                                                                                                  |
| Attack 1: Off-state and on-state toggle contrast in light and dark mode on `.controls-bar` (`--bg`)                                                                                                                                                         | headless Chrome CDP canvas sRGB compositing (`01-toggle-off-contrast.ts`)                                                                                                                                                                                                                                                                    | **broke** (Finding 1: light off-state track `1.20:1`, thumb `1.35:1`; dark off-state track `1.43:1`, thumb `1.51:1`; WCAG 2.1 SC 1.4.11 requires `>= 3:1`)                                                                                            |
| Attack 2: Toggle pill touch target geometry, dead zones, wrapping, `:focus-visible` ring, and popover overlap across `1440x900`, `720x450`, `375x812`, `320x568`                                                                                            | headless Chrome CDP hit-testing and bounding-box audit (`02-toggle-touch-target.ts`)                                                                                                                                                                                                                                                         | **broke** (Finding 2: toggle `<input>` hit box is `40x24px`, 20px short of 44px height; 4px above/below pill and 12px pill-to-label gap miss `<label>` on both `375x812` and `1440x900`; wrapping, focus ring, and click toggling on track/name held) |
| Attack 3: Extreme low-year custom ranges (`0000`–`0099`, `1900`, `2000`, `2100`) on `earlierRangeOf`, `changeSwitchNameOf`, `changeSwitchDatesOf`, and `App`                                                                                                | Node script (`03-year-zero-earlier-range.ts`) + Vitest happy-dom `renderApp`                                                                                                                                                                                                                                                                 | **broke** (Finding 3: `0000-01-01..0000-12-31` yields `from: "00-1-01-01"` / `to: "0000-12-31"` and throws `RangeError: Invalid time value` inside `<ChangeSwitch>`; `daysInMonth(0, 2)` returns `28` instead of `29`)                                |
| Attack 4: 9-year leap-cycle sweep (`2020-01-01` through `2028-12-31`) on `last12months` and `last24months` (`earlierRangeOf`, `earlierDayMatching`, `isEqualDaysBefore`)                                                                                    | Node script against `packages/api-types/src/index.ts`                                                                                                                                                                                                                                                                                        | held (6,576 window-day pairs: 0 non-day outputs, 0 gaps/overlaps, 0 out-of-bounds or non-monotonic `earlierDayMatching` results)                                                                                                                      |
| Attack 5: `earlierHistoryDaysOf` lagging-history edge sweep (short/long months, leap day, zero-impression held days, internal gaps, `newestDay > newestHeld`, `purgeDate`, empty/unheld `daily`)                                                            | Node script against `apps/api/src/channel-history.ts`                                                                                                                                                                                                                                                                                        | held (10/10 cases returned expected bounds)                                                                                                                                                                                                           |
| Attack 6: Multi-locale sweep across 25 BCP 47 locales and all 27 `matchingEarlierExamples` rows on `changeSwitchNameOf`, `changeSwitchDatesOf`, and `earlierWordsOf`                                                                                        | Node script against `apps/web/src/card-change.ts`                                                                                                                                                                                                                                                                                            | held (675 locale-example combinations: 0 throws, 0 empty or `Invalid Date`/`NaN` strings)                                                                                                                                                             |
| Attack 7: Differential check against `$BASE` (`e1d48978`) with `release_date_range_picker` off across all legacy windows, custom shapes, and 7 channel-bounds shapes                                                                                        | Node differential script against `git show e1d48978:packages/api-types/src/days.ts`                                                                                                                                                                                                                                                          | held (0 diffs across all 77 window/range/bounds combinations)                                                                                                                                                                                         |
| Attack 8: `summaryViewOf` earlier-line gating and lagging-history card agreement across all `EarlierMatch` variants (`year`, `month`, `yearToDate`, `monthStart`, `months`, `undefined`) and empty `daily`                                                  | Node script against `apps/web/src/channel-summary.ts`                                                                                                                                                                                                                                                                                        | held (12/12 earlier-line cases matched `isEqualDaysBefore`; lagging November rendered `"28 of 30 days"` with history note)                                                                                                                            |
| Attack 9: Interactive concurrency (rapid on/off/on/off while reads are in flight), partial failure (`read_failed`), channel switch to awaiting-first-day channel, saved partial month after `lastProcessedDay` advances, and Audience/VideoDetail isolation | Vitest + happy-dom (`App`) and `stub-api.ts` HTTP contract check                                                                                                                                                                                                                                                                             | held (all 7 interactive scenarios and all 6 `stub-api.ts` HTTP checks including `withoutRevenueConsent` and flag-off parity passed)                                                                                                                   |
| Attacks cleared by reading                                                                                                                                                                                                                                  | see Reviewed and Dismissed                                                                                                                                                                                                                                                                                                                   | —                                                                                                                                                                                                                                                     |

**Overall:** The shared matching-comparison model (`packages/api-types/src/earlier-range.ts`), API read plan and lagging-history alignment (`apps/api/src/channel-summary.ts`, `apps/api/src/channel-history.ts`), flag-off identity against `$BASE`, earlier-line gating, multi-locale copy, and interactive concurrency all held under execution. However, adversarial testing in headless Chrome proved **two MEDIUM breaks** in the new toggle switch CSS (`apps/web/src/app.css`) — off-state track and thumb contrast falls to `1.20:1`–`1.51:1` in light and dark mode (failing WCAG 2.1 SC 1.4.11's `3:1` floor), and the toggle pill's `<input>` hit box is `40x24px` rather than `44px`, leaving dead tap zones directly around the pill and between the pill and label — plus **one LOW break** in `packages/api-types/src/earlier-range.ts` where year-`0000` custom URLs produce `"00-1-01-01"` and crash `<ChangeSwitch>`. Fix the two MEDIUM CSS breaks before merging; track the LOW year-`0000` break as a follow-up.

## Confirmed Issues

### 1. Off-state toggle track and thumb fail WCAG 2.1 SC 1.4.11 non-text contrast in light and dark mode — MEDIUM

- **Location:** `apps/web/src/app.css:1617-1636`
- **Attribution:** introduced (`git show e1d48978:apps/web/src/app.css | grep -n 'toggle-track'` returns no match; `git log --oneline --reverse -S'toggle-track' e1d48978..HEAD` points to `b4b41a73` `stillstats#533 Compare a calendar pick with the matching earlier period`).
- **Real-world trigger:** Any creator in light or dark mode who turns the Change switch off (or loads a channel with `compareToEarlierRange: false` saved) sees the off-state toggle pill drawn with `--line` fill and `--line` border against the `--bg` controls bar (`1.20:1` light, `1.43:1` dark) and a `--bg-end` thumb with a `--line` border against `--line` (`1.35:1` light, `1.51:1` dark), making the control boundary and thumb position nearly invisible on low-contrast displays or to low-vision users.

**Evidence** —

```css
/* apps/web/src/app.css:1617-1636 */
.toggle-track {
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--line);
  pointer-events: none;
}

.toggle-track::before {
  content: "";
  position: absolute;
  top: 50%;
  inset-inline-start: 0.125rem;
  width: 1.0625rem;
  height: 1.0625rem;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: var(--bg-end);
  translate: 0 -50%;
  transition: translate 120ms ease;
}
```

**Failure mode** — Unchecked `.toggle-track` and `.toggle-track::before` use `--line` for both the track fill and the borders of the track and thumb, so neither the pill boundary nor the thumb boundary reaches WCAG 2.1 SC 1.4.11's `3:1` non-text contrast minimum against adjacent surfaces. Proved by executing `node docs/reviews/stillstats-533/repro/01-toggle-off-contrast.ts` in headless Chrome:

- Light mode off-state: track vs `.controls-bar` (`--bg`) = `1.20:1`; thumb (`--bg-end`) vs track (`--line`) = `1.35:1`.
- Dark mode off-state: track vs `.controls-bar` (`--bg`) = `1.43:1`; thumb (`--bg-end`) vs track (`--line`) = `1.51:1`.

**Recommended fix** —

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -1615,7 +1615,7 @@
 }
 
 .toggle-track {
-  border: 1px solid var(--line);
+  border: 1px solid var(--ink-soft);
   border-radius: 999px;
   background: var(--line);
   pointer-events: none;
@@ -1628,7 +1628,7 @@
   inset-inline-start: 0.125rem;
   width: 1.0625rem;
   height: 1.0625rem;
-  border: 1px solid var(--line);
+  border: 1px solid var(--ink-soft);
   border-radius: 50%;
   background: var(--bg-end);
   translate: 0 -50%;
```

**Remediation brief**

- **Design intent:** The toggle switch uses existing visual-system tokens in both light and dark themes (`#533`: "It uses the app's own tokens, in light and dark"). Changing the off-state borders on `.toggle-track` and `.toggle-track::before` from `--line` to `--ink-soft` preserves the muted `--line` off-track fill and `--bg-end` thumb fill while lifting every interactive boundary above WCAG 2.1 SC 1.4.11 (`3:1`): measured in Chrome, `--ink-soft` against `--bg` scores `6.36:1` (light) and `9.06:1` (dark), `--ink-soft` against `--line` scores `5.30:1` (light) and `6.33:1` (dark), and `--ink-soft` against `--bg-end` scores `7.15:1` (light) and `9.56:1` (dark). The checked (on) rules at `apps/web/src/app.css:1638-1647` already override both `border-color` values to `--accent` and `--on-accent`, so the on-state (`5.73:1` light, `8.33:1` dark) is unaffected, and keeping `1px solid` borders preserves forced-colours visibility.
- **Full surface:** `apps/web/src/app.css:1617-1636` (`.toggle-track` and `.toggle-track::before`).
- **Must preserve:** Checked toggle appearance (`--accent` track and `--on-accent` thumb at `apps/web/src/app.css:1638-1647`), `:focus-visible` outline (`apps/web/src/app.css:1649-1652`), token-only colours (no hard-coded hex/rgb), `1px` border width (no box-size shift), forced-colours border visibility, and `pnpm test:browser`.
- **Do not touch:** Do not modify `--line` or `--ink-soft` in `packages/visual-system/src/styles.css` (shared across the entire site and web app) and do not alter `.list-switch` checkbox styles used when `release_date_range_picker` is off.
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-533/repro/01-toggle-off-contrast.ts` (currently exits `1` with `1.20:1`/`1.35:1` light and `1.43:1`/`1.51:1` dark; must exit `0` after the fix).

### 2. Toggle pill touch target is 40×24 px (not 44 px) and leaves a 12 px dead gap beside the label — MEDIUM

- **Location:** `apps/web/src/app.css:1601-1615`
- **Attribution:** introduced (`git show e1d48978:apps/web/src/app.css | grep -n 'toggle-switch'` returns no match; `git log --oneline --reverse -S'toggle-track' e1d48978..HEAD` points to `b4b41a73` `stillstats#533 Compare a calendar pick with the matching earlier period`).
- **Real-world trigger:** A creator on a phone (`375x812`) or touch device tapping the toggle pill slightly above or below the 24px-tall track (still inside the 44px touch band), or tapping in the 12px horizontal space between the pill and the bold switch name, hits `.toggled-hint` instead of the `<input>` or `<label>` and nothing toggles.

**Evidence** —

```css
/* apps/web/src/app.css:1601-1615 */
.toggle-switch input,
.toggle-track {
  position: absolute;
  inset-inline-start: 0;
  top: 50%;
  width: 2.5rem;
  height: 1.5rem;
  margin: 0;
  translate: 0 -50%;
}

.toggle-switch input {
  z-index: 1;
  opacity: 0;
}
```

**Failure mode** — `.toggled-hint` reserves `padding-inline-start: 3.25rem` (`52px`) for the toggle on the left, so `<label class="list-switch toggle-switch">` (whose `min-height: 2.75rem` keeps the 44px height) starts at `x + 52px` and covers only the text column, not the toggle pill. Because `.toggle-switch input` shares `width: 2.5rem; height: 1.5rem` (`40x24px`) with `.toggle-track`, tapping the pill region only registers inside `40x24px`, contradicting `apps/web/src/app.css:1586-1587`, `docs/research/filters-and-controls.md:243` ("room for a 44 pixel touch target"), and `#493`'s phone touch acceptance check. Proved by executing `node docs/reviews/stillstats-533/repro/02-toggle-touch-target.ts`: at both `375x812` and `1440x900`, the `<input>` bounding box is `40x24px`, and `document.elementFromPoint` 4px above the track, 4px below the track, and 6px right of the track all hit `<div class="hinted-switch toggled-hint">` (`hitsLabel: false`).

**Recommended fix** —

```diff
--- a/apps/web/src/app.css
+++ b/apps/web/src/app.css
@@ -1603,18 +1603,20 @@
   position: absolute;
   inset-inline-start: 0;
   top: 50%;
-  width: 2.5rem;
-  height: 1.5rem;
   margin: 0;
   translate: 0 -50%;
 }
 
 .toggle-switch input {
   z-index: 1;
+  width: 3.25rem;
+  height: 2.75rem;
   opacity: 0;
 }
 
 .toggle-track {
+  width: 2.5rem;
+  height: 1.5rem;
   border: 1px solid var(--line);
   border-radius: 999px;
   background: var(--line);
```

**Remediation brief**

- **Design intent:** The native `<input type="checkbox" role="switch">` is laid transparently over the left gutter of `.toggled-hint` while `.toggle-track` renders the visible `40x24px` pill and carries `:focus-visible`. Separating their dimensions lets `.toggle-switch input` span the full `3.25rem` (`52px`) left padding and `2.75rem` (`44px`) touch height centered vertically on `.toggled-hint`, joining seamlessly with `<label>` at `x + 52px` so there is no dead tap zone above, below, or beside the pill. Because `.toggled-hint` is always at least `2.75rem` (`44px`) tall even while `hint` is `null` (via `.toggle-switch { min-height: 2.75rem }`), the `44px` input never overflows `.toggled-hint` vertically, never covers `.toggle-switch-name` or `.switch-hint` (which start at `x + 52px`), and keeps the `:focus-visible` outline tightly sized to `.toggle-track`.
- **Full surface:** `apps/web/src/app.css:1601-1622` (`.toggle-switch input` and `.toggle-track`).
- **Must preserve:** Visual `2.5rem x 1.5rem` pill dimensions and `:focus-visible` outline on `.toggle-track`, `pointer-events: none` on `.toggle-track`, `cursor: pointer` inherited from `.list-switch input` (`apps/web/src/app.css:1566`), text selectability on `.switch-hint`, focus stability across `hint: null` ↔ `string` (`apps/web/src/change-switch-focus.test.ts`), and `pnpm test:browser`.
- **Do not touch:** Do not move `<p class="switch-hint">` inside `<label>` (the dates must stay the switch's `aria-describedby` description, never part of its accessible name, pinned by `apps/web/src/change-switch-dates.test.ts:156`).
- **Proof:** `pnpm --filter @creator-analytics/web build && node docs/reviews/stillstats-533/repro/02-toggle-touch-target.ts` (currently exits `1` with `40x24px` and all three boundary probes missing `<label>`; must exit `0` after the fix).

### 3. Year-0000 custom ranges produce a malformed earlier date (`00-1-01-01`) and crash `<ChangeSwitch>`, and `daysInMonth` maps years 0–99 to 1900–1999 — LOW

- **Location:** `packages/api-types/src/earlier-range.ts:27-44`
- **Attribution:** introduced (`packages/api-types/src/earlier-range.ts` did not exist on `$BASE` `e1d48978`; added in `b4b41a73` `stillstats#533 Compare a calendar pick with the matching earlier period`). Verified against `$BASE`: on `$BASE` (`e1d48978`), `earlierRangeOf({ from: '0000-01-01', to: '0000-12-31' })` did not throw in `longRangeOf`, and on HEAD with `release_date_range_picker` off `renderApp('?window=custom&from=0000-01-01&to=0000-12-31')` renders with no error; on HEAD with `release_date_range_picker` on, `<ChangeSwitch>` throws `RangeError: Invalid time value` and trips `ChunkErrorBoundary`.
- **Real-world trigger:** Hand-editing or visiting a crafted URL such as `?window=custom&from=0000-01-01&to=0000-12-31` or `?window=custom&from=0000-01-01&to=0000-01-31` with `release_date_range_picker` on (no picker UI or real YouTube channel produces year `0000`). **LOW, capped:** no plausible organic user path; upgrade to MEDIUM if any saved link or external integration generates year-`0000` custom URLs.

**Evidence** —

```ts
/* packages/api-types/src/earlier-range.ts:27-44 */
function partsOf(day: string): [number, number, number] {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return [year, month, date]
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function dayOf(year: number, month: number, date: number): string {
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(date).padStart(2, '0'),
  ].join('-')
}
```

**Failure mode** — `customRangeOfDays` accepts any 4-digit valid calendar date, including `0000-01-01..0000-12-31` and `0000-02-01..0000-02-29`. When `monthsBefore('0000-01-01', 12)` computes `targetYear = -1`, `dayOf(-1, 1, 1)` calls `String(-1).padStart(4, '0')` → `"00-1-01-01"`, which is not a valid ISO date: `partsOf("00-1-01-01")` splits on `'-'` into `[0, 1, 1]` (producing `to: "0000-12-31"` instead of year `-1`), and `dateTextOf` (`apps/web/src/card-change.ts:165`) throws `RangeError: Invalid time value` during `<ChangeSwitch>`'s first render before `useRangeFallback` can redirect back to `last28`. Separately, `Date.UTC(0, 2, 0)` maps years `0..99` to `1900..1999`, returning `28` (for non-leap 1900) instead of `29` (for leap year `0000`), misclassifying `0000-02-01..0000-02-29` as `monthStart` instead of `month`. Proved by executing `node docs/reviews/stillstats-533/repro/03-year-zero-earlier-range.ts` and verified in Vitest happy-dom `renderApp('?window=custom&from=0000-01-01&to=0000-12-31')`.

**Recommended fix** —

```diff
--- a/packages/api-types/src/earlier-range.ts
+++ b/packages/api-types/src/earlier-range.ts
@@ -25,19 +25,22 @@ export type EarlierRange = CustomRange & { match?: EarlierMatch }
 
 /** A day's year, month (1 to 12) and day of the month. */
 function partsOf(day: string): [number, number, number] {
-  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
-  return [year, month, date]
+  const match = /^(-?\d+)-(\d{2})-(\d{2})$/.exec(day)
+  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 1, 1]
 }
 
 /** How many days a month of a year has, the month 1 to 12. */
 function daysInMonth(year: number, month: number): number {
-  return new Date(Date.UTC(year, month, 0)).getUTCDate()
+  const date = new Date(0)
+  date.setUTCFullYear(year, month, 0)
+  return date.getUTCDate()
 }
 
 /** A YYYY-MM-DD day from its parts. */
 function dayOf(year: number, month: number, date: number): string {
+  const yearText =
+    year < 0 ? `-${String(-year).padStart(6, '0')}` : String(year).padStart(4, '0')
   return [
-    String(year).padStart(4, '0'),
+    yearText,
     String(month).padStart(2, '0'),
     String(date).padStart(2, '0'),
   ].join('-')
```

**Remediation brief**

- **Design intent:** `earlierRangeOf` converts YYYY-MM-DD strings to `(year, month, date)` tuples and back when stepping months backward. Using `date.setUTCFullYear(year, month, 0)` avoids JavaScript's `0..99` → `1900..1999` coercion in `Date.UTC`; formatting negative years as ISO 8601 extended `-YYYYYY-MM-DD` and parsing them with `/^(-?\d+)-(\d{2})-(\d{2})$/` keeps every emitted string parseable by `Date.parse`, `new Date(\`${day}T00:00:00Z\`)`, `Intl.DateTimeFormat`, and lexicographic comparison against any 4-digit `creationDay` (`'-000001-...' < '0000-...' < '2019-...'`), so `<ChangeSwitch>`renders cleanly until the API's`invalid_range`triggers`useRangeFallback`.
- **Full surface:** `packages/api-types/src/earlier-range.ts:27-44` (`partsOf`, `daysInMonth`, `dayOf`).
- **Must preserve:** All 4-digit year behaviour (`1000`–`9999`), all rows of `matchingEarlierExamples`, and `packages/api-types/src/earlier-range.test.ts` and `apps/web/src/earlier-words.test.ts`.
- **Do not touch:** Do not alter `customRangeOfDays` or `isDayText` in `packages/api-types/src/days.ts` (widening or narrowing URL date acceptance is out of scope for `#533`).
- **Proof:** `node docs/reviews/stillstats-533/repro/03-year-zero-earlier-range.ts` (currently exits `1` on `earlier.from "00-1-01-01"`; must exit `0` after the fix).

## Reviewed and Dismissed

- held: 9-year leap-cycle sweep (`2020-01-01` through `2028-12-31`) on `last12months` and `last24months` (Attack 4: 6,576 window-day pairs in Node produced 0 non-day outputs, 0 gaps/overlaps between `earlier.to` and `selected.from`, and 0 out-of-bounds or non-monotonic `earlierDayMatching` results).
- held: `earlierHistoryDaysOf` lagging-history edge sweep (Attack 5: 10/10 cases in Node — lagging November, zero-impression held days, complete November, internal gap + lag, ended channel `purgeDate`, Free gap `newestDay > newestHeld`, March lagging against short February, 2025 lagging at 28 February against leap 2024, empty `daily`, and unheld `daily` — returned exact expected ranges).
- held: multi-locale sweep across 25 BCP 47 locales including `en-GB`, `en-US`, `fr-FR`, `de-DE`, `ja-JP`, `zh-CN`, `ar-EG`, `he-IL`, and `ky` (Attack 6: all 675 locale × `matchingEarlierExamples` combinations produced non-empty strings with 0 throws and 0 `Invalid Date`/`NaN` outputs).
- held: `$BASE` (`e1d48978`) differential identity with `release_date_range_picker` off (Attack 7: 0 differences across all 77 legacy window, custom-range, and bounds combinations including young channels, awaiting-first-day channels, and `creationDay: null`).
- held: `summaryViewOf` earlier-line gating and lagging-history card agreement (Attack 8: 12/12 `EarlierMatch` combinations matched `isEqualDaysBefore` — drawing the line for equal contiguous periods like August vs July, January 2026 vs December 2025, 2023 vs 2022, and Last 12 months through 2026-12-12, and omitting it for 2025 vs 2024, November vs October, 1–12 December, 2026 YTD, Last 12 months through 2025-02-28, and empty `daily`).
- held: interactive concurrency, failure paths, channel switching, saved-link stability, screen isolation, and `stub-api.ts` HTTP contract (Attack 9: rapid on/off/on/off while reads are in flight kept Change off and dates visible; `read_failed` left summary usable and spoke `"2024 unavailable"`; switching to an awaiting-first-day channel hid the switch cleanly; saved `2026-12-01..2026-12-12` stayed `"Compare to November’s first 12 days"` after `lastProcessedDay` advanced to `2027-01-15`; Audience and VideoDetail showed no switch; `stub-api.ts` preserved `match` under `withoutRevenueConsent` and dropped it with the flag off).
- held: full headless Chrome browser walk on HEAD (Attack 10: `pnpm test:browser` passed all 280 steps with 0 CSP violations).
- cleared: `apps/web/src/Switch.tsx:48`, rendering `<Switch look="toggle" />` without `hint` omits `.toggled-hint`'s `position: relative` wrapper, but `Switch` is an internal component and its sole `look: 'toggle'` caller (`apps/web/src/ChangeSwitch.tsx:35-37`) always passes `hint: string | null`, never `undefined`.
- cleared: `apps/web/src/channel-summary.ts:371-376`, on `last24months` ending on a leap day (`2024-02-29`), `selected` (`2022-03-01..2024-02-29`) and `earlier` (`2020-02-29..2022-02-28`) are both 731 contiguous days so `isEqualDaysBefore` draws the earlier line shifted by one calendar day (day `k` on day `k`) while matching the card total over all 731 days — which matches `#533`'s explicit split ("whenever the earlier period isn't simply the same number of days just before it, so the card and the line never disagree"; per-date pairing is `#534`).
- cleared: `apps/web/src/card-change.ts:134`, `changeSwitchNameOf` returns `"Compare to the previous 28 days"` while `bounds === null` on day-count windows (and `null` on `last12months`/`last24months`) — intentional and pinned by `apps/web/src/change-switch-focus.test.ts` (`#520`) and `apps/web/src/calendar-month-windows.test.ts:300` (`#522`).
- cleared: `apps/web/src/channel-summary.ts:333`, on a lagging November (`28 of 30 days`) the Impressions and CTR cards show `"28 of 30 days"` while spoken Change still names `"October 2026"` — pre-existing behaviour shared with lagging `Last 28 days` on `$BASE`, and `#533` explicitly locks `earlierWordsOf` to Nick's word-for-word approved strings (`apps/web/src/card-change.ts:32-33`).

## Verdict

**Not ready to merge as-is.** Three breaks proved by execution — **2 MEDIUM** (merge blockers) and **1 LOW** (follow-up):

- **Merge blockers (MEDIUM):** Finding 1 (off-state toggle track and thumb contrast at `1.20:1`–`1.51:1` in light and dark mode) and Finding 2 (toggle pill touch target `40x24px` with 12px dead gap beside the label), both in `apps/web/src/app.css`.
- **Follow-up (LOW):** Finding 3 (year-`0000` custom range malformed earlier date and `daysInMonth(0, 2)` leap-year coercion in `packages/api-types/src/earlier-range.ts`).

## Remediation, 2026-12-16

| Finding    | Commit                                                  | Proof                                                                                                                                                                                                                                                                                                                              | Comments added                                                                                                                                                                              | Verify verdict                    |
| ---------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1 (MEDIUM) | `5931ce0b` Draw the Change toggle's off state at 3:1    | red→green: `pnpm test:browser`, step "the Change toggle keeps 3:1 against the bar and its track, off and on". Off before: 1.20:1 track, 1.35:1 thumb (light), 1.43:1, 1.51:1 (dark). Off after: 6.36:1, 5.30:1 (light), 9.06:1, 6.33:1 (dark). On unchanged: 5.73:1, 5.73:1 (light), 8.33:1, 8.33:1 (dark)                         | 17 walk lines: the header's contract sentence and the step descriptions the walk carries for every step, the helper's caller-restores note, and the headless Chrome device-scale workaround | proved by execution               |
| 2 (MEDIUM) | `54c9b527` Give the Change toggle a 44px place to press | red→green: `pnpm test:browser`, steps "the Change toggle takes a press anywhere in its 44px place" at 1440x900 and 375x812. Before: switch box 40x24px, 332 of 598 points across the toggle's place missed the label, presses 4px above and 6px past the track did nothing. After: 52x44px, 0 misses, both presses turn the switch | 9 walk lines (header and step description); the CSS block comment was corrected, not added to                                                                                               | proved by execution               |
| 3 (LOW)    | not worked                                              | —                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                                                                                           | deferred: LOW tail, per the skill |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Contrast and hit area are proved in `apps/site/test/screenshot/browser-walk.ts` on what Chrome renders, never on CSS values (`.claude/rules/testing.md`, rule 2). Contrast reads a `Page.captureScreenshot` of the toggle's place back through a canvas in the page, as the walk's grayscale step reads pixels; the strongest pixel across an edge against the colour beside it.
- Headless Chrome 159 never answers `Page.captureScreenshot` once `Emulation.setDeviceMetricsOverride` sets a device scale of 2, so the contrast step keeps the 1440x900 scale of 1 and takes a clip at `scale: 2`, which keeps each 1px edge whole in 2 pixels.
- The repros under `repro/` stay as the reviewer wrote them; the walk steps are their suite form.
