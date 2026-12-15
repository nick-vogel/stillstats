# Pre-PR review: stillstats#497 The Change switch gives its earlier dates (adversarial)

**Branch:** `stillstats-497-earlier-dates-under-the-switch` vs `origin/main` (merge-base `ee6e372b` Merge pull request #504 from nick-vogel/stillstats-496-last-12-and-24-months)
**Reviewed at:** HEAD `cea2b8a7` (stillstats#497 review pass 1 finding 5: the switch's dates for Last 365 days across a leap day), clean working tree, 12 files total, +488 / −60
**Reviewed against:** `nick-vogel/stillstats#497`, its parent `nick-vogel/stillstats#493` (Decisions, Nick, 2026-12-14, items 1 to 3), PR `nick-vogel/stillstats#513`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-14
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                                  | Method                                                                                                                                                                                                                                                             | Result                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Setup: private-terms check, commits, tree and PR #513 title and body                                                                                                                                                   | `pnpm check:private --range origin/main..HEAD`, `pnpm check:private`, `gh pr view 513 ... \| pnpm check:private --stdin`                                                                                                                                           | passed (exit 0, each)                            |
| Setup: lint and typecheck                                                                                                                                                                                              | `pnpm lint`, `pnpm typecheck`                                                                                                                                                                                                                                      | passed (exit 0, each)                            |
| Setup: targeted unit and API earlier-range tests on branch head                                                                                                                                                        | `pnpm exec vitest run packages/api-types/src/days.test.ts apps/web/src/change-switch-dates.test.ts apps/web/src/card-change.test.ts apps/web/src/calendar-month-windows.test.ts` and `apps/api/src/channel-summary.test.ts` earlier-range + month-window describes | passed (4 files, 514 tests; 33 API tests passed) |
| Attack 1: `longRangeOf` across 102 ICU locales and 4 range shapes (same-day, same-month, cross-month, cross-year)                                                                                                      | plain `node` script importing `apps/web/src/processing.ts`, 408 checks                                                                                                                                                                                             | held                                             |
| Attack 2: Change switch DOM stability and keyboard focus retention when `bounds` arrive on initial load (`?window=last28`)                                                                                             | `repro/switch-focus-on-bounds.test.ts` in happy-dom                                                                                                                                                                                                                | **broke** (Issue 2)                              |
| Attack 3: young channel (`creationDay` inside window) and brand-new channel (`creationDay > lastProcessedDay`) on day-count calendar windows (`last28`, `last90`), switch label vs earlier dates and API earlier range | `repro/young-channel-switch-label.test.ts` in happy-dom                                                                                                                                                                                                            | **broke** (Issue 1)                              |
| Attack 4: early-year custom range URLs (`from=0001-01-01&to=2026-12-12`, `from=0000-01-01&to=0000-01-01`)                                                                                                              | `repro/early-year-custom-dates.test.ts` in happy-dom                                                                                                                                                                                                               | **broke** (Issue 3)                              |
| Attack 5: out-of-bounds custom range URL (`?window=custom&from=2027-01-01&to=2027-01-31`)                                                                                                                              | happy-dom run of App                                                                                                                                                                                                                                               | held                                             |
| Attack 6: exhaustive `calendarReadRangeOf` and `earlierRangeOf` check across 2012-01-01 to 2040-12-31, 6 windows, 5 creation days each                                                                                 | plain `node` script importing `packages/api-types/src/index.ts`, 317,790 checks                                                                                                                                                                                    | held                                             |
| Attack 7: concurrency — late first-channel response landing after switching to a second channel with a different `lastProcessedDay`                                                                                    | happy-dom run of App with held fetch on channel 1                                                                                                                                                                                                                  | held                                             |
| Attack 8: concurrency — rapid switch toggles, failed preference save, and opening Custom range popover without clicking Apply                                                                                          | happy-dom run of App                                                                                                                                                                                                                                               | held                                             |
| Attack 9: failure paths — summary fails (bounds from video list), both summary and videos fail (rolling vs custom), and `creationDay: null`                                                                            | happy-dom run of App                                                                                                                                                                                                                                               | held                                             |
| Attack 10: contract and scope — non-calendar windows (`lifetime`, `first1`..`first365`), Audience, and VideoDetail                                                                                                     | happy-dom run of App, 8 routes                                                                                                                                                                                                                                     | held                                             |
| Attack 11: `apps/web` and `packages/api-types` suites under `staging.json` and `production.json` flag values                                                                                                           | `STILLSTATS_SUITE_FLAGS="$(jq -c . apps/api/flags/staging.json)" pnpm exec vitest run --reporter=dot apps/web packages/api-types`, repeated with `production.json`                                                                                                 | held (107 files, 4,216 tests passed, each)       |
| Attack 12: real headless Chrome layout and truncation check at 1440px and 375px                                                                                                                                        | headless Chrome measuring `apps/web/src/app.css` `.controls-bar` + `.hinted-switch` + `.switch-hint`                                                                                                                                                               | held                                             |
| Attacks cleared by reading                                                                                                                                                                                             | see Reviewed and Dismissed                                                                                                                                                                                                                                         | 7 cleared                                        |

**Overall:** The shared `calendarReadRangeOf` and `earlierRangeOf` math, `longRangeOf` formatting across 102 locales, concurrency and failure paths, real-browser layout at 1440px and 375px, and the web and api-types suites under staging and production flags all held. Three attacks broke: one MEDIUM merge blocker where a young or newly created channel on day-count calendar windows (`last7`, `last28`, `last90`, `last365`) shows an unclipped label such as "Compare to the previous 28 days" directly above a 10-day range or a single day; and two LOW follow-ups — keyboard focus loss when `bounds` land because `Switch` changes its root element from `<label>` to `<div>`, and corrupted pre-AD dates rendered on hand-edited early-year custom range URLs.

## Confirmed Issues

### 1. On a young or newly created channel, the Change switch label contradicts the clipped earlier dates shown directly under it — MEDIUM

- **Location:** `apps/web/src/card-change.ts:118`
- **Attribution:** pre-existing, exposed. `git show ee6e372b:apps/web/src/card-change.ts` already returned `` `Compare to ${previousOf(videoWindowDays[window], locale)}` `` for `last7`, `last28`, `last90`, and `last365` (base line 118), ignoring `bounds.creationDay`. On the base, the switch showed no dates under its name, so the mismatch with the API's clipped earlier range was hidden on the control. Commit `a9b6c890` (`stillstats#497 The Change switch gives its earlier dates`) places the clipped earlier dates directly under the label, exposing the contradiction on sight.
- **Real-world trigger:** Any creator connecting a channel younger than the active day-count window (under 28 days old on the default `last28`, under 90 days old on `last90`, or created within the last ~4 days so `creationDay > lastProcessedDay`) with `release_date_range_picker` and `release_card_comparison` on sees `"Compare to the previous 28 days"` directly above a shorter span (e.g. `"23 November to 2 December 2026"`, 10 days) or a single date (`"14 December 2026"`). MEDIUM: a direct self-contradiction on the control this ticket modifies, reached on a real user path named in `stillstats#493` Acceptance checks ("Cover a young channel, a channel awaiting its first processed day") and Decisions item 2 ("The Change switch's day count follows the resolved range"), while cards still show `"Too new"` rather than wrong analytics numbers. No cap applies.

**Evidence**

```ts
// apps/web/src/card-change.ts:103-119
export function changeSwitchNameOf(
  { window, range }: Route,
  bounds: RangeBounds | null = null,
  locale?: string,
): string | null {
  if (!isCalendarWindow(window)) return null
  if (window === 'custom') {
    return range ? `Compare to ${previousOf(daysFrom(range.from, range.to) + 1, locale)}` : null
  }
  if (isCalendarMonthWindow(window)) {
    if (!bounds) return null
    const resolved = calendarWindowRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
    const days = daysFrom(resolved.from, resolved.to) + 1
    return days >= 1 ? `Compare to ${previousOf(days, locale)}` : null
  }
  return `Compare to ${previousOf(videoWindowDays[window], locale)}`
}
```

**Failure mode** — Executed in `repro/young-channel-switch-label.test.ts`:

- `last28`, `lastProcessedDay: '2026-12-12'`, `creationDay: '2026-12-03'` (10-day-old channel): `changeSwitchDatesOf` and the API's `earlierRangeOf(calendarReadRangeOf(...))` resolve to 10 days (`"23 November to 2 December 2026"`), while the switch label directly above it renders `"Compare to the previous 28 days"`.
- `last28`, `lastProcessedDay: '2026-12-12'`, `creationDay: '2026-12-15'` (channel awaiting first processed day): `changeSwitchDatesOf` and the API resolve to 1 day (`"14 December 2026"`), while the switch label directly above it renders `"Compare to the previous 28 days"`.
- `last90`, `lastProcessedDay: '2026-12-12'`, `creationDay: '2026-11-13'` (30-day-old channel): description renders `"14 October to 12 November 2026"` (30 days), while the label renders `"Compare to the previous 90 days"`.

**Recommended fix**

```diff
--- a/apps/web/src/card-change.ts
+++ b/apps/web/src/card-change.ts
@@
   if (isCalendarMonthWindow(window)) {
     if (!bounds) return null
     const resolved = calendarWindowRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
     const days = daysFrom(resolved.from, resolved.to) + 1
     return days >= 1 ? `Compare to ${previousOf(days, locale)}` : null
   }
-  return `Compare to ${previousOf(videoWindowDays[window], locale)}`
+  const resolved =
+    bounds && calendarReadRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
+  const days = resolved ? daysFrom(resolved.from, resolved.to) + 1 : videoWindowDays[window]
+  return `Compare to ${previousOf(days, locale)}`
 }
```

The removed unconditional `videoWindowDays[window]` return is preserved as the fallback whenever `bounds` is `null` (initial render before bounds arrive, or callers omitting `bounds`). The fix is pure and introduces no failure path: `calendarReadRangeOf` always returns `from <= to`, so `days >= 1`.

**Remediation brief**

- **Design intent:** The Change switch's label (`changeSwitchNameOf`) and its description (`changeSwitchDatesOf`) describe the same **Earlier range** that the API computes (`apps/api/src/calendar-range.ts:82,158` via `earlierRangeOf(calendarReadRangeOf(...))`). On `last12months` and `last24months`, `changeSwitchNameOf` already clips the day count to `bounds.creationDay`; extending the same `bounds` clipping via `calendarReadRangeOf` to `last7`, `last28`, `last90`, and `last365` keeps the label's day count equal to the description's span and the API's earlier range once `bounds` are known, while keeping the nominal day count before `bounds` land.
- **Full surface:** `apps/web/src/card-change.ts:118` (the change) and its JSDoc at `apps/web/src/card-change.ts:94-102` (note that day-count calendar windows also follow the resolved range once `bounds` are known). Callers requiring no change: `apps/web/src/ChangeSwitch.tsx:26` already passes `bounds`. Add unit/app coverage in `apps/web/src/change-switch-dates.test.ts` asserting both the label and description on a young channel (e.g. 10-day-old on `last28`) and a channel created after `lastProcessedDay`.
- **Must preserve:** Returning `"Compare to the previous 7/28/90/365 days"` before `bounds` land (`bounds === null`) and for any channel older than the window (`apps/web/src/card-change.test.ts`, `apps/web/src/change-switch-dates.test.ts`). Returning `null` on `lifetime`, windows after publish, and `last12months`/`last24months` before `bounds` land (`apps/web/src/calendar-month-windows.test.ts:281-295`).
- **Do not touch:** The `isCalendarMonthWindow(window)` branch at `apps/web/src/card-change.ts:112-117` and `apps/web/src/calendar-month-windows.test.ts:297-311` (which currently pins `null` for `last12months` when `creationDay > lastProcessedDay`, tracked separately as `stillstats#496` pre-PR review Issue 1; see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-497/repro/vitest.config.ts --root .` Now: `young-channel-switch-label.test.ts` fails all 3 cases (`expected 'Compare to the previous 28 days' to be 'Compare to the previous 10 days'`, `'Compare to the previous day'`, and `90` vs `30`). After: all 3 cases pass.

### 2. The Change switch unmounts and drops keyboard focus when channel bounds arrive — LOW

- **Location:** `apps/web/src/Switch.tsx:34-42` and `apps/web/src/ChangeSwitch.tsx:28-32`
- **Attribution:** introduced. `git show ee6e372b:apps/web/src/Switch.tsx` returned `<label className="list-switch">` when `hint === undefined` and `<div className="hinted-switch">` otherwise (base lines 34-42), while every caller on the base passed either no `hint` (`ChangeSwitch.tsx`, `EditLayoutBar.tsx`, `VideoList.tsx`) or a constant string (`Settings.tsx:353`). Commit `a9b6c890` (`stillstats#497 The Change switch gives its earlier dates`, `git log -S'changeSwitchDatesOf' ee6e372b..HEAD`) introduced `{...(dates === null ? {} : { hint: dates })}` in `apps/web/src/ChangeSwitch.tsx:32`, making `ChangeSwitch` the first caller whose `hint` transitions at runtime from `undefined` (before `bounds` arrive or right after switching channels) to a string (once `bounds` arrive).
- **Real-world trigger:** With `release_date_range_picker` and `release_card_comparison` on, a keyboard user opens the channel summary on the default `last28` (or `last7`, `last90`, `last365`) or switches channels in the sidebar, and tabs onto the Change switch while the summary and video-list requests are in flight; when `bounds` arrive, React unmounts `<label><input role="switch"/></label>` and mounts `<div className="hinted-switch"><label><input role="switch"/></label><p .../></div>`, dropping focus to `document.body`. LOW: transient focus loss during an async loading window, flag-gated (`release_date_range_picker` is `false` in production), with no wrong data or lost state. No cap applies.

**Evidence**

```tsx
// apps/web/src/ChangeSwitch.tsx:28-33
  const dates = dateRangePicker ? changeSwitchDatesOf(route, bounds) : null
  return (
    <Switch
      label={name}
      {...(dates === null ? {} : { hint: dates })}
      checked={compareToEarlierRangeOf(saved)}
```

```tsx
// apps/web/src/Switch.tsx:34-42
  if (hint === undefined) return control
  return (
    <div className="hinted-switch">
      {control}
      <p className="switch-hint" id={hintId}>
        {hint}
      </p>
    </div>
  )
```

**Failure mode** — Executed in `repro/switch-focus-on-bounds.test.ts`: on `?window=last28` with `GET /api/channels/c-1/summary` and `GET /api/channels/c-1/videos` held, the Change switch renders without `aria-describedby` and takes focus (`document.activeElement === before`). When the held responses release and `bounds` populate (`"18 October to 14 November 2026"`), `after !== before` (a new `<input>` element was mounted) and `document.activeElement` is no longer on the switch.

**Recommended fix**

```diff
--- a/apps/web/src/Switch.tsx
+++ b/apps/web/src/Switch.tsx
@@
   hint,
   checked,
   onChange,
 }: {
   label: string
-  hint?: string
+  hint?: string | null
   checked: boolean
   onChange: (on: boolean) => void
 }) {
   const hintId = useId()
+  const hasHint = typeof hint === 'string'
   const control = (
     <label className="list-switch">
       <input
         type="checkbox"
         role="switch"
         checked={checked}
-        aria-describedby={hint === undefined ? undefined : hintId}
+        aria-describedby={hasHint ? hintId : undefined}
         onChange={({ target }) => onChange(target.checked)}
       />
       {label}
     </label>
   )
   if (hint === undefined) return control
   return (
     <div className="hinted-switch">
       {control}
-      <p className="switch-hint" id={hintId}>
-        {hint}
-      </p>
+      {hasHint && (
+        <p className="switch-hint" id={hintId}>
+          {hint}
+        </p>
+      )}
     </div>
   )
 }
--- a/apps/web/src/ChangeSwitch.tsx
+++ b/apps/web/src/ChangeSwitch.tsx
@@
   const name = changeSwitchNameOf(route, bounds)
   if (name === null) return null
-  const dates = dateRangePicker ? changeSwitchDatesOf(route, bounds) : null
   return (
     <Switch
       label={name}
-      {...(dates === null ? {} : { hint: dates })}
+      {...(dateRangePicker ? { hint: changeSwitchDatesOf(route, bounds) } : {})}
       checked={compareToEarlierRangeOf(saved)}
```

Retaining `if (hint === undefined) return control` preserves the unwrapped `<label className="list-switch">` for every hintless caller (`VideoList`, `EditLayoutBar`) and for `ChangeSwitch` when `release_date_range_picker` is off (`hint` omitted). Passing `hint={null}` while `dateRangePicker` is on and `bounds` have not landed keeps `<div className="hinted-switch">` mounted across the `null` ↔ `string` transition with no `<p className="switch-hint">` and no `aria-describedby` until the hint string arrives. The fix is pure JSX with no failure path of its own.

**Remediation brief**

- **Design intent:** `Switch` keeps `<label className="list-switch">` directly mounted when a switch never carries a hint (`hint === undefined`), and wraps in `<div className="hinted-switch">` when a switch can carry a hint (`hint: string | null`), rendering `<p className="switch-hint">` and `aria-describedby` only while `hint` is a `string`. Because the wrapper element type never flips when `bounds` load or clear on a channel switch, React keeps the `<input role="switch">` mounted and preserves focus. Note: preserve the existing `biome-ignore` comment on `role="switch"` in `apps/web/src/Switch.tsx:25`.
- **Full surface:** `apps/web/src/Switch.tsx:16,20-42` and `apps/web/src/ChangeSwitch.tsx:28-32`. Other `<Switch>` callers need no edit: `apps/web/src/Settings.tsx:351` (constant string `hint`), `apps/web/src/EditLayoutBar.tsx:74,79` (no `hint`), `apps/web/src/VideoList.tsx:654,665` (no `hint`).
- **Must preserve:** With `release_date_range_picker` off, `<ChangeSwitch>` renders `<label className="list-switch">` directly inside `.controls-bar` with no `aria-describedby` (`apps/web/src/change-switch-dates.test.ts:220-237`). With the flag on and `bounds === null`, the switch renders with `aria-describedby` absent and no `.switch-hint` paragraph. All existing `Switch` tests in `apps/web/src/app.test.ts`, `apps/web/src/card-change.test.ts`, and `apps/web/src/change-switch-dates.test.ts`.
- **Do not touch:** `apps/web/src/app.css:1570-1580` (`.hinted-switch` sets only `justify-self: start`, adding no spacing when `.switch-hint` is absent) and `apps/web/src/ControlsBar.tsx:61-67` (`useChannelBounds`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-497/repro/vitest.config.ts --root .` Now: `switch-focus-on-bounds.test.ts` fails (`expected <input ...> to be <input ...>`, focus lost). After: passes.

### 3. Early-year custom range URLs render truncated, pre-AD earlier dates under the Change switch — LOW

- **Location:** `apps/web/src/card-change.ts:130-141` (calling `earlierRangeOf` / `addDays` in `packages/api-types/src/days.ts:41-43,116-119`)
- **Attribution:** pre-existing, exposed. `git show ee6e372b:packages/api-types/src/days.ts` already implemented `addDays` as `new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10)` (base lines 41-43), which truncates negative ISO years (e.g. `"-002025-01-02T00:00:00.000Z".slice(0, 10)` → `"-002025-01"`). On the base, the web app never called `earlierRangeOf` on `route.range`. Commit `a9b6c890` (`stillstats#497 The Change switch gives its earlier dates`) runs `longRangeOf(earlierRangeOf(days), locale)` directly on `route.range` in `changeSwitchDatesOf` before bounds or API validation.
- **Real-world trigger:** No plausible UI path: the Calendar disables days before the channel's creation day, and YouTube launched in 2005, so any valid custom range keeps its earlier range well inside modern 4-digit AD years. Reaching this requires hand-editing the URL query string to a pre-1014 start date such as `?window=custom&from=0001-01-01&to=2026-12-12` or `?window=custom&from=0000-01-01&to=0000-01-01`. LOW, capped: upgrade to MEDIUM only if any saved bookmark or real channel with `creationDay: null` uses custom ranges whose earlier range predates `0001-01-01`.

**Evidence**

```ts
// packages/api-types/src/days.ts:41-43
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10)
}
```

```ts
// apps/web/src/card-change.ts:130-141
export function changeSwitchDatesOf(
  { window, range }: Route,
  bounds: RangeBounds | null = null,
  locale?: string,
): string | null {
  if (!isCalendarWindow(window)) return null
  const days =
    window === 'custom'
      ? range
      : bounds && calendarReadRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
  return days ? longRangeOf(earlierRangeOf(days), locale) : null
}
```

**Failure mode** — Executed in `repro/early-year-custom-dates.test.ts` (and standalone Node probe):

- `?window=custom&from=0001-01-01&to=2026-12-12`: `customRangeOfDays` accepts both 4-digit dates; `earlierRangeOf` computes `{ from: '-002025-01', to: '0000-12-31' }` (day `-02` truncated off); `longRangeOf` parses `-002025-01` as 2026 BC January 1 and formats both BC ends without eras, displaying `"1 January 2026 to 31 December 1"` under the Change switch.
- `?window=custom&from=0000-01-01&to=0000-01-01`: `earlierRangeOf` computes `{ from: '-000001-12', to: '-000001-12' }`, displaying `"1 December 2"`.

**Recommended fix**

```diff
--- a/apps/web/src/card-change.ts
+++ b/apps/web/src/card-change.ts
@@
   earlierRangeOf,
   gridColumns,
   isCalendarMonthWindow,
+  isDayText,
   type Preferences,
@@
 export function changeSwitchDatesOf(
   { window, range }: Route,
   bounds: RangeBounds | null = null,
   locale?: string,
 ): string | null {
   if (!isCalendarWindow(window)) return null
   const days =
     window === 'custom'
       ? range
       : bounds && calendarReadRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
-  return days ? longRangeOf(earlierRangeOf(days), locale) : null
+  if (!days) return null
+  const earlier = earlierRangeOf(days)
+  if (!isDayText(earlier.from) || !isDayText(earlier.to) || earlier.from < '0001-01-01') {
+    return null
+  }
+  return longRangeOf(earlier, locale)
 }
```

Returning `null` only when `earlier` leaves valid 4-digit AD `YYYY-MM-DD` days (`0001-01-01` through `9999-12-31`) leaves every modern calendar and custom range untouched while preventing truncated negative-year or year-0000 BC dates from reaching `longRangeOf`. Pure guard; no failure path of its own.

**Remediation brief**

- **Design intent:** `longRangeOf` assumes valid 4-digit AD `YYYY-MM-DD` dates (`dateStyle: 'long'` omits eras when both ends share an era, and `addDays` only preserves full `YYYY-MM-DD` for years `0000`–`9999`). Guarding `changeSwitchDatesOf` with `isDayText` and `>= '0001-01-01'` ensures the switch simply omits the date description on bogus hand-edited early-year URLs rather than rendering misleading text like `"1 January 2026 to 31 December 1"`.
- **Full surface:** `apps/web/src/card-change.ts:1-16` (import `isDayText` from `@creator-analytics/api-types`) and `apps/web/src/card-change.ts:130-141`. Callers (`apps/web/src/ChangeSwitch.tsx:28`) already handle `null`.
- **Must preserve:** All valid custom ranges and calendar windows in `apps/web/src/change-switch-dates.test.ts` (20 tests), including custom ranges whose earlier range precedes `creationDay` (which remain modern AD dates and still display their dates).
- **Do not touch:** `packages/api-types/src/days.ts:41-43` (`addDays`) and `apps/web/src/route.ts:203-216` (`windowChoiceOf`); changing URL parsing for `from`/`to` would alter unrelated `invalid_range` routing behavior tested on the base.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-497/repro/vitest.config.ts --root .` Now: `early-year-custom-dates.test.ts` fails both cases (`aria-describedby` is set to the corrupted date hint). After: both pass.

## Reviewed and Dismissed

- held: Attack 1, `longRangeOf` across 102 ICU locales and 4 range shapes (408 checks). All 9 English locales and 99 of 102 locales joined ends cleanly with `" to "` without double spaces or stray dashes (including `ky` year suffix `31-декабрь 2022-ж. to 31-декабрь 2023-ж.`), the 3 locales whose CLDR range separator is a native word (`fa` `تا`, `zh-TW` `至`, `zh-HK` `至`) kept their native word intact, and single-day ranges formatted as a single long date.
- held: Attack 5, out-of-bounds custom range URL (`?window=custom&from=2027-01-01&to=2027-01-31`). Renders `"1 to 31 December 2026"` under `"Compare to the previous 31 days"`, consistent with `changeSwitchNameOf` and `compactRangeTextOf` on `$BASE` while the summary displays its refusal.
- held: Attack 6, exhaustive `calendarReadRangeOf` and `earlierRangeOf` differential check across 2012-01-01 to 2040-12-31, 6 calendar windows, and 5 creation days each (317,790 checks, 0 mismatches against `$BASE`'s `rangeOf` logic and 0 invariant errors on day count or adjacency).
- held: Attack 7, concurrency across a channel switch with a late answer from channel 1. After switching from `c-1` (`lastProcessedDay: '2026-12-12'`) to `c-2` (`lastProcessedDay: '2026-10-04'`) and releasing `c-1`'s held summary and videos responses, the switch description stayed `"10 August to 6 September 2026"`.
- held: Attack 8, concurrency on rapid switch toggles, failed `PUT /api/me/preferences`, and opening the Custom range popover without clicking Apply. In every state the earlier dates stayed `"18 October to 14 November 2026"` and remained visible when toggled off.
- held: Attack 9, failure paths and `creationDay: null`. When `/summary` failed, `/videos` bounds still populated `"18 October to 14 November 2026"`; when both `/summary` and `/videos` failed, `last28` rendered the switch cleanly without `aria-describedby` while `custom` still showed `"2 to 31 October 2026"`; `creationDay: null` on `last12months` showed `"13 December 2024 to 12 December 2025"`.
- held: Attack 10, contract and scope across non-calendar windows (`lifetime`, `first1`, `first7`, `first28`, `first90`, `first365`), Audience, and VideoDetail. None rendered a Change switch or `.switch-hint`.
- held: Attack 11, flag-matrix promise. `apps/web` and `packages/api-types` passed all 107 files and 4,216 tests under both `apps/api/flags/staging.json` (`release_date_range_picker: true`) and `apps/api/flags/production.json` (`release_date_range_picker: false`).
- held: Attack 12, headless Chrome layout check of `.controls-bar`, `.hinted-switch`, and `.switch-hint` with `apps/web/src/app.css` at 1440px and 375px. Zero CSS truncation (`scrollWidth === clientWidth`, `overflow: visible`, `whiteSpace: normal`), no overlap, and `.switch-hint` sits cleanly below the switch input inside `.controls-bar`.
- cleared: `apps/api/src/calendar-range.ts:82,158`, `rangeOf` and `earlierRangeOf` delegate directly to `calendarReadRangeOf` and `earlierRangeOf` in `packages/api-types/src/days.ts`, preserving exact `$BASE` semantics for all callers.
- cleared: `apps/web/src/route.ts:203-216` and `packages/api-types/src/days.ts:29-38`, an inverted custom range (`from > to`) or malformed date cannot reach `changeSwitchDatesOf` or `longRangeOf` because `customRangeOfDays` rejects both before constructing a `Route`.
- cleared: `apps/web/src/ChangeSwitch.tsx:28`, when `dateRangePicker` is `false` the component omits `hint`, leaving `<Switch>` DOM and `aria-describedby` identical to `$BASE`.
- cleared: `apps/web/src/bar-height.ts:26-44`, `--controls-bar-height` tracks `.controls-bar` height changes via `ResizeObserver` when `.switch-hint` renders.
- cleared: `CONTEXT.md:187`, the glossary update under **Earlier range** cites `apps/web/src/change-switch-dates.test.ts` accurately and uses only approved domain terms.
- cleared: `packages/api-types/src/days.ts:102-119`, concurrency and failure paths do not apply to `calendarReadRangeOf` and `earlierRangeOf` because both are pure synchronous functions.
- cleared: `apps/web/src/card-change.ts:112-117`, hiding the switch on `last12months`/`last24months` when `creationDay > lastProcessedDay` is pre-existing on `$BASE` (`ee6e372b`), already tracked as `stillstats#496` pre-PR review Issue 1, and pinned by `apps/web/src/calendar-month-windows.test.ts:297-311`.

## Verdict

Not ready to merge: 1 MEDIUM merge blocker and 2 LOW follow-ups (0 CRITICAL, 0 HIGH, 1 MEDIUM, 2 LOW). Fix Issue 1 (young and newly created channels showing an unclipped day count in the switch label directly above the clipped earlier dates) before merging; Issues 2 (keyboard focus loss when bounds land) and 3 (corrupted dates on hand-edited pre-AD custom range URLs) are LOW follow-ups.

## Remediation, 2026-12-15

Scope: finding 1 only, by Nick's instruction. Findings 2 and 3 are LOW and stay unfixed.

| Finding    | Commit                                                                                                       | Proof                                                                                                                                                                                                                                                                                                                                                                                                                               | Comments added                                               | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------- |
| 1 (MEDIUM) | `124a1af8` stillstats#497 pre-PR review 1 finding 1: the switch's name counts the days of the dates under it | red→green: `pnpm exec vitest run apps/web/src/change-switch-dates.test.ts -t "counts the days\|gates the young"` (flag on: 3 red before the fix; the gate test red on `origin/main` and red with the gate dropped), rework in the follow-up commit, and `pnpm exec vitest run --config docs/reviews/stillstats-497/repro/vitest.config.ts --root . docs/reviews/stillstats-497/repro/young-channel-switch-label.test.ts` (3 passed) | 0 (two existing JSDoc blocks updated to state the flag gate) | proved by execution |
| 2 (LOW)    | deferred                                                                                                     | none                                                                                                                                                                                                                                                                                                                                                                                                                                | none                                                         | not worked, LOW     |
| 3 (LOW)    | deferred                                                                                                     | none                                                                                                                                                                                                                                                                                                                                                                                                                                | none                                                         | not worked, LOW     |

### Known regressions, deferred

None.

### Rework briefs

- Finding 1's flag-off test asserted only the label `origin/main` already shows, so `red-check origin/main` found it green on the old code. The rework must state the gate as one test whose flag-on half is red on `origin/main` and whose flag-off half is red with the gate dropped (the precedent is `release_date_range_picker gates the earlier dates under the Change switch`). It must preserve the three flag-on rows. Proof: `~/.claude/bin/red-check origin/main apps/web/src/change-switch-dates.test.ts` exits 0, and the test fails with `dateRangePicker &&` replaced by `true &&` in `changeSwitchNameOf`.

## Approach decisions

- Finding 1, the switch's day count on day-count calendar windows: the recommended fix applies only with `release_date_range_picker` on (Nick, 2026-12-15, "Behind the flag"). `changeSwitchNameOf` takes `dateRangePicker` as its third parameter, default false, and `ChangeSwitch` passes the same value it already gates the dates with. With the flag off, the name is the one on `origin/main` for every channel.
