# Pre-PR review: stillstats#496 Last 12 months and Last 24 months (adversarial)

**Branch:** `stillstats-496-last-12-and-24-months` vs `origin/main` (merge-base `1dc2d3fb` Merge pull request #506 from nick-vogel/stillstats-505-session-14-days)
**Reviewed at:** HEAD `d515888a` (Merge remote-tracking branch 'origin/main' into stillstats-496-last-12-and-24-months), clean working tree, 40 files total, +1297 / −98
**Reviewed against:** `nick-vogel/stillstats#496`, the parts of its parent `nick-vogel/stillstats#493` the ticket quotes (Decisions, items 1 to 3), PR `nick-vogel/stillstats#504`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-14
**Reviewer:** Fable 5.2 (Claude Code subagent, effort level not shown to the session), adversarial pass

## What was verified and how

| Check                                                                                                                                                                       | Method                                                                                                                                 | Result                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Setup: private-terms check, commits, tree and PR #504's title and body                                                                                                      | `pnpm check:private --range origin/main..HEAD`, `pnpm check:private`, `gh pr view 504 ... \| pnpm check:private --stdin`               | passed (exit 0, each)                                |
| Setup: lint and typecheck                                                                                                                                                   | `pnpm lint`, `pnpm typecheck`                                                                                                          | passed (exit 0, each)                                |
| Setup: full suite on the branch head, registry defaults                                                                                                                     | `pnpm exec vitest run --reporter=dot`                                                                                                  | passed (300 files, 8571 passed, 1 expected fail)     |
| Attack 1: the shared rule against an independent reference, every last day from 2012-01-01 to 2040-12-31, both windows, five creation days each, and the ticket's own cases | plain `node` script importing `packages/api-types/src/index.ts`, 127,116 checks                                                        | held                                                 |
| Attack 2: a channel created after the last processed day, on Last 12 months and Last 24 months, API answer set against the Change switch                                    | `repro/new-channel-switch-api.test.ts` and `repro/new-channel-switch-app.test.ts`                                                      | **broke** (Issue 1)                                  |
| Attack 3: the cold cache walk against an API with `release_date_range_picker` off                                                                                           | `repro/walk-on-defaults.test.ts`                                                                                                       | **broke** (Issue 2)                                  |
| Attack 4: query forms on the summary, the video list, a video's detail and Audience, flag on and off, last processed day 2024-02-29                                         | API run in the repro folder against the test database and the fake Google server, 72 requests                                          | held                                                 |
| Attack 5: flag on, a `window=last365` address on Audience and on a video's detail                                                                                           | happy-dom run of App against the fake API                                                                                              | held                                                 |
| Attack 6: flag off, a `window=last12months` address on the channel screen and `listWindow=last12months` on Audience                                                         | happy-dom run of App                                                                                                                   | held                                                 |
| Attack 7: flag on, Back to a `window=last365` address after another pick                                                                                                    | happy-dom run of App, `popstate`                                                                                                       | held                                                 |
| Attack 8: the switch's name and the Calendar's prefill across leap years                                                                                                    | direct calls of `changeSwitchNameOf` and `prefillOf`                                                                                   | held                                                 |
| Attack 9: a first channel's answer landing after a switch to a younger channel                                                                                              | happy-dom run of App, two channels, the first channel's summary and list held                                                          | held                                                 |
| Attack 10: the summary fails on Last 12 months                                                                                                                              | happy-dom run of App, `failNext` on the summary                                                                                        | held                                                 |
| Attack 11: two picks before the first answer lands                                                                                                                          | happy-dom run of App, the summary held                                                                                                 | held                                                 |
| Attack 12: the full suite with staging's values and with production's values                                                                                                | `STILLSTATS_SUITE_FLAGS="$(jq -c . apps/api/flags/staging.json)" pnpm exec vitest run --reporter=dot`, the same with `production.json` | held (300 files, 8571 passed, 1 expected fail, each) |
| Attacks cleared by reading, or not run                                                                                                                                      | see Reviewed and Dismissed                                                                                                             | 11 cleared, 2 not run                                |

**Overall:** The shared rule, the four API routes, the control with the flag on and off, the address, the Change's day counts and the suite under all three sets of flag values held under execution. Two runs broke, both LOW and both outside production's current values, where `release_date_range_picker` is off: the Change switch leaves the controls bar on the two new windows for a channel created after its last processed day, and the cold cache walk now requests the two new windows from a target that refuses them. Neither blocks the merge.

## Confirmed Issues

### 1. On Last 12 months and Last 24 months, the Change switch leaves the controls bar for a channel created after its last processed day, while the API still compares — LOW

- **Location:** `apps/web/src/card-change.ts:112-113`
- **Attribution:** introduced. `git show 1dc2d3fb:apps/web/src/card-change.ts` returns a name for every calendar window with a day count (`return days === undefined ? null : ...`, base lines 95 to 99). `git log --oneline --reverse -S'days >= 1 ? \`Compare to' 1dc2d3fb..HEAD`names`96711c68`(stillstats#496 Last 12 months and Last 24 months, rolling to the last processed day).`794dd2df` (stillstats#496 review pass 1 finding 5: test card-change fallback branches for month windows) then pinned the hidden state in a test.
- **Real-world trigger:** a creator connects a channel created within the last few days (the last processed day sits at least four days back, so the creation day is later), with `release_date_range_picker` and `release_card_comparison` on, and picks Last 12 months or Last 24 months. LOW: an inconsistency between views, flag-gated, on a channel a few days old. No cap applies.

**Evidence**

```ts
// apps/web/src/card-change.ts:109-114
  if (isCalendarMonthWindow(window)) {
    if (!bounds) return null
    const resolved = calendarWindowRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
    const days = daysFrom(resolved.from, resolved.to) + 1
    return days >= 1 ? `Compare to ${previousOf(days, locale)}` : null
  }
```

```ts
// apps/api/src/calendar-range.ts:82-84
  if (creationDay && creationDay > processedThrough) {
    return { startDate: creationDay, endDate: creationDay }
  }
```

**Failure mode** — Last processed day 2026-12-12, channel created 2026-12-14. The shared rule returns `from: 2026-12-14, to: 2026-12-12`, a count below 1, so the switch has no name and `ChangeSwitch` renders nothing. The API does not use that range: it reads the creation day alone and answers `earlier: { from: '2026-12-13', to: '2026-12-13' }`, one day. The executed run shows the summary answering 200 with that earlier range on both windows, the switch's name `null` on both, and "Compare to the previous 28 days" on Last 28 days for the same channel. The creator sees the Change line's place held on the cards (`changeShownOf`) with no switch to turn it off on these two windows.

**Recommended fix**

```diff
--- a/apps/web/src/card-change.ts
+++ b/apps/web/src/card-change.ts
@@
   if (isCalendarMonthWindow(window)) {
     if (!bounds) return null
     const resolved = calendarWindowRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
-    const days = daysFrom(resolved.from, resolved.to) + 1
-    return days >= 1 ? `Compare to ${previousOf(days, locale)}` : null
+    const days = Math.max(1, daysFrom(resolved.from, resolved.to) + 1)
+    return `Compare to ${previousOf(days, locale)}`
   }
```

The removed `null` for a count below 1 is dropped on purpose: that is the defect. The fix has no failure path of its own, as the function stays pure.

**Remediation brief**

- **Design intent:** The Change switch is the only control for the `compareToEarlierRange` preference, so it shows wherever the Change shows: on every calendar window (`changeShownOf`, `apps/web/src/card-change.ts:83-89`). Its name carries the day count the API compares with. For a channel created after its last processed day the API reads the creation day alone (`rangeOf`, `apps/api/src/calendar-range.ts:82-84`) and compares to the one day before it (`earlierRangeOf`, `apps/api/src/calendar-range.ts:160-163`, called at `apps/api/src/channel-summary.ts:158-159`), so the switch reads "Compare to the previous day". The only `null` left for a month window is the one before the bounds land.
- **Full surface:** `apps/web/src/card-change.ts:112-113` (the change). `apps/web/src/calendar-month-windows.test.ts:297-311`: the first half of that test sets `creationDay = '2026-12-13'` and expects `changeSwitch()` to be null. It must expect `changeSwitchName()` to be `'Compare to the previous day'`, and its title must stop saying "hides". Callers that need no edit: `apps/web/src/ChangeSwitch.tsx:21`, `apps/web/src/App.tsx:1711`. The doc comment at `apps/web/src/card-change.ts:91-98` stays accurate.
- **Must preserve:** `null` before the bounds land (`apps/web/src/calendar-month-windows.test.ts:281`, "the Change switch hides before bounds land and shows once they do"). The names 365, 366, 730 and 731 from the resolved days, and the clipped count for a young channel (the `test.for` above line 281 in the same file). "Compare to the previous day" when the creation day is the last processed day (second half of the test at line 297).
- **Do not touch:** `calendarWindowRangeOf` and `lastMonthsOf` in `packages/api-types/src/days.ts`. Moving the API's creation-day case into the shared rule changes `prefillOf` for every calendar window, which is not this defect. Last 28 days naming "the previous 28 days" for the same young channel is on the base (`git show 1dc2d3fb:apps/web/src/card-change.ts`, line 98) and is not part of this fix.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-496/repro/vitest.config.ts --root .` Now: `new-channel-switch-api.test.ts` fails 2 of 2 and `new-channel-switch-app.test.ts` fails 2 of 3 (`expected null to be 'Compare to the previous day'`). After: both files pass.

### 2. The cold cache walk requests Last 12 months and Last 24 months from a target that refuses them, and records the refusals as timings — LOW

- **Location:** `apps/api/src/cold-cache-walk.ts:105` and `apps/api/src/cold-cache-walk.ts:114-116`
- **Attribution:** introduced. The walk's plan reads `videoWindows` (`apps/api/src/cold-cache-walk.ts:105`, unchanged). `96711c68` (stillstats#496 Last 12 months and Last 24 months, rolling to the last processed day) added the two windows to that list, and `1714765c` (stillstats#496 review pass 1 finding 1: gate last12months and last24months behind release_date_range_picker) made the routes refuse them with the flag off. The same branch set the flag on in both walk tests (`apps/api/src/cold-cache-walk.test.ts:229` and `:338`), so no test walks a target with the flag off.
- **Real-world trigger:** the maintainer runs `pnpm cold-cache-walk` against production, where `apps/api/flags/production.json` sets `release_date_range_picker` to false, or against a local API on the registry defaults. Staging has the flag on and is unaffected. LOW: a maintainer's measuring tool, with every refusal visible as a 400 in the log and the file. No cap applies.

**Evidence**

```ts
// apps/api/src/cold-cache-walk.ts:105, 114-116
const presetWindows = videoWindows.filter((window): window is PresetWindow => window !== 'custom')

export function walkStepsOf(): WalkStep[] {
  const steps: WalkStep[] = []
  for (const window of presetWindows) {
```

**Failure mode** — Against an API started with `release_date_range_picker: false`, 8 of the cold pass's 39 requests answer 400: the summary, the video list, a video's detail and Audience, each on `last12months` and `last24months`. The walk records each as a timing and goes on, as it does for any answer but a refusal of the first request, so the walk file holds 8 refusals per pass beside the real timings.

**Recommended fix** — The walk's plan takes the target's value of the flag, and the CLI reads that value from the target's public `GET /api/client-settings` before the walk. This diff was not executed in this pass, which edits no tracked file.

```diff
--- a/apps/api/src/cold-cache-walk.ts
+++ b/apps/api/src/cold-cache-walk.ts
@@
 import {
+  type ClientSettingsAnswer,
   type VideoListAnswer,
   type VideoWindow,
   videoWindows,
   windowsAfterPublish,
 } from '@creator-analytics/api-types'
 import type { ReadCacheResult } from '@creator-analytics/reporter'
 import { isOneOf } from './one-of.ts'
+import { allowedWindowsOf } from './window-query.ts'
@@
-export function walkStepsOf(): WalkStep[] {
+export function walkStepsOf(dateRangePicker: boolean): WalkStep[] {
   const steps: WalkStep[] = []
-  for (const window of presetWindows) {
+  for (const window of allowedWindowsOf(presetWindows, dateRangePicker)) {
@@ export interface WalkOptions {
   credentials: WalkCredentials
+  dateRangePicker: boolean
@@
+function headersOf(credentials: WalkCredentials): Headers {
+  const headers = new Headers({ cookie: credentials.cookie })
+  if (credentials.access) {
+    headers.set('cf-access-client-id', credentials.access.clientId)
+    headers.set('cf-access-client-secret', credentials.access.clientSecret)
+  }
+  return headers
+}
+
+export async function dateRangePickerOf(
+  target: string,
+  credentials: WalkCredentials,
+  fetch: typeof globalThis.fetch = globalThis.fetch,
+): Promise<boolean> {
+  const url = new URL('/api/client-settings', new URL(target).origin)
+  const response = await fetch(url, { headers: headersOf(credentials), redirect: 'manual' })
+  if (response.status !== 200) {
+    throw new Error(
+      refusalOf(response.status, credentials) ??
+        `The target answered ${response.status} to /api/client-settings, so the walk cannot tell which windows it takes.`,
+    )
+  }
+  const { flags } = (await response.json()) as ClientSettingsAnswer
+  return flags.release_date_range_picker === true
+}
+
 export async function walk({
   target,
   channelId,
   credentials,
+  dateRangePicker,
   ageHours,
@@
   const origin = new URL(target).origin
-  const steps = walkStepsOf()
-  const headers = new Headers({ cookie: credentials.cookie })
-  if (credentials.access) {
-    headers.set('cf-access-client-id', credentials.access.clientId)
-    headers.set('cf-access-client-secret', credentials.access.clientSecret)
-  }
+  const steps = walkStepsOf(dateRangePicker)
+  const headers = headersOf(credentials)
--- a/apps/api/src/cold-cache-walk-cli.ts
+++ b/apps/api/src/cold-cache-walk-cli.ts
@@
-import { promptPrepare, walk, walkSettingsOf, walkUsage, writeWalkFile } from './cold-cache-walk.ts'
+import {
+  dateRangePickerOf,
+  promptPrepare,
+  walk,
+  walkSettingsOf,
+  walkUsage,
+  writeWalkFile,
+} from './cold-cache-walk.ts'
@@
 try {
+  const dateRangePicker = await dateRangePickerOf(settings.target, settings.credentials)
   const file = await walk({
     ...settings,
+    dateRangePicker,
```

The header lines the diff removes from `walk` move into `headersOf` unchanged. When the settings read itself fails, the walk stops before the cache statement with a message that names the credential (401, 403, a redirect) or the status, and never falls back to walking every window: a walk that guesses is the defect.

**Remediation brief**

- **Design intent:** The walk requests each read in every window its route accepts and in no window it refuses (`apps/api/src/cold-cache-walk.test.ts:68`, the describe's own title). The routes take `last12months` and `last24months` only under `release_date_range_picker` (`allowedWindowsOf`, `apps/api/src/window-query.ts:18-23`), and the target's value of that flag is public in `GET /api/client-settings` (`apps/api/src/routes/client-settings.ts:31-39`). The read lives in the CLI, never in `walk`, so `walk` still sends exactly one request per timing. When stillstats#493 removes the flag, `dateRangePickerOf` and the parameter go with it.
- **Full surface:** `apps/api/src/cold-cache-walk.ts:11-18` (imports), `:114-116` (`walkStepsOf`), `:251-268` (`WalkOptions`), `:296-311` (`walk`), plus the two new functions. `apps/api/src/cold-cache-walk-cli.ts:33` (import) and `:47-53` (call). `apps/api/src/cold-cache-walk.test.ts`: `walkStepsOf(true)` at `:69`, `:256` and `:361`; `dateRangePicker: true` in the walks at `:243` and `:346`; `dateRangePicker: false` in the walks at `:391` and `:416`. New tests: `walkStepsOf(false)` holds 31 steps and neither month window; `dateRangePickerOf` answers true and false from an API started with each value; `dateRangePickerOf` throws on 403 and on a redirect, naming the credential and never its value, and on 500, naming the status.
- **Must preserve:** One request per timing with the cookie and both Access headers on each (`apps/api/src/cold-cache-walk.test.ts:307-314`). The cache statement before any request of the cold pass (`events.indexOf('clear')` is 0, `:291`) and after the fill pass of an aged walk (`:368`). The stop on a refused first request (`:380-408` and the `refusedWalk` cases from `:410`). 39 steps with the flag on (`:137`). The walk file and its log lines hold no credential and no id (`:315-327`).
- **Do not touch:** `allowedWindowsOf` and the routes' refusals. They are the flag's gate and held under Attack 4.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-496/repro/vitest.config.ts --root .` Now: `walk-on-defaults.test.ts` fails with the 8 refused requests listed. After: it passes. The repro already passes `dateRangePicker: false`, which the walk at `d515888a` ignores.

## Reviewed and Dismissed

- held: Attack 1, the shared rule. 127,116 checks, 0 wrong: every start matched the reference, Last 12 months held 365 or 366 days and Last 24 months 730 or 731, and a creation day one day before the start, on it, after it, on the last day and after the last day clipped as the rule says. The ticket's eight cases printed their own values.
- held: Attack 4, query forms. With the flag on and the last processed day 2024-02-29, all four routes asked Google for 2023-03-01 to 2024-02-29 on `last12months` and 2022-03-01 to 2024-02-29 on `last24months`; `from`, `to` and an empty `from` answered `invalid_range`; a repeated window, `Last12Months` and a trailing space answered `invalid_window`; `last365` read 2023-03-02 to 2024-02-29. With the flag off, every month-window form answered `invalid_window` on all four routes.
- held: Attack 5, `window=last365` with the flag on. Audience offered last7, last28, last90, last12months, last24months, last365, custom with last365 chosen, and dropped last365 after a pick of last7. A video's detail offered the same order after lifetime, and dropped last365 after a pick of last12months, with the address `videos/video-1?window=last12months`.
- held: Attack 6, the flag off. `?window=last12months` rewrote the address to the default, asked the API for `last28` only, and offered the base's list. `audience?window=last24months&listWindow=last12months` became `audience` with the base's Audience list.
- held: Attack 7, Back. After a pick of last24months from a last365 address, `popstate` to `?window=last365` chose last365 again and put it back in the list.
- held: Attack 8, leap years. The switch read 365 days through 2026-12-12, 366 through 2024-12-12, 730 through 2026-12-12 for 24 months, 731 through 2024-02-29 and 366 through 2025-02-28; the prefill through 2024-02-29 was 2022-03-01 to 2024-02-29.
- held: Attack 9, a late answer from the first channel. The switch on the second, younger channel read "Compare to the previous 103 days" before and after the first channel's held summary and list were released.
- held: Attack 10, a failed summary. The switch read "Compare to the previous 365 days" from the bounds the video list's answer carries.
- held: Attack 11, two picks in a row. The control ended on last24months, the switch read 730 days, the address was `?window=last24months`, and the address was written once per pick.
- held: Attack 12, the suite's promise. 300 files and 8571 tests passed with staging's values and with production's values, as with the registry defaults.
- cleared: the address read before the flag is known. `apps/web/src/main.tsx:76-81` reads the client settings before it mounts App, so `useRoute` gets the flag on its first read.
- cleared: the entry page's preload hints against the web app's first requests. `apps/api/src/web-entry.ts:77-91` and `apps/web/src/route.ts:203-216` allow the same windows under the same flag value and fall back to the same default.
- cleared: the new order of `videoWindows`. Its readers filter or find by value (`apps/api/src/cold-cache-walk.ts:105`, `apps/api/src/request-trace.ts:43`, the routes' lists), and none reads a position.
- cleared: the extension's surfaces. `apps/extension/src/surfaces/analytics.ts:21-23` keeps its own map of windows, and `videoWindowDays` now excludes the month windows by type (`packages/api-types/src/videos.ts:60-63`), which `pnpm typecheck` passed.
- cleared: a saved preference holding a month window while the flag is off. The window is in the address only: `packages/api-types/src/preferences.ts` holds no window.
- cleared: a malformed last day or a year below 100 in `lastMonthsOf`. The last day is the API's own (`processedThroughOf`, `apps/api/src/calendar-range.ts:47-50`) or an answer's `lastProcessedDay`, never a creator's text. Concurrency and failure paths do not apply to the rule: it is a pure function.
- cleared: the earlier range of a 366-day or 731-day window. `earlierRangeOf` counts the resolved range's own days (`apps/api/src/calendar-range.ts:160-163`), and the routes pass it the range `rangeOf` returned.
- cleared: stale bounds after a channel switch. `useChannelBounds` (`apps/web/src/ControlsBar.tsx:61-67`) answers none for another channel's bounds, which Attack 9 also ran.
- cleared: the browser walk under the flag. `apps/site/test/screenshot/stub-api.ts:113` starts with no flag on, and no step of `browser-walk.ts` sets `release_date_range_picker`.
- cleared: the glossary. `CONTEXT.md:183` names the last 12 and 24 months under **Calendar window**, with the 28 February rule and the creation day.
- cleared: the two option labels. "Last 12 months" and "Last 24 months" (`apps/web/src/windows.ts:14-15`) hold no em-dash, and the comment above them cites their approval in stillstats#493.
- not run: the option labels and the switch's name in a real browser at a narrow width, for truncation. happy-dom has no layout, and the 12 executed attacks used the budget before a Playwright run.
- not run: the summary and the video list reading different last processed days across midnight Pacific. The budget ran out, and every calendar window on the base shares the path.

## Verdict

No merge blocker: zero CRITICAL, zero HIGH, zero MEDIUM. Two proven breaks, both LOW and both follow-ups: Issue 1 (the Change switch on the two new windows for a channel created after its last processed day) and Issue 2 (the cold cache walk against a target with the flag off). Production runs `release_date_range_picker` off, so Issue 1 cannot reach a creator there until the flag goes on, and Issue 2 shows only when the maintainer walks production or a local API on the defaults.
