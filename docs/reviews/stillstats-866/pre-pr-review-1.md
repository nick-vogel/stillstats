# Pre-PR review: stillstats#866 Draw engaged views as a line on Studio's Views chart

**Branch:** `stillstats-866-chart-line` vs `origin/main` (merge-base `cecb5bcb841fcad832a55f670a6a872d642339e9`, Merge pull request #904 from nick-vogel/stillstats-760-signed-in-pages)
**Reviewed at:** HEAD `02a13459cfee5ced2ffd93783922a1d7d0501305` (stillstats#866 Draw engaged views as a line on Studio's Views chart), clean tree at start, 25 files total, +1330 / -47
**Reviewed against:** [stillstats#866](https://github.com/nick-vogel/stillstats/issues/866) (including Nick's 2026-12-29 word-for-word approval comment), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), global review rules, `CONTEXT.md`, ADR 0008, ADR 0017
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                   | Method                                                                                                                                                                                                                                  | Result                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                               | `pnpm -r typecheck` across 19 workspace packages                                                                                                                                                                                        | Passed                                                                                                                                                                                                                                                                                                                          |
| Lint and test-limits                                    | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and `pnpm exec biome check` on all 21 touched code/JSON files                                                                                                                | Passed (0 errors; 0 warnings on all touched files)                                                                                                                                                                                                                                                                              |
| Public repository hygiene                               | `pnpm check:private --range cecb5bcb841fcad832a55f670a6a872d642339e9..HEAD`                                                                                                                                                             | Passed (0 findings)                                                                                                                                                                                                                                                                                                             |
| Feature flag registry and values                        | `pnpm flags check` + `pnpm vitest run apps/api/src/flags.test.ts packages/api-types/test/suite-flags.test.ts`                                                                                                                           | Passed (`release_studio_chart_line: false` in registry, staging, and production)                                                                                                                                                                                                                                                |
| Extension and site Vitest suites                        | `pnpm vitest run apps/extension packages/api-types/test/suite-flags.test.ts` and `pnpm vitest run apps/site/test/site.test.ts`                                                                                                          | 43 files, 1,349/1,349 passed (`chart-scale.test.ts` 44/44, `chart-line.test.ts` 17/17, `page-boundary.test.ts` 3/3, `site.test.ts` 63/63)                                                                                                                                                                                       |
| Timezone invariance check                               | `TZ=UTC`, `TZ=Europe/London`, and `TZ=Asia/Tokyo` with `pnpm vitest run apps/extension/src/surfaces/chart-line.test.ts`                                                                                                                 | 17/17 passed in all 3 timezones                                                                                                                                                                                                                                                                                                 |
| Extension production builds                             | `pnpm --filter @creator-analytics/extension build` (Chrome MV3 and Firefox MV3)                                                                                                                                                         | Passed                                                                                                                                                                                                                                                                                                                          |
| Phase 5 repros (`chart-scale`, `chart-line-races`)      | `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root .`                                                                                                                                             | 10/10 red, proving Findings 1, 2, 4, and 5                                                                                                                                                                                                                                                                                      |
| Differential check against `$BASE` (`withAsciiDigits`)  | Temp Node script importing HEAD `apps/extension/src/surfaces/chart-scale.ts` and `$BASE` (`git show cecb5bcb:apps/extension/src/surfaces/analytics.ts`) across 10 multi-script inputs                                                   | Byte-identical across all 10 cases                                                                                                                                                                                                                                                                                              |
| Recommended-diff audit (`spanSincePublish`, `namesDay`) | Temp Node script executing the proposed ordered `formatToParts` matcher across 13 locales x 5 timestamps (65 cases) + worst-case 1,440-minute scan                                                                                      | 65/65 passed, 0 failures, 7.7 ms worst-case scan                                                                                                                                                                                                                                                                                |
| Phase 4.5 tautology audit                               | Audited all new and modified tests across `chart-scale.test.ts`, `chart-line.test.ts`, `background-answer.test.ts`, `product-api.test.ts`, `page-boundary.test.ts`, and `suite-flags.test.ts` against `$BASE` (`git show cecb5bcb:...`) | 0 removal tests; 1 false-passing test (`chart-scale.test.ts:69`, Finding 2); 4 takedown tests that pass unchanged against `$BASE` (`chart-line.test.ts:265-280, 302-320`, Finding 3); 1 untested `.catch` fallback (Finding 6). Full Vitest run on a `$BASE` checkout not run (`git worktree add` stays out of non-Claude runs) |
| Full `pnpm test` and live Chrome hand check             | Not run                                                                                                                                                                                                                                 | Targeted suites covered every touched package; live Chrome check against real Studio (narrow/wide resize, truncated ticks, light/dark themes, hover details) remains required before flipping `release_studio_chart_line` on                                                                                                    |

**Overall:** The architecture of `stillstats#866` is clean and disciplined: the feature sits behind `release_studio_chart_line: false`, skips every chart DOM read while the flag is off, carries Nick's exact approved wording in `privacy.html`, `first-run.ts`, `text.ts`, ADR 0008, and ADR 0017, enforces the page boundary scan, and fails closed on scale mismatches. However, the branch is **not ready to open a PR**: one HIGH defect in `spanSincePublish` compares sorted number multisets and omits month verification, silently shifting "Since published" points to the wrong time whenever Studio's end label lags behind `now`; two MEDIUM findings (unordered numeric matching paired with a false-passing test in `chart-scale.test.ts:69`, and four takedown tests in `chart-line.test.ts` that never assert the line appeared first and pass unchanged at `$BASE`) also block the PR. Four LOW findings are minor and straightforward to clean up.

## Approach decisions

- Match date and timestamp edge labels in `chart-scale.ts` against ordered `Intl.DateTimeFormat.formatToParts` numeric sequences (for numeric-month labels) or ordered non-month numeric parts plus localized `short`/`long` month names (for worded-month labels), hoisting formatters outside the minute scan in `spanSincePublish`. This fixes both Finding 1 and Finding 2 with one mechanism while preserving multi-locale and non-ASCII digit support.

## Confirmed Issues

### 1. `spanSincePublish` compares sorted number multisets and ignores month words, placing "Since published" points at the wrong time — HIGH

- **Location:** `apps/extension/src/surfaces/chart-scale.ts:38-40`, `apps/extension/src/surfaces/chart-scale.ts:181-198`
- **Attribution:** Introduced in `02a13459` (`apps/extension/src/surfaces/chart-scale.ts` is a new file; absent at `$BASE` `cecb5bcb`).
- **Real-world trigger:** Any creator viewing "Since published" on Studio's new video analytics page whose chart end timestamp lags behind the browser's `now` (for example, an open tab left for ~1 hour, switching back to an already-loaded video tab, or a cached Studio chart whose end time is earlier than `now`). Because the backward minute scan hits a later timestamp whose `[year, day, hour, minute]` multiset is a permutation of the label's numbers first (for example, `5:04 PM` before `4:05 PM` in `en`, `17:15` before `15:17` in 24-hour locales `de`/`fr`/`en-GB`, or `Dec 4, 3:05 PM` before `Dec 3, 5:04 PM`), `spanSincePublish` silently returns the wrong `to` instant (off by ~1 hour to 22 hours) and compresses every point on the engaged views line to the wrong horizontal coordinate. Separately, `names()` never verifies month names when the month is written in words, so `'Jan 1, 2026, 9:30 AM'` matches a December `publishedAt`.

**Evidence** — `apps/extension/src/surfaces/chart-scale.ts:38-40` and `181-198`:

```ts
const sameNumbers = (some: number[], others: number[]): boolean =>
  some.length === others.length &&
  some.toSorted((a, b) => a - b).join() === others.toSorted((a, b) => a - b).join()
```

```ts
      const time = [
        numberOf(parts.year),
        numberOf(parts.day),
        numberOf(parts.hour),
        numberOf(parts.minute),
      ]
      const numbers = numbersIn(label)
      const half = parts.dayPeriod?.toLowerCase()
      return (
        (sameNumbers(numbers, time) || sameNumbers(numbers, [...time, numberOf(parts.month)])) &&
        (half === undefined || label.toLowerCase().includes(half))
      )
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-866/repro/chart-scale.test.ts`, 6 failing cases):

- `en` 12-hour clock (`now = 2026-12-28T22:20:00Z` / 5:20 PM EST, `last = 'Dec 28, 2026, 4:05 PM'`): returns `2026-12-28T22:04:00Z` (5:04 PM EST) instead of `2026-12-28T21:05:00Z` (59 minutes too late).
- `de` 24-hour clock (`now = 2026-12-28T22:20:00Z` / 17:20 EST, `last = '28. Dez. 2026, 15:17'`): returns `2026-12-28T22:15:00Z` (17:15 EST) instead of `2026-12-28T20:17:00Z` (1 hour 58 minutes too late).
- Adjacent days within 24 hours (`now = 2026-12-04T21:00:00Z` / Dec 4 4:00 PM EST, `last = 'Dec 3, 2026, 5:04 PM'`): returns `2026-12-04T20:05:00Z` (Dec 4 3:05 PM EST) instead of `2026-12-03T22:04:00Z` (22 hours too late).
- Adjacent days beyond 24 hours (`now = 2026-12-04T22:20:00Z`, `last = 'Dec 3, 2026, 4:05 PM'`, 25 h 15 m old): returns `Dec 4 5:03 PM EST` instead of `undefined`.
- Wrong month word on `first` (`'Jan 1, 2026, 9:30 AM'` against `publishedAt = '2026-12-01T14:30:00Z'`) and swapped day/hour on `first` (`'Dec 1, 2026, 9:30 AM'` against `'2026-12-09T06:30:00Z'`): both accepted instead of returning `undefined`.

**Recommended fix** — Replace sorted comparison in `sameNumbers` with ordered equality, extract expected numeric sequences in `language`'s own part order from `Intl.DateTimeFormat.formatToParts`, and verify localized month names when the month is worded (this diff covers both Finding 1 and Finding 2):

```diff
--- a/apps/extension/src/surfaces/chart-scale.ts
+++ b/apps/extension/src/surfaces/chart-scale.ts
@@ -36,8 +36,16 @@ const numbersIn = (label: string): number[] =>
   (withAsciiDigits(label).match(/\d+/g) ?? []).map(Number)
 
 const sameNumbers = (some: number[], others: number[]): boolean =>
-  some.length === others.length &&
-  some.toSorted((a, b) => a - b).join() === others.toSorted((a, b) => a - b).join()
+  some.length === others.length && some.every((number, index) => number === others[index])
+
+const numberPartsOf = (
+  parts: readonly Intl.DateTimeFormatPart[],
+  types: ReadonlySet<string>,
+): number[] =>
+  parts.flatMap(({ type, value }) => (types.has(type) ? [Number(withAsciiDigits(value))] : []))
+
+const monthPart = (formatter: Intl.DateTimeFormat, at: number): string[] =>
+  formatter
+    .formatToParts(at)
+    .flatMap(({ type, value }) =>
+      type === 'month' ? [value.toLowerCase().replace(/\.$/, '')] : [],
+    )
@@ -95,21 +103,26 @@ const dayFrom = (day: string, by: number): string =>
-/** The month of `day` as `language` writes it in a date, short and long, in lower case. */
-const monthNames = (day: string, language: string): string[] =>
-  (['short', 'long'] as const).flatMap((month) =>
-    new Intl.DateTimeFormat(language, { timeZone: 'UTC', day: 'numeric', month })
-      .formatToParts(Date.parse(day))
-      .flatMap(({ type, value }) =>
-        type === 'month' ? [value.toLowerCase().replace(/\.$/, '')] : [],
-      ),
-  )
-
-/** Whether a label names `day`, with its month in words or as a number, in any order. */
+const dateNumeric = new Set(['year', 'month', 'day'])
+const dateWorded = new Set(['year', 'day'])
+const clockNumeric = new Set(['year', 'month', 'day', 'hour', 'minute'])
+const clockWorded = new Set(['year', 'day', 'hour', 'minute'])
+
 function namesDay(label: string, day: string, language: string): boolean {
-  const [year = 0, month = 0, date = 0] = day.split('-').map(Number)
+  const at = Date.parse(day)
+  const base = { timeZone: 'UTC', calendar: 'gregory' } as const
   const numbers = numbersIn(label)
-  if (sameNumbers(numbers, [year, month, date])) return true
+  const numeric = new Intl.DateTimeFormat(language, {
+    ...base,
+    year: 'numeric',
+    month: 'numeric',
+    day: 'numeric',
+  })
+  if (sameNumbers(numbers, numberPartsOf(numeric.formatToParts(at), dateNumeric))) return true
+  const worded = new Intl.DateTimeFormat(language, {
+    ...base,
+    year: 'numeric',
+    month: 'short',
+    day: 'numeric',
+  })
   const words = label.toLowerCase()
   return (
-    sameNumbers(numbers, [year, date]) &&
-    monthNames(day, language).some((name) => words.includes(name))
+    sameNumbers(numbers, numberPartsOf(worded.formatToParts(at), dateWorded)) &&
+    (['short', 'long'] as const).some((month) =>
+      monthPart(new Intl.DateTimeFormat(language, { ...base, day: 'numeric', month }), at).some(
+        (name) => words.includes(name),
+      ),
+    )
   )
 }
@@ -171,27 +184,36 @@ export function spanSincePublish({
   return known(() => {
-    const clock = new Intl.DateTimeFormat(language, {
+    const base = { timeZone: zone, calendar: 'gregory' } as const
+    const numeric = new Intl.DateTimeFormat(language, {
-      timeZone: zone,
-      calendar: 'gregory',
+      ...base,
       year: 'numeric',
       month: 'numeric',
       day: 'numeric',
       hour: 'numeric',
       minute: 'numeric',
     })
+    const worded = new Intl.DateTimeFormat(language, {
+      ...base,
+      year: 'numeric',
+      month: 'short',
+      day: 'numeric',
+      hour: 'numeric',
+      minute: 'numeric',
+    })
+    const months = (['short', 'long'] as const).map(
+      (month) => new Intl.DateTimeFormat(language, { ...base, day: 'numeric', month }),
+    )
     const names = (label: string, at: number): boolean => {
-      const parts = Object.fromEntries(
-        clock.formatToParts(at).map(({ type, value }) => [type, value]),
-      )
-      const numberOf = (part: string | undefined) => Number(withAsciiDigits(part ?? ''))
-      const time = [
-        numberOf(parts.year),
-        numberOf(parts.day),
-        numberOf(parts.hour),
-        numberOf(parts.minute),
-      ]
       const numbers = numbersIn(label)
-      const half = parts.dayPeriod?.toLowerCase()
+      const lower = label.toLowerCase()
+      const numParts = numeric.formatToParts(at)
+      const half = numParts.find(({ type }) => type === 'dayPeriod')?.value.toLowerCase()
+      if (half !== undefined && !lower.includes(half)) return false
+      if (sameNumbers(numbers, numberPartsOf(numParts, clockNumeric))) return true
       return (
-        (sameNumbers(numbers, time) || sameNumbers(numbers, [...time, numberOf(parts.month)])) &&
-        (half === undefined || label.toLowerCase().includes(half))
+        sameNumbers(numbers, numberPartsOf(worded.formatToParts(at), clockWorded)) &&
+        months.some((fmt) => monthPart(fmt, at).some((name) => lower.includes(name)))
       )
     }
```

**Remediation brief**

- **Design intent:** `chart-scale.ts` converts Studio's localized axis edge labels into exact timestamps/days and fails closed (`undefined`) whenever a label disagrees with the expected date, time, calendar, or language. Part order and month identity are load-bearing because `spanSincePublish` scans 1,440 candidate minutes backward from `now` and stops at the first match; hoisting all `Intl.DateTimeFormat` instances outside that loop keeps the scan fast (~8 ms worst case).
- **Full surface:** `apps/extension/src/surfaces/chart-scale.ts:38-40, 99-118, 171-198` and `apps/extension/src/surfaces/chart-scale.test.ts` (add the ordered-matching and month-mismatch unit tests).
- **Must preserve:** All 44 existing tests in `apps/extension/src/surfaces/chart-scale.test.ts` (especially non-ASCII digits `bn`, 24-hour `de`, `es` day-before-month, `ja` numeric, invalid-language `known()` returning `undefined`, non-Gregorian Thai calendar rejection) and all 17 tests in `apps/extension/src/surfaces/chart-line.test.ts`.
- **Do not touch:** `scaleTopOf`, `numberOn`, `endOfPacificDay`, and `runningPoints` (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/chart-scale.test.ts` (currently 8/8 red; must pass green after fixing Findings 1 and 2) and `pnpm vitest run apps/extension/src/surfaces/chart-scale.test.ts apps/extension/src/surfaces/chart-line.test.ts`.

---

### 2. `namesDay` ignores numeric date order, and its regression test at `chart-scale.test.ts:69` passes only because of a wrong month — MEDIUM

- **Location:** `apps/extension/src/surfaces/chart-scale.ts:109-118`, `apps/extension/src/surfaces/chart-scale.test.ts:69`
- **Attribution:** Introduced in `02a13459` (both files are new; absent at `$BASE` `cecb5bcb`).
- **Real-world trigger:** Two halves: (1) `chart-scale.test.ts:69` (`['a day and month the wrong way round', ['2026/12/21', '2026/27/11']]`) claims to verify that reversed day/month numeric dates are rejected, but puts month `11` instead of `12`, so it passes only because November is not in December (`2026-12-25..28`) — violating `tests-can-go-red`. (2) Because `namesDay` uses unordered `sameNumbers`, `lastDayOn` accepts `['2026/12/21', '2026/27/12']` as `'2026-12-27'`, and in a numeric-date locale (`ja`/`zh`/`ko`), a 185-day range `['2026/05/01', '2026/11/01']` is falsely accepted as a 7-day window ending `'2026-01-11'` when `now` is Jan 12, 2026.

**Evidence** — `apps/extension/src/surfaces/chart-scale.test.ts:65-75`:

```ts
  test.each([
    ["a first day that is not the period's", ['Dec 20, 2026', 'Dec 27, 2026']],
    ['a range from another year', ['Dec 21, 2025', 'Dec 27, 2025']],
    ['a range that ended weeks ago', ['Nov 21, 2026', 'Nov 27, 2026']],
    ['a day and month the wrong way round', ['2026/12/21', '2026/27/11']],
    ['no year', ['Dec 21', 'Dec 27']],
    ['another calendar', ['21 ธ.ค. 2569', '27 ธ.ค. 2569']],
    ['one label', ['Dec 27, 2026']],
  ])('is unknown for %s', (_, labels) => {
    expect(lastDayOn({ labels, length: 7, now, language: 'en' })).toBeUndefined()
  })
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-866/repro/chart-scale.test.ts`, cases 7 and 8): `lastDayOn({ labels: ['2026/12/21', '2026/27/12'], length: 7, now: Date.parse('2026-12-28T22:14:00Z'), language: 'ja' })` returns `'2026-12-27'` instead of `undefined`; `lastDayOn({ labels: ['2026/05/01', '2026/11/01'], length: 7, now: Date.parse('2026-01-12T22:14:00Z'), language: 'ja' })` returns `'2026-01-11'` instead of `undefined`.

**Recommended fix** — Apply the ordered `namesDay` change from Finding 1 and update `chart-scale.test.ts:69` to test a genuinely reversed day and month in `'ja'` (where `'2026/12/21'` is valid) plus the transposed 185-day range:

```diff
--- a/apps/extension/src/surfaces/chart-scale.test.ts
+++ b/apps/extension/src/surfaces/chart-scale.test.ts
@@ -66,13 +66,22 @@ describe('the last day on the chart', () => {
     ["a first day that is not the period's", ['Dec 20, 2026', 'Dec 27, 2026']],
     ['a range from another year', ['Dec 21, 2025', 'Dec 27, 2025']],
     ['a range that ended weeks ago', ['Nov 21, 2026', 'Nov 27, 2026']],
-    ['a day and month the wrong way round', ['2026/12/21', '2026/27/11']],
     ['no year', ['Dec 21', 'Dec 27']],
     ['another calendar', ['21 ธ.ค. 2569', '27 ธ.ค. 2569']],
     ['one label', ['Dec 27, 2026']],
   ])('is unknown for %s', (_, labels) => {
     expect(lastDayOn({ labels, length: 7, now, language: 'en' })).toBeUndefined()
   })
+
+  test('is unknown when a numeric date puts day and month the wrong way round', () => {
+    expect(
+      lastDayOn({ labels: ['2026/12/21', '2026/27/12'], length: 7, now, language: 'ja' }),
+    ).toBeUndefined()
+    expect(
+      lastDayOn({
+        labels: ['2026/05/01', '2026/11/01'],
+        length: 7,
+        now: Date.parse('2026-01-12T22:14:00Z'),
+        language: 'ja',
+      }),
+    ).toBeUndefined()
+  })
 })
```

**Remediation brief**

- **Design intent:** `namesDay` validates that a chart edge label matches a candidate calendar day in `language`'s own part order rather than as an unordered bag of digits, and the unit test for reversed day/month must actually pass the matching month (`12`) in a locale that accepts numeric dates (`ja`) so it fails without the rule.
- **Full surface:** `apps/extension/src/surfaces/chart-scale.ts:109-118` (shared with Finding 1) and `apps/extension/src/surfaces/chart-scale.test.ts:65-76`.
- **Must preserve:** All existing `lastDayOn` positive cases (`en`, `es`, `ja`, `bn`, Pacific day boundary) in `apps/extension/src/surfaces/chart-scale.test.ts:40-63`.
- **Do not touch:** `scaleTopOf` and `linePoints`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/chart-scale.test.ts` and `pnpm vitest run apps/extension/src/surfaces/chart-scale.test.ts`.

---

### 3. Four takedown tests in `chart-line.test.ts` never verify the line appeared first and pass unchanged against `$BASE` — MEDIUM

- **Location:** `apps/extension/src/surfaces/chart-line.test.ts:265-280`, `apps/extension/src/surfaces/chart-line.test.ts:302-320`
- **Attribution:** Introduced in `02a13459` (`apps/extension/src/surfaces/chart-line.test.ts` is a new file; absent at `$BASE` `cecb5bcb`).
- **Real-world trigger:** Test-coverage gap (`tests-can-go-red`, `tautology-audit.md`). Under `describe('once the line is up', ...)`, four tests call `await showPage('video-analytics-hub-7-days')`, trigger a takedown event, and assert only `expect(lines()).toEqual([])` (or `expect(hosts()).toEqual([])`) without checking that a chart line was drawn before the trigger. If the chart line fails to render at all (as on `$BASE` before this branch, or after a regression in `draw()` or `flag`), all four tests still pass green without exercising takedown.

**Evidence** — `apps/extension/src/surfaces/chart-line.test.ts:265-280` (same pattern at `302-320`):

```ts
  test("another period takes it down while that period's figure is still being read", async () => {
    await showPage('video-analytics-hub-7-days')
    figure = () => new Promise(() => {})
    pick(1)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toEqual([])
  })

  test("the last period's chart, still up under the new period, gets no line", async () => {
    await showPage('video-analytics-hub-7-days')
    pick(1)
    await vi.advanceTimersByTimeAsync(1_000)

    expect(lines()).toEqual([])
  })
```

**Failure mode** — Against `$BASE` (`cecb5bcb`, where `videoAnalyticsPage` draws no chart line), `showPage('video-analytics-hub-7-days')` produces `lines() === []`, `keyed() === false`, and `hosts()` of length 2; after `pick(1)`, `flag = false`, or navigating to `hub_reach`, all four assertions (`lines() === []`, `keyed() === false`, `hosts() === []`) pass green without a chart line ever existing.

**Recommended fix** — Assert `expect(lines()).toHaveLength(1)` immediately after `await showPage('video-analytics-hub-7-days')` in all four tests (and optionally in the first test at `L242` before `pick(1)` so its takedown assertion at `L252` is guarded too):

```diff
--- a/apps/extension/src/surfaces/chart-line.test.ts
+++ b/apps/extension/src/surfaces/chart-line.test.ts
@@ -264,6 +264,7 @@ describe('once the line is up', () => {
 
   test("another period takes it down while that period's figure is still being read", async () => {
     await showPage('video-analytics-hub-7-days')
+    expect(lines()).toHaveLength(1)
     figure = () => new Promise(() => {})
     pick(1)
     await vi.advanceTimersByTimeAsync(1_000)
@@ -273,6 +274,7 @@ describe('once the line is up', () => {
 
   test("the last period's chart, still up under the new period, gets no line", async () => {
     await showPage('video-analytics-hub-7-days')
+    expect(lines()).toHaveLength(1)
     pick(1)
     await vi.advanceTimersByTimeAsync(1_000)
 
@@ -301,6 +303,7 @@ describe('once the line is up', () => {
 
   test('the flag turned off takes it down at the next look', async () => {
     await showPage('video-analytics-hub-7-days')
+    expect(lines()).toHaveLength(1)
     flag = false
     await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
     document.body.append(document.createElement('div'))
@@ -312,6 +315,7 @@ describe('once the line is up', () => {
 
   test('leaving the Overview tab takes it down', async () => {
     await showPage('video-analytics-hub-7-days')
+    expect(lines()).toHaveLength(1)
     url = hubUrl.replace('hub_overview', 'hub_reach')
     watcher.navigated(url)
     await vi.advanceTimersByTimeAsync(1_000)
```

**Remediation brief**

- **Design intent:** Each test under `describe('once the line is up', ...)` guards a specific teardown trigger (in-flight period change, stale chart under a new period, flag turned off, leaving Overview). Asserting `expect(lines()).toHaveLength(1)` before the trigger ensures every test goes red if the line never drew.
- **Full surface:** `apps/extension/src/surfaces/chart-line.test.ts:265-280, 302-320`.
- **Must preserve:** All existing teardown assertions in `apps/extension/src/surfaces/chart-line.test.ts`.
- **Do not touch:** Do not delete the flag-off or fail-closed guard tests at `apps/extension/src/surfaces/chart-line.test.ts:180-220` (see Reviewed and Dismissed).
- **Proof:** `pnpm vitest run apps/extension/src/surfaces/chart-line.test.ts` (and verify the four tests fail if `chartLine.draw` is temporarily disabled in `apps/extension/src/surfaces/analytics.ts:240`).

---

### 4. Switching from "Since published" to "First 24 hours" while `read-videos` is in flight still invokes `chartLine.draw` and requests `read-video-days` — LOW

- **Location:** `apps/extension/src/surfaces/analytics.ts:201-204`, `apps/extension/src/surfaces/analytics.ts:239-251`
- **Attribution:** Introduced in `02a13459` (`charted` and `chartLine.draw` added to `apps/extension/src/surfaces/analytics.ts`; absent at `$BASE` `cecb5bcb`).
- **Real-world trigger:** A creator switches from "Since published" to "First 24 hours" (or another unmapped More-menu period such as a calendar year or month) while `placeRow` is still awaiting `read-videos?window=lifetime`. Both periods map to `{ window: 'lifetime', label: 'Lifetime' }`, so `stillOnPeriod()` returns `true` and line 240 uses the stale pre-await `charted` (`section`), reading chart labels and firing an unnecessary `read-video-days?window=lifetime` API request while "First 24 hours" is selected (until the next scheduled pass 250 ms later sees `charted === undefined` and takes it down).

**Evidence** — `apps/extension/src/surfaces/analytics.ts:201-204` and `239-251`:

```ts
      const stillOnPeriod = () => {
        const now = keyMetricsIn(document, url)?.period
        return now ? now.window === window && now.label === label : !header.isConnected
      }
```

```ts
      const isShown = typeof placement !== 'string' && placement.placement === 'shown'
      if (isShown && charted && figureHost?.isConnected && stillOnPeriod())
        chartLine.draw({
          document,
          section: charted,
          figure: figureHost,
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-866/repro/chart-line-races.test.ts`, case 1): after switching from "Since published" to "First 24 hours" while `read-videos` is pending, resolving `read-videos` immediately fires `{ type: 'read-video-days', youtubeChannelId: 'UCsampleOwnChannel00001x', videoId: 'ownvideo002', window: 'lifetime' }`.

**Recommended fix** — Re-read `charted` from `keyMetricsIn(document, url)` after `await placeRow(...)` rather than reusing the pre-await `charted` snapshot (which also avoids dropping the chart line for a pass when switching in the reverse direction from "First 24 hours" to "Since published", while preserving `placeRow`'s immediate figure placement and telemetry):

```diff
--- a/apps/extension/src/surfaces/analytics.ts
+++ b/apps/extension/src/surfaces/analytics.ts
@@ -193,7 +193,7 @@ export function videoAnalyticsPage(options: SurfaceOptions): Surface {
         removeSurface(document, 'analytics')
         return 'not-found'
       }
-      const { videoId, youtubeChannelId, header, card, viewsNumberRow, period, charted } = found
+      const { videoId, youtubeChannelId, header, card, viewsNumberRow, period } = found
       const { window, label } = period
       // The new page changes period with no navigation, so a read may land after the creator picked
       // another one, or while Studio marks none. A detached header is Studio's redraw, which the
@@ -237,10 +237,11 @@ export function videoAnalyticsPage(options: SurfaceOptions): Surface {
             : undefined,
       })
       const isShown = typeof placement !== 'string' && placement.placement === 'shown'
-      if (isShown && charted && figureHost?.isConnected && stillOnPeriod())
+      const chartedNow = keyMetricsIn(document, url)?.charted
+      if (isShown && chartedNow && figureHost?.isConnected && stillOnPeriod())
         chartLine.draw({
           document,
-          section: charted,
+          section: chartedNow,
           figure: figureHost,
           youtubeChannelId,
           videoId,
```

**Remediation brief**

- **Design intent:** "Since published" and unmapped periods like "First 24 hours" share the `lifetime` figure window (`periodLabel: 'Lifetime'`), so `placeRow` rightly keeps or places the Lifetime figure across a switch between them; only the chart-line decision (`charted`) depends on whether the currently selected chip is "Since published" and must be read from the current DOM after `await placeRow`.
- **Full surface:** `apps/extension/src/surfaces/analytics.ts:196, 239-251` and a regression test in `apps/extension/src/surfaces/chart-line.test.ts`.
- **Must preserve:** Immediate Lifetime figure placement and `extension_surface_shown` timing in `apps/extension/src/surfaces/analytics.test.ts` and `apps/extension/src/surfaces/chart-line.test.ts`.
- **Do not touch:** `stillOnPeriod()`'s `window`/`label` check for `placeRow` (changing `stillOnPeriod` would unnecessarily cut `placeRow` on "Since published" <-> "First 24 hours" switches).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/chart-line-races.test.ts` (case 1; currently red, must pass green after the fix) and `pnpm vitest run apps/extension/src/surfaces/analytics.test.ts apps/extension/src/surfaces/chart-line.test.ts`.

---

### 5. `viewsChartLine.sweep()` omits `up.host.isConnected`, leaving `ResizeObserver` attached if `removeSurface` removes the host while `up.section` stays connected — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:119-123`
- **Attribution:** Introduced in `02a13459` (`apps/extension/src/surfaces/chart-line.ts` is a new file; absent at `$BASE` `cecb5bcb`).
- **Real-world trigger:** A creator navigates from Studio's Overview tab (`hub_overview`) to Reach, Engagement, Audience, or Revenue (`hub_reach`, etc.). `watchPage` removes all `analytics` hosts via `removeSurface` and calls `sweep()`. If Studio hides the Overview section DOM rather than detaching it, `up.section.isConnected` and `hubPeriodIn(up.section)?.words === up.words` both remain true, so `sweep()` never calls `takeDown()` and leaves `ResizeObserver` observing `chart.holder` off-tab.

**Evidence** — `apps/extension/src/surfaces/chart-line.ts:119-123`:

```ts
    sweep(): void {
      if (!up) return
      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
      if (!stands) takeDown()
    },
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-866/repro/chart-line-races.test.ts`, case 2): navigating from `hub_overview` to `hub_reach` while the Overview section remains in the DOM removes `[data-stillstats-surface="analytics"]` via `removeSurface`, yet `FakeResizeObserver.disconnect()` count stays `0` instead of `1`.

**Recommended fix** — Include `up.host.isConnected` in `stands`:

```diff
--- a/apps/extension/src/surfaces/chart-line.ts
+++ b/apps/extension/src/surfaces/chart-line.ts
@@ -118,7 +118,10 @@ export function viewsChartLine({ ask }: Pick<SurfaceOptions, 'ask'>) {
     /** Takes the line down once Studio shows another period or draws the section anew. */
     sweep(): void {
       if (!up) return
-      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
+      const stands =
+        up.host.isConnected &&
+        up.section.isConnected &&
+        hubPeriodIn(up.section)?.words === up.words
       if (!stands) takeDown()
     },
```

**Remediation brief**

- **Design intent:** `sweep()` tears down `up` (removing the host, clearing `data-chart-line`, and disconnecting `ResizeObserver`) whenever the rendered chart line no longer stands on the current view, including when `watchPage` already stripped the surface's hosts on tab change.
- **Full surface:** `apps/extension/src/surfaces/chart-line.ts:119-123` and a regression test in `apps/extension/src/surfaces/chart-line.test.ts`.
- **Must preserve:** All existing tests in `apps/extension/src/surfaces/chart-line.test.ts`.
- **Do not touch:** `watchPage`'s `removeSurface` ordering in `apps/extension/src/surfaces/page-watcher.ts:539-546`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/chart-line-races.test.ts` (case 2; currently red, must pass green after the fix) and `pnpm vitest run apps/extension/src/surfaces/chart-line.test.ts`.

---

### 6. `daysOf`'s rejection fallback (`.catch`) in `chart-line.ts` has no test where `ask` rejects — LOW

- **Location:** `apps/extension/src/surfaces/chart-line.ts:80-87`, `apps/extension/src/surfaces/chart-line.test.ts`
- **Attribution:** Introduced in `02a13459` (both files are new; absent at `$BASE` `cecb5bcb`).
- **Real-world trigger:** Test-coverage gap (`test-every-fallback-path`, `tests-can-go-red`). `chart-line.ts:82` catches a rejected `ask({ type: 'read-video-days', ... })` promise (which happens if the browser restarts the extension background or reloads the extension while a Studio tab is open) and turns it into `{ state: 'failed' }` so the read retries after `signedInReadKeptMs`. Every failure test in `chart-line.test.ts` (`L201`, `L323`) resolves `{ state: 'failed' }` rather than rejecting, so removing `.catch(...)` passes the entire suite.

**Evidence** — `apps/extension/src/surfaces/chart-line.ts:80-87`:

```ts
    void Promise.resolve()
      .then(() => ask({ type: 'read-video-days', ...asked }))
      .catch((): VideoDaysRead => ({ state: 'failed' }))
      .then((answer) => {
        reading.answer = answer
        reading.at = Date.now()
        if (read === reading) passAgain()
      })
```

**Failure mode** — Verified by reading all 17 tests in `apps/extension/src/surfaces/chart-line.test.ts`: no test makes `ask` reject on `read-video-days` or verifies that a rejected read recovers and retries after `signedInReadKeptMs` without an unhandled rejection.

**Recommended fix** — Add a test in `apps/extension/src/surfaces/chart-line.test.ts` where `days` rejects on the first call (verifying no line, figure intact, no unhandled rejection) and succeeds after `signedInReadKeptMs` (verifying the retry draws the line):

```diff
--- a/apps/extension/src/surfaces/chart-line.test.ts
+++ b/apps/extension/src/surfaces/chart-line.test.ts
@@ -333,3 +333,17 @@ test('a failed read of the days is asked again once a line would be', async () =
   expect(daysAsked()).toHaveLength(2)
   expect(lines()).toHaveLength(1)
 })
+
+test('a rejected read of the days leaves the figure intact and is asked again after the keep time', async () => {
+  days = () => Promise.reject(new Error('Extension context invalidated'))
+  await showPage('video-analytics-hub-7-days')
+  expect(lines()).toEqual([])
+  expect(hosts()).toHaveLength(2)
+
+  days = engaged(3, 6)
+  await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
+  document.body.append(document.createElement('div'))
+  await vi.advanceTimersByTimeAsync(1_000)
+
+  expect(daysAsked()).toHaveLength(2)
+  expect(lines()).toHaveLength(1)
+})
```

**Remediation brief**

- **Design intent:** `daysOf` turns a thrown or rejected `ask` into `{ state: 'failed' }` so the figure is unaffected, no unhandled rejection escapes, and the read retries after `signedInReadKeptMs`.
- **Full surface:** `apps/extension/src/surfaces/chart-line.test.ts` only.
- **Must preserve:** All existing tests in `apps/extension/src/surfaces/chart-line.test.ts`.
- **Do not touch:** `apps/extension/src/surfaces/chart-line.ts:80-87` (the production catch itself is already sound).
- **Proof:** `pnpm vitest run apps/extension/src/surfaces/chart-line.test.ts` (and verify the new test fails if `.catch(...)` at `apps/extension/src/surfaces/chart-line.ts:82` is temporarily removed).

---

### 7. Comment hygiene — LOW (aggregated)

- `apps/extension/src/surfaces/chart-scale.ts:94` — `/** \`day\` moved by \`by\` days. */`→ delete (restates`dayFrom(day, by)`, `comments-must-be-load-bearing`).
- `apps/extension/src/surfaces/chart-line.ts:48` — `/** The points last worked out, and the labels and days they came from. */` → delete (restates `let worked: { from: string; answer: VideoDaysRead; points: ChartPoint[] | undefined } | undefined`, `comments-must-be-load-bearing`).

## Needs Further Investigation

### A. Aplos truncated x-axis `<title>` concatenation and `>2` x-axis ticks on the new hub Views chart — live Studio Chrome check needed

In the saved older Studio fixture (`apps/extension/test/fixtures/studio/video-analytics.html`), Google Aplos renders truncated x-axis labels as `<text class="label"><tspan>Jul 1...</tspan><title>Jul 12, 2026</title></text>` (so `tick.textContent.trim()` in `apps/extension/src/selectors/analytics.ts:99` produces `"Jul 1...Jul 12, 2026"`, putting an extra digit into `numbersIn`) and renders 7 x-axis ticks on 90-day charts (`first-tick` at `x=0`, 5 middle ticks, `last-tick` at `x=width`), which `others.length > 0` in `lastDayOn` (`chart-scale.ts:135`) and `spanSincePublish` (`chart-scale.ts:168`) rejects. Because the saved hub fixtures (`video-analytics-hub-*.html`) stripped all `<svg>` elements (`apps/extension/test/fixtures/studio/README.md:21`), this cannot be proved against the new hub Views card without live Chrome. **To confirm or kill:** during the Chrome hand check before flipping `release_studio_chart_line`, inspect `.x.axis > .tick` across narrow (~800 px) and wide (~1,800 px) windows on "7 days", "90 days", "365 days", and "Since published"; if `<title>` truncation or >2 ticks occur on the new hub card, read `(tick.querySelector('title') ?? tick).textContent.trim()` (updating `page-boundary.test.ts` to match) and read the first and last tick labels.

### B. Window-resize redraw latency past 250 ms without DOM child mutations — live Studio Chrome check needed

`apps/extension/src/surfaces/chart-line.ts:179-183` attaches `ResizeObserver` only to `chart.holder`, while `page-watcher.ts:610-615`'s `MutationObserver` ignores SVG attribute changes (`width`, `transform`, `d`). If Studio debounces its Aplos resize past `passEveryMs` (250 ms) and mutates `<svg>` / `.mouseCapturePane` attributes in place rather than replacing `<svg>`, the orange line could stay at the pre-resize width until another DOM mutation occurs. **To confirm or kill:** resize Chrome briskly during the hand check and verify the orange line matches Studio's redrawn blue line once Studio settles; if it lags, also observe `chart.plot` in `ResizeObserver`.

## Reviewed and Dismissed

- **`vi.stubEnv('TZ', 'America/New_York')` in `apps/extension/src/surfaces/chart-line.test.ts:162`** — Executed `chart-line.test.ts` under `TZ=UTC`, `TZ=Europe/London`, and `TZ=Asia/Tokyo`; Node 24+/26 updates ICU's default timezone dynamically and all 17 tests pass in every timezone.
- **`endOfPacificDay` DST transitions (`apps/extension/src/surfaces/chart-scale.ts:231-235`)** — Verified on both spring-forward (`2026-03-07`/`2026-03-08`, 23 h) and fall-back (`2026-10-31`/`2026-11-01`, 25 h); returns the exact Pacific midnight UTC instant in both directions.
- **`figureHost` synchronization with `videoRowPlacer`'s `WeakMap` cache (`apps/extension/src/surfaces/analytics.ts:224-249`)** — Traced `video-row.ts:169-214`; any path that enters `render()` and aborts before insertion cannot subsequently hit a connected `shown` cache entry because `judge(held)` already removed the standing host or `!forThisRead` forces re-render.
- **`scaleTopOf` / `numberOn` rejecting rounded unequal steps (`['3.8K', '2.5K', '1.3K', '0']`) and trailing-zero labels (`apps/extension/src/surfaces/chart-scale.ts:51-80`)** — Intentional fail-closed behavior per `stillstats#866`; verified across 10 locales (`en`, `en-GB`, `de`, `fr`, `es`, `pt-BR`, `ja`, `ko`, `hi`, `ar`).
- **`readVideoDays` calling `GET /api/channels/:channelId/videos/:videoId` without `withoutRevenue` (`apps/extension/src/product-api.ts:334-347`)** — Matches `stillstats#866` explicitly; the video detail route takes no `withoutRevenue` parameter, and `api-boundary.test.ts` passes.
- **Word-for-word approved disclosures, colour, label, and flag defaults (`apps/site/privacy.html`, `apps/extension/src/first-run.ts`, `apps/extension/src/surfaces/render.ts`, `apps/extension/src/surfaces/text.ts`, `packages/api-types/src/flags.ts`, `apps/api/flags/*.json`, ADR 0008, ADR 0017)** — Matches Nick's 2026-12-29 approval comment verbatim; zero em-dashes in the diff; `release_studio_chart_line` defaults to `false` everywhere; `hubViewsChartIn` is skipped while the flag is off.
- **Flag-off and fail-closed guard tests (`apps/extension/src/surfaces/chart-line.test.ts:180-220`)** — Pass at `$BASE` only because `$BASE` had no chart-line code; each guards a live safety invariant of the new feature and goes red if that invariant breaks. Keep them.
- **`withAsciiDigits` relocation and `releaseOf` extraction (`apps/extension/src/surfaces/chart-scale.ts`, `apps/extension/src/surfaces/more-page-pills.ts`)** — Differential check of `withAsciiDigits` showed 0 diffs across 10 multi-script inputs vs `$BASE`; all existing YouTube surface tests using `morePagePills` pass.

## Minor / nits

- `apps/extension/src/surfaces/chart-line.test.ts:177`: `vi.unstubAllEnvs()` runs at the end of the test body rather than in `afterEach`, so a failing assertion in that test would leave `TZ` stubbed for later tests in the same file (none currently depend on `TZ`).

## Test quality

Tests added: 72 (44 in `chart-scale.test.ts`, 17 in `chart-line.test.ts`, 5 in `background-answer.test.ts`, 6 in `product-api.test.ts`) + 2 modified (`page-boundary.test.ts`, `suite-flags.test.ts`) · removal tests: 0 · green against `$BASE` without guarding a new-code-only fail-closed invariant: 4 (Finding 3: `chart-line.test.ts:265-280, 302-320` — add `expect(lines()).toHaveLength(1)` before each teardown trigger) · false-passing tests: 1 (Finding 2: `chart-scale.test.ts:69` — passes only because month `11 !== 12`; replace with `['2026/12/21', '2026/27/12']` and `['2026/05/01', '2026/11/01']` in `'ja'`) · untested fallback paths: 1 (Finding 6: add a rejected `read-video-days` test for `chart-line.ts:82`). Full Vitest run against a `$BASE` checkout was not run (`git worktree add` stays out of non-Claude runs); base checks were performed via `git show cecb5bcb:...` and code tracing.

## Before opening the PR

- **CI readiness:** `pnpm -r typecheck`, `pnpm lint`, `pnpm flags check`, `pnpm check:private --range origin/main..HEAD`, `apps/extension` (41 files, 1,277 tests), `apps/api/src/flags.test.ts`, `apps/site/test/site.test.ts`, and `pnpm --filter @creator-analytics/extension build` all pass on HEAD. Re-run after remediating Findings 1–3 (and any LOW fixes).
- **Commit hygiene:** Clean single commit (`02a13459`) before this review doc and `docs/reviews/stillstats-866/repro/`. Keep `docs/reviews/stillstats-866/pre-pr-review-1.md` and `docs/reviews/stillstats-866/repro/` until Findings 1–5 are remediated.
- **Likely reviewer asks:** Confirm the live Chrome hand check on a real video (light/dark theme, narrow/wide resize for Needs Further Investigation A and B, hover details through the overlay, and "Since published" alignment) before flipping `release_studio_chart_line` to `true`.

## Verdict

**Not ready to open a PR.** Gate before opening the PR: fix **Finding 1 (HIGH)**, **Finding 2 (MEDIUM)**, and **Finding 3 (MEDIUM)**. Findings 4, 5, 6, and 7 (all **LOW**) are cheap to fold in alongside remediation or can ship as follow-ups.

## Remediation — 2026-12-29

| Finding      | Commit                        | Proof                                                                                                            | Comments added                | Verify verdict         |
| ------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------- |
| 1 (HIGH)     | `49807e45`, rework `1e07d97b` | red→green: `pnpm vitest run apps/extension/src/surfaces/chart-scale.test.ts`; `repro/chart-scale.test.ts` 8 of 8 | 3 doc comments on new helpers | half-fixed, then fixed |
| 2 (MEDIUM)   | `4bbadca7`, rework `1e07d97b` | red→green: the same                                                                                              | 0                             | half-fixed, then fixed |
| 3 (MEDIUM)   | `0a8ccd70`                    | with `chartLine.draw` off, all 7 tests that start from a drawn line fail                                         | 0                             | proved by execution    |
| 4 to 7 (LOW) | not worked                    |                                                                                                                  |                               | deferred by design     |

### Rework briefs

- Findings 1 and 2: a label must equal, whole, what the browser writes for the time, since matching its words as substrings read an Arabic 5:07 AM as PM and accepted a month whose name sits inside another's. Preserve every language case in `chart-scale.test.ts`. Proof: the four tests the rework adds, red before it.

### Known limits

- In the hour repeated when clocks go back, a "Since published" label names two minutes, and the later one is taken, so the chart's end can be an hour off for a chart that ended in that hour.

## Approach decisions

- Chart labels: a label is never parsed. The browser writes each expected time in the page's language, and the label must equal one of its forms, less spacing, punctuation and leading zeros. `numberOn` reads the scale's labels the same way.
