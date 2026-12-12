# Pre-PR review: stillstats#336 Before the flips: week names across years, the grouping event, the grouped table placeholder, and a change too small to show (adversarial)

**Branch:** `stillstats-336-before-the-flips` vs `origin/main` (merge-base `39593a13` Merge pull request #377 from nick-vogel/stillstats-296-chart-toggles-on-in-staging)
**Reviewed at:** HEAD `e0e0ed67a5197095dc0be4c730f4b2430192d5e3` (`stillstats#336 Take a custom range's days from prefillOf too, and list the walk's row check in its header`), clean worktree, 21 files total, +560 / −83. Source: `apps/web/src/card-change.ts`, `apps/web/src/chart-grouping.ts`, `apps/web/src/ChartModes.tsx`, `apps/web/src/landing.ts`, `apps/web/src/MetricCharts.tsx`, `apps/web/src/NumbersTable.tsx`, `apps/web/src/numbers-table.ts`, `apps/web/src/Placeholder.tsx`, `apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/channel-summary.ts`, `apps/web/src/App.tsx`, `apps/web/src/app.css`. Docs and tests: `CONTEXT.md`, `README.md`, `apps/site/test/screenshot/browser-walk.ts`, and six suites under `apps/web/src/`.
**Reviewed against:** `stillstats#336` and its five acceptance criteria; parent epic `stillstats#245`; `AGENTS.md`; `.claude/rules/public-repository.md`. No prior review doc was read.
**Date:** 2026-12-10
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `e0e0ed67` on Node 26.3.0, Vitest 5.1.2, and headless Chrome against the built web app and stub API (`apps/site/test/screenshot/stub-api.ts`). Unit and happy-dom attacks ran through `docs/reviews/stillstats-336/repro/vitest.config.ts`, reusing the repo's config with `globalSetup` cleared and `include` narrowed to `docs/reviews/stillstats-336/repro/*.test.ts`. Scratch files for attacks that held were deleted; repros for all three confirmed breaks are preserved under `docs/reviews/stillstats-336/repro/`.

| Check                                                                                                                                                                             | Method                                                                                                                                                                                                                                                                           | Result                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Setup: the branch's web suites on HEAD                                                                                                                                            | `pnpm exec vitest run` on the 6 modified test files under `apps/web/src/`                                                                                                                                                                                                        | 6 files, 597 tests passed                                                                     |
| Setup: types, lint, private terms                                                                                                                                                 | `pnpm --filter @creator-analytics/web typecheck`, `pnpm --filter @creator-analytics/site typecheck`, `pnpm exec biome check` on all 19 changed code/style files, `pnpm check:private --range origin/main..HEAD`                                                                  | typecheck passed; biome 0 errors (39 pre-existing `app.css` warnings); `check:private` passed |
| Setup: API database suites                                                                                                                                                        | not run: branch changes no file under `apps/api/` or `packages/`                                                                                                                                                                                                                 | not run                                                                                       |
| Setup: full `pnpm test:browser` walk                                                                                                                                              | not run: targeted Chrome layout probe ran directly against `stub-api.ts` and built `apps/web/dist`                                                                                                                                                                               | not run                                                                                       |
| 1. Young channel placeholder vs landed table rows when `bounds` is known (window switch + Suspense fallback)                                                                      | executed in happy-dom: 148-day channel (`2026-05-10..2026-10-04`) on `last365`/`lifetime` under `quarter`, 45-day channel on `last90` under `month`, 10-day channel on `last28` under `week` (window switch with `channelBounds` and Suspense chunk fallback with `view.bounds`) | broke: finding 1                                                                              |
| 2. Valid URL custom ranges at year boundaries (`9999-12`, `0000-01`), wide custom range (`0001..9999`), and inverted `from > to` ranges in `periodCountOf` / `numbersTableRowsOf` | executed in Node/Vitest with 1.2s child-process timeouts for `9999-12-01..9999-12-31` (`week`/`month`/`quarter`) and `0000-01-01..0000-01-20` (`week`/`month`/`quarter`), timed `0001-01-01..9999-12-26`, and inverted `2026-10-07..2026-10-06`                                  | broke: finding 2                                                                              |
| 3a. Sub-unit differences on every sum card across currencies and locales                                                                                                          | executed in Vitest: `changeLineOf` on USD (`±0.004`), EUR (`de-DE`), JPY (`ja-JP`), zero base (`$0.00 (–)`), negative base, watch hours (`±2` min), counts, impressions                                                                                                          | held                                                                                          |
| 3b. Non-zero unit difference whose percent rounds to `0.0%`, including 3-column narrowing (`changeTextAt`)                                                                        | executed in Vitest: `±$0.01` on `$25.00` revenue and `−1` on `10,000` engaged views                                                                                                                                                                                              | broke: finding 3                                                                              |
| 4. Week names and x-axis labels across calendar years and edge inputs                                                                                                             | executed in Vitest: single calendar year starting on Thursday Jan 1 (`2026-01-01..2026-01-28`), multi-year range with all Mondays in 2025 (`2025-12-08..2026-01-04`), 3-year range (`2024-12-30..2026-01-11`), empty `days = []`                                                 | held                                                                                          |
| 5. `mostPeriodsOf` over 4-year leap and century non-leap cycles (`2024..2027`, `2098..2101`) and `periodCountOf` vs `periodsOf.length`                                            | executed in Vitest across all `videoWindowDays` and 4 groupings                                                                                                                                                                                                                  | held (contiguous ranges; inverted `from > to` broke: finding 2)                               |
| 6. `creationDay === null` bounds on `lifetime` and `last28`                                                                                                                       | executed in Vitest on `numbersTableRowsOf`                                                                                                                                                                                                                                       | held (brand-new `creationDay > lastProcessedDay` broke: finding 2)                            |
| 7. Concurrency: `VideoList` landing before `/summary`, and channel switching bounds isolation                                                                                     | executed in happy-dom via `api.hold` on `/summary` and `/videos` across 2 channels                                                                                                                                                                                               | held                                                                                          |
| 8. `chart_grouping_changed` product event on fallback, re-click, window switch, reset, and all 4 groupings                                                                        | executed in happy-dom with mocked `track`                                                                                                                                                                                                                                        | held                                                                                          |
| 9. AC 5: both flags off (`release_chart_grouping: false`, `release_card_comparison: false`)                                                                                       | executed in happy-dom with `?window=last28&group=week` and saved `chartGrouping: 'week'`                                                                                                                                                                                         | held                                                                                          |
| 10. Real Chrome layout probe on built web app + stub API                                                                                                                          | executed in headless Chrome at 1440px and 375px with `revenueSources` false/true across `last90` (`week`, `month`), `last28` (`week`), `last365` (`quarter`), and cross-year custom range `2025-12-01..2026-01-15` (`week`)                                                      | held (`dTop = 0px`, adjusted height within 1.22px, `tallRows = 0` at every width)             |
| 11. `release_chart_grouping: true` with `release_chart_toggles: false`                                                                                                            | executed in happy-dom on `last28`/`week`, `last90`/`month`, `last365`/`quarter`                                                                                                                                                                                                  | held                                                                                          |
| 12 to 15. Cache growth, failed preference save revert, `tfoot` wrapping, `VideoDetail` placeholder callers                                                                        | read at lines cited under Reviewed and Dismissed                                                                                                                                                                                                                                 | cleared                                                                                       |

**Overall:** Week names across years, `chart_grouping_changed`, sub-unit no-change formatting, flags-off invariance, and desktop/mobile Chrome layout on mature channels all hold. Three breaks were proved by execution: one **MEDIUM** merge blocker (introduced) where `MetricChartsPlaceholder` ignores known `bounds` when computing the grouping in force and therefore sizes a young channel's grouped table placeholder for an impossible grouping even in the Suspense chunk fallback; one **LOW** (introduced) where `periodCountOf` enters an infinite loop on valid URL custom ranges in `9999-12` or `0000-01`, stalls for ~290ms on wide ranges, and returns `1` for inverted `from > to` bounds; and one **LOW** (pre-existing, untouched) where `sumLineOf` still prints a signed zero percent (`(+0.0%)` / `(−0.0%)`) when a non-zero difference is under 0.05% of the earlier figure. Fix Finding 1 before merge; Findings 2 and 3 can ship as follow-ups or alongside it.

## Confirmed Issues

### 1. `MetricChartsPlaceholder` ignores `bounds` when choosing the grouping in force, causing a young channel's grouped table placeholder to hold rows for an impossible grouping — MEDIUM

- **Location:** `apps/web/src/Placeholder.tsx:230-239`, `apps/web/src/ChannelSummaryFigures.tsx:373-380`, `apps/web/src/numbers-table.ts:312-351`
- **Attribution:** introduced. `git show 39593a13:apps/web/src/Placeholder.tsx | grep -n 'numbersTableRowsOf'` shows the base passed no `bounds` and held `12` rows for `last28`, `last90`, `last365`, and `lifetime`. `git log --oneline -S'bounds' 39593a13..HEAD -- apps/web/src/Placeholder.tsx apps/web/src/ChannelSummaryFigures.tsx apps/web/src/numbers-table.ts` shows commits `7225ebdb`, `e28f470e`, and `062c3b75` wired `bounds` into `MetricChartsPlaceholder` and `numbersTableRowsOf` specifically to cut a young channel's window at `creationDay` via `prefillOf`, while leaving `Placeholder.tsx:232` passing unbounded `windowDaysOf(route)` into `chartGroupingsExpectedOf`. For a 10-day-old channel on `last28` under `week`, the base held 12 rows and landed 12 rows (0 jump), whereas this branch holds 4 rows and lands 12 rows (8-row jump).
- **Real-world trigger:** any creator with a channel younger than 180 days (e.g. 5 months old, 148 days — the branch's own test fixture in `apps/web/src/numbers-table.test.ts:328`) switching to `Last 365 days` or `Lifetime` with `Quarter` saved or in the URL, or a channel under 60 days on `Last 90 days` with `Month`, or under 14 days on `Last 28 days` with `Week`. It occurs both on every window switch (when `App` already holds `channelBounds` from `VideoList`) and on first page load during the lazy chart chunk Suspense fallback (`ChannelSummaryFigures.tsx:249-257`), where `/summary` has already answered and passed `view.bounds`. Not capped: MEDIUM is the ceiling for a layout jump that breaks the ticket's third promise on a real user path without corrupting data.

**Evidence**

```tsx
// apps/web/src/Placeholder.tsx:230-239
  const offered = grouped
    ? chartGroupingsExpectedOf(
        windowDaysOf(route),
        metrics,
        revenueConsented,
        charts,
        subscribersCard,
      )
    : ['day' as const]
  const grouping = groupingInForceOf(chartGroupingOf(route, saved), offered)
```

`windowDaysOf(route)` returns `365` for `last365`, `null` (all four groupings) for `lifetime`, `90` for `last90`, and `28` for `last28`, ignoring `bounds`. `MetricChartsPlaceholder` then passes the resulting `grouping` (e.g., `'quarter'` or `'week'`) together with `bounds` into `numbersTableRowsOf(route, revenueSourcesOf(saved), grouping, bounds)`, which counts periods of that impossible grouping over the truncated `creationDay..lastProcessedDay` range. Meanwhile landed `MetricCharts` calls `chartGroupingsOfferedOf(days, ...)` over the actual day count, falls back to the largest grouping that fits, and renders more rows.

**Failure mode**

Both repros execute full `App` renders with `release_chart_grouping: true` and `release_chart_toggles: true`:

| Case                                                                      | Channel age                         | Placeholder `--rows` held | Landed caption and rows            | Jump             |
| ------------------------------------------------------------------------- | ----------------------------------- | ------------------------- | ---------------------------------- | ---------------- |
| `last365` under `quarter` (window switch, `channelBounds` known)          | 148 days (`2026-05-10..2026-10-04`) | `5` (3 quarters)          | `Numbers by month`, `8` (6 months) | +3 rows (~105px) |
| `lifetime` under `quarter` (window switch, `channelBounds` known)         | 148 days (`2026-05-10..2026-10-04`) | `5` (3 quarters)          | `Numbers by month`, `8` (6 months) | +3 rows (~105px) |
| `last365` under `quarter` (Suspense chunk fallback, `view.bounds` landed) | 148 days (`2026-05-10..2026-10-04`) | `5` (3 quarters)          | `Numbers by month`, `8` (6 months) | +3 rows (~105px) |
| `last90` under `month` (window switch, `channelBounds` known)             | 45 days (`2026-08-21..2026-10-04`)  | `5` (3 months)            | `Numbers by week`, `9` (7 weeks)   | +4 rows (~140px) |
| `last28` under `week` (window switch, `channelBounds` known)              | 10 days (`2026-09-25..2026-10-04`)  | `4` (2 weeks)             | `Numbers by day`, `12` (10 days)   | +8 rows (~280px) |

**Recommended fix**

```diff
--- a/apps/web/src/numbers-table.ts
+++ b/apps/web/src/numbers-table.ts
@@ -309,7 +309,14 @@ export function numbersTableBoxRowsOf(sources: boolean): number {
-export function windowDaysOf(choice: WindowChoice): number | null {
+export function windowDaysOf(
+  choice: WindowChoice,
+  bounds: RangeBounds | null = null,
+): number | null {
+  if (bounds !== null && !isWindowAfterPublish(choice.window)) {
+    const { from, to } = prefillOf(choice, bounds)
+    return from === '' ? null : Math.max(0, rangeDaysOf({ from, to }))
+  }
   if (choice.window === 'lifetime') return null
   return choice.window === 'custom' ? rangeDaysOf(choice.range) : videoWindowDays[choice.window]
 }
--- a/apps/web/src/Placeholder.tsx
+++ b/apps/web/src/Placeholder.tsx
@@ -229,7 +229,7 @@ export function MetricChartsPlaceholder({
   const offered = grouped
     ? chartGroupingsExpectedOf(
-        windowDaysOf(route),
+        windowDaysOf(route, bounds),
         metrics,
         revenueConsented,
         charts,
--- a/apps/web/src/ChannelSummaryFigures.tsx
+++ b/apps/web/src/ChannelSummaryFigures.tsx
@@ -376,6 +376,7 @@ function ChannelSummaryPlaceholder({
               revenueConsented={revenueConsented}
               subscribersCard={subscribersCard}
               grouped={grouped}
+              bounds={bounds}
             />
           ) : type === 'numbersTable' ? (
```

**Remediation brief**

- **Design intent:** `MetricChartsPlaceholder` mirrors `MetricCharts`'s grouping resolution (`chartGroupingsExpectedOf` + `groupingInForceOf`) before sizing both the charts toolbar/toggles and the numbers table rows (`numbersTableRowsOf`). Whenever `bounds` is known for a channel summary window (`!isWindowAfterPublish`), `prefillOf(choice, bounds)` defines the exact inclusive start/end day span the API resolves; both `offered` (which enforces the 14/60/180-day grouping thresholds) and `numbersTableRowsOf` must read the same bounded day span so the placeholder never sizes a table for a grouping the landed card cannot offer. When `bounds` is `null` or `creationDay` is `null` on `lifetime`, `windowDaysOf` falls back to the unbounded window length (`null` for `lifetime`). When `bounds` has `creationDay > lastProcessedDay` (a channel created inside Google's processing delay), `Math.max(0, rangeDaysOf({ from, to }))` yields `0`, `groupingsOfferedOf(0)` yields `[]`, `groupingInForceOf` falls back to `'day'`, and nothing throws.
- **Full surface:** `apps/web/src/numbers-table.ts:312-315` (`windowDaysOf` signature and bounded calculation); `apps/web/src/Placeholder.tsx:232` (pass `bounds` to `windowDaysOf(route, bounds)` and update the JSDoc at `:180-196` and `:219-221` that currently says `bounds` is used only for the numbers table); `apps/web/src/ChannelSummaryFigures.tsx:373-380` (pass `bounds={bounds}` to `part="charts"` in `ChannelSummaryPlaceholder`, matching `part="table"` at `:389` and `SummaryFiguresView`'s Suspense fallback at `:256`). Only two production call sites of `windowDaysOf` exist (`Placeholder.tsx:232` and `numbers-table.ts:349`).
- **Must preserve:** `apps/web/src/numbers-table.ts:349` (`periodsExpectedOf`) must keep calling `windowDaysOf(choice)` with no `bounds` argument so that under `Day` (and when `release_chart_grouping` is off), the table placeholder's row count stays independent of `bounds` (commit `e38f7746`, AC 5). Existing 1-arg callers in `apps/web/src/numbers-table.test.ts:341-351` and `apps/web/src/placeholder.test.ts` (where `bounds` defaults to `null`) must stay green; `apps/web/src/numbers-table.test.ts:328-340` continues to pass because `numbersTableRowsOf` itself is unchanged; `apps/web/src/chart-grouping.test.ts` and `apps/web/src/lazy-charts-grouping.test.ts` must stay green.
- **Do not touch:** `numbersTableRowsOf`'s `cut = grouping !== 'day' && bounds !== null && !isWindowAfterPublish(choice.window)` guard (`apps/web/src/numbers-table.ts:344`), which keeps `Day` unchanged when flags are off (Attack 9, Dismissed); `VideoDetail.tsx:511`, which does not pass `grouped` or `bounds` (Dismissed).
- **Proof:**
  - `pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . young-channel-bounds` (`docs/reviews/stillstats-336/repro/young-channel-bounds.test.ts`, fails 4/4 on HEAD)
  - `pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . suspense-young-channel` (`docs/reviews/stillstats-336/repro/suspense-young-channel.test.ts`, fails 1/1 on HEAD)

---

### 2. `periodCountOf` enters an infinite loop on valid URL custom ranges in `9999-12` or `0000-01`, stalls synchronously on wide ranges, and returns `1` for inverted `from > to` ranges — LOW

- **Location:** `apps/web/src/chart-grouping.ts:196-202`, called from `apps/web/src/numbers-table.ts:347`
- **Attribution:** introduced. `git show 39593a13:apps/web/src/chart-grouping.ts | grep -n periodCountOf` prints nothing; `git log --oneline -S'periodCountOf' 39593a13..HEAD` shows commit `2cafa1cc` introduced `periodCountOf`, and `e0e0ed67` routed custom ranges through `prefillOf` into `periodCountOf`. On `$BASE`, `numbersTableRowsOf` used O(1) `daysFrom` via `windowDaysOf` and never looped or hung on `0000-01` or `9999-12`.
- **Real-world trigger:** opening a hand-edited or crafted link accepted by `listRouteOf` / `customRangeOfDays` (which accepts any valid `YYYY-MM-DD` with `from <= to`, relying on `/summary` returning `invalid_range` for `useRangeFallback` to redirect to `last28`), such as `/app/?window=custom&from=9999-12-01&to=9999-12-31&group=week` (or `month`, `quarter`, or `from=0000-01-01&to=0000-01-20&group=week`) with `release_chart_grouping` on. Because `ChannelSummaryPlaceholder` renders before `/summary` responds, `periodCountOf` freezes the tab in an infinite loop so the fallback redirect never runs. Separately, for a channel created within Google's processing delay (`creationDay > lastProcessedDay` in the same week/month/quarter, `apps/api/src/calendar-range.ts:82`), `prefillOf` returns `from > to` and `periodCountOf` returns `1` instead of `0`. Rated **LOW**: normal UI calendar interactions cannot pick year `0000` or `9999` (only manual/crafted URLs reach the infinite loop), and on `creationDay > lastProcessedDay` the landed table renders `null` regardless of whether the placeholder holds 2 or 3 rows. Upgrade to MEDIUM if untrusted external links to `/app/?window=custom&...` are treated as a browser DoS surface.

**Evidence**

```ts
// apps/web/src/chart-grouping.ts:196-202
export function periodCountOf(from: string, to: string, grouping: ChartGrouping): number {
  if (grouping === 'day') return rangeDaysOf({ from, to })
  const { startOf, lengthOf } = periodRules[grouping]
  let count = 0
  for (let start = startOf(from); start <= to; start = addDays(start, lengthOf(start))) count += 1
  return count
}
```

1. When `start` steps past `9999-12-31` (or `startOf('0000-01-01')` steps before `0000-01-01`), `Date.prototype.toISOString()` emits a 6-digit expanded year (`"+010000-01-03T..."` or `"-000001-12-27T..."`). `addDays`'s `.slice(0, 10)` truncates it to `"+010000-01"` or `"-000001-12"`, which V8 `Date.parse` re-parses as day `01` of that month on every iteration, leaving `start` fixed forever while `"+010000-01" <= "9999-12-31"` (`'+' < '9'`) and `"-000001-12" <= "0000-01-20"` (`'-' < '0'`) remain `true`.
2. For `0000-01-01..0000-01-20` under `month` and `quarter`, `monthStartOf` calls `new Date(Date.UTC(0, 0, 1))`, which JavaScript maps to year `1900` (`'1900-01-01' > '0000-01-20'`), returning `0` instead of `1`.
3. For `0001-01-01..9999-12-26` under `week`, the loop executes 521,774 iterations synchronously (~290ms) to compute a count `numbersTableRowsOf` caps at `10`.
4. When `from > to` share the same period start (e.g., `'2026-10-07'` and `'2026-10-06'`, both in Monday `'2026-10-05'`), `startOf(from) <= to` holds once and returns `1` instead of `0`.

**Failure mode**

`docs/reviews/stillstats-336/repro/period-count-bounds.test.ts` fails 7/7 assertions on HEAD:

- `9999-12-01..9999-12-31` under `week`, `month`, and `quarter`, and `0000-01-01..0000-01-20` under `week`: each child process times out at 1200ms and is killed with `SIGTERM` (infinite loop).
- `0000-01-01..0000-01-20` under `month` and `quarter`: returns `0` instead of `1`.
- `0001-01-01..9999-12-26` under `week`: takes ~290ms synchronously.
- `2026-10-07..2026-10-06` under `week`, `month`, and `quarter`: returns `1` instead of `0`.

**Recommended fix**

```diff
--- a/apps/web/src/chart-grouping.ts
+++ b/apps/web/src/chart-grouping.ts
@@ -194,10 +194,20 @@ function pointOf(days: ChartDay[]): ChartDay {
  * included, as `periodsOf` groups them: one a day under Day.
  */
 export function periodCountOf(from: string, to: string, grouping: ChartGrouping): number {
+  if (from > to) return 0
   if (grouping === 'day') return rangeDaysOf({ from, to })
-  const { startOf, lengthOf } = periodRules[grouping]
-  let count = 0
-  for (let start = startOf(from); start <= to; start = addDays(start, lengthOf(start))) count += 1
-  return count
+  if (grouping === 'week') {
+    const dayMs = 24 * 60 * 60 * 1000
+    const weekIndex = (day: string) => Math.floor((Math.round(Date.parse(day) / dayMs) + 3) / 7)
+    return weekIndex(to) - weekIndex(from) + 1
+  }
+  const [fromYear = 0, fromMonth = 1] = from.split('-').map(Number)
+  const [toYear = 0, toMonth = 1] = to.split('-').map(Number)
+  if (grouping === 'month') return (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1
+  return (
+    (toYear - fromYear) * 4 +
+    (Math.floor((toMonth - 1) / 3) - Math.floor((fromMonth - 1) / 3)) +
+    1
+  )
 }
```

**Remediation brief**

- **Design intent:** `periodCountOf(from, to, grouping)` counts how many Monday-to-Sunday weeks, calendar months, calendar quarters, or days the inclusive Pacific reporting range `[from, to]` touches, matching `periodsOf(days, grouping).length` for every contiguous `YYYY-MM-DD` range without iterating period-by-period or relying on `addDays`'s 4-digit ISO slice or `Date.UTC(0, ...)` year-mapping. `1970-01-01` (epoch day `0`) is a Thursday (offset `+3` from Monday), so `Math.floor((epochDay + 3) / 7)` assigns every calendar day its exact Monday-to-Sunday week index across all positive and negative epoch days (including `0000-01-01` through `9999-12-31`). Cross-checked against the existing implementation across 35,064 `(grouping, endDate, windowLength)` cases over a full 4-year cycle with 0 mismatches. If a caller passes invalid non-`YYYY-MM-DD` strings, `Date.parse` yields `NaN`, as the existing `addDays` loop also does; all production callers pass validated `CustomRange` or API `RangeBounds` strings with `from === ''` guarded in `periodsExpectedOf`.
- **Full surface:** `apps/web/src/chart-grouping.ts:196-202` (`periodCountOf`). Its only callers are `mostPeriodsOf` (`apps/web/src/chart-grouping.ts:225`) and `periodsExpectedOf` (`apps/web/src/numbers-table.ts:347`). Also check `apps/web/src/chart-grouping.ts:204-209` (`mostPeriods` cache comment mentions timing in Vitest, which remains valid as a cache or can be kept as-is).
- **Must preserve:** exact agreement with `periodsOf(days, grouping).length` for every contiguous range across leap years and year boundaries; all tests in `apps/web/src/numbers-table.test.ts` and `apps/web/src/chart-grouping.test.ts`.
- **Do not touch:** `packages/api-types/src/days.ts` (`addDays`), which has wider API callers outside this ticket; `periodRules` in `apps/web/src/chart-grouping.ts:98-134`, which `periodsOf` uses on real API day series.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . period-count-bounds` (`docs/reviews/stillstats-336/repro/period-count-bounds.test.ts`, fails 7/7 on HEAD).

---

### 3. `sumLineOf` still renders a signed zero percent (`(+0.0%)` / `(−0.0%)`) when a non-zero difference is under 0.05% of the earlier figure — LOW

- **Location:** `apps/web/src/card-change.ts:221-226`
- **Attribution:** pre-existing, untouched. `git show 39593a13:apps/web/src/card-change.ts | sed -n '221,226p'` shows lines 221–226 are identical on the merge-base. This branch changed only line 209 (`if (difference === 0)` → `if (size === textOf(0, locale))`), addressing differences that round to zero in the card's unit while leaving percents that round to `0.0%` signed.
- **Real-world trigger:** any channel where the current figure differs from the earlier range by at least one display unit (e.g., `$25.01` vs `$25.00` revenue, or `9,999` vs `10,000` engaged views) while `Math.abs(difference) / Math.abs(before) < 0.0005` (`0.05%`). The full line renders `+$0.01 (+0.0%)` / `−$0.01 (−0.0%)` / `−1 (−0.0%)`, and on a 3-column card (`changeTextAt`), where the full string exceeds 11 characters, the card displays `(+0.0%)` or `(−0.0%)` alone — a signed zero. Rated **LOW** (pre-existing, untouched by this branch; display-only nuance; follow-up material rather than a merge blocker).

**Evidence**

```ts
// apps/web/src/card-change.ts:221-226
    const percent = percentOf(Math.abs(difference) / Math.abs(before), locale)
    return {
      text: `${sign}${size} (${sign}${percent})`,
      percent: `(${sign}${percent})`,
      spoken: `${difference > 0 ? 'Up' : 'Down'} ${percent}, ${size} ${more} than ${previous}`,
    }
```

**Failure mode**

`docs/reviews/stillstats-336/repro/signed-zero-percent.test.ts` runs `changeLineOf` and `changeTextAt(..., 3)` on `$25.01` vs `$25.00`, `$24.99` vs `$25.00`, and `9,999` vs `10,000`:

- `$25.01` vs `$25.00`: `text` is `+$0.01 (+0.0%)`, 3-column `changeTextAt` is `(+0.0%)`.
- `$24.99` vs `$25.00`: `text` is `−$0.01 (−0.0%)`, 3-column `changeTextAt` is `(−0.0%)`.
- `9,999` vs `10,000`: `text` is `−1 (−0.0%)`.

**Recommended fix**

Confirm with Nick first (`card-change.ts:20-25` notes every copy form here is approved word for word by Nick) whether a non-zero unit change whose percent rounds to `0.0%` should drop the sign on the percent (`+$0.01 (0.0%)` and `(0.0%)` when narrow) or use another form; if unsigned `0.0%` is approved:

```diff
--- a/apps/web/src/card-change.ts
+++ b/apps/web/src/card-change.ts
@@ -219,9 +219,10 @@ function sumLineOf(textOf: (value: number, locale?: string) => string, measure:
       }
     }
     const percent = percentOf(Math.abs(difference) / Math.abs(before), locale)
+    const percentSign = percent === percentOf(0, locale) ? '' : sign
     return {
-      text: `${sign}${size} (${sign}${percent})`,
-      percent: `(${sign}${percent})`,
+      text: `${sign}${size} (${percentSign}${percent})`,
+      percent: `(${percentSign}${percent})`,
       spoken: `${difference > 0 ? 'Up' : 'Down'} ${percent}, ${size} ${more} than ${previous}`,
     }
   }
```

**Remediation brief**

- **Design intent:** `sumLineOf` writes a sum card's signed difference and bracketed percent change without ever rendering a signed zero. When `size` is non-zero in the card's unit but `percent` formats identically to `percentOf(0, locale)`, omitting the sign on the percent prevents `(+0.0%)` / `(−0.0%)`, especially when `changeTextAt` narrows a 3-column card to the bracketed percent alone.
- **Full surface:** `apps/web/src/card-change.ts:221-226` (`sumLineOf`, shared by `countChangeOf`, `watchHoursChangeOf`, `revenueChangeOf`, and `impressionsChangeOf`). `ctrChangeOf` (`:316-337`) and `averageViewDurationChangeOf` (`:346-363`) carry no percent.
- **Must preserve:** all existing cases in `apps/web/src/card-change.test.ts` (319 tests), including sub-unit no-change lines (`$0.00 (0.0%)`, `0.0 (0.0%)`, `0 (0.0%)`) and zero-base en-dash lines (`$0.00 (–)`).
- **Do not touch:** `apps/web/src/card-change.ts:209-212` (the sub-unit no-change branch introduced by this branch, which held in Attack 3a).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . signed-zero-percent` (`docs/reviews/stillstats-336/repro/signed-zero-percent.test.ts`, fails 1/1 on HEAD).

## Reviewed and Dismissed

- held: sub-unit differences in `sumLineOf` across USD (`±0.004`), EUR (`de-DE`), JPY (`ja-JP`), zero base (`$0.00 (–)`), negative base, watch hours (`±2` min), counts, and impressions all returned unsigned zero in the card's own unit with `"No change from the previous 28 days"`.
- held: week names and x-axis labels (`periodsOf`, `periodNameOf`, `axisNameOf`, `periodHoverOf`) across a single calendar year whose first Monday lies in the previous year (`2026-01-01..2026-01-28`, shows no year anywhere per `CONTEXT.md`), a multi-year range whose Mondays all fall in 2025 (`2025-12-08..2026-01-04`), a 3-year range (`2024-12-30..2026-01-11`), and empty `days = []`.
- held: `mostPeriodsOf` over both a 4-year leap cycle (`2024..2027`) and a century non-leap cycle (`2098..2101`) matched the true maximum for every `videoWindowDays` length (`1, 7, 28, 90, 365`) across `week`, `month`, and `quarter`, and `periodCountOf` matched `periodsOf(days, grouping).length` for every tested contiguous range.
- held: `creationDay === null` in `numbersTableRowsOf` holds the full 12-row box on `lifetime` (via `from === ''` guard in `periodsExpectedOf`) and cuts `last28` accurately at `lastProcessedDay` (6 rows for a Sunday-ending channel).
- held: concurrency on first load and channel switch — when `VideoList` answers before `/summary` on a Sunday-ending channel, the placeholder refines from 7 rows (`mostPeriodsOf`) to 6 rows (`periodCountOf`) once (never twice), and switching channels clears the previous channel's bounds via `useChannelBounds` (`ControlsBar.tsx:55-61`).
- held: `chart_grouping_changed` product event (`useChartGrouping` in `ChartModes.tsx:65-81`) sent zero events on fallback from saved `quarter` to `week`, on re-clicking the active or fallback segment (leaving saved `quarter` intact), on window switches, and on preference reset, and sent exact `{ name: 'chart_grouping_changed', grouping }` payloads with no extra keys for all four groupings.
- held: AC 5 — with `release_chart_grouping: false` and `release_card_comparison: false`, placeholder rows stayed daily (`12`), `.numbers-table-periods` was not applied, caption stayed `"Numbers by day"`, no `"Week of"` labels appeared, and zero `chart_grouping_changed` events fired even with `?window=last28&group=week` and saved `chartGrouping: 'week'`.
- held: headless Chrome layout probe on the built web app and `stub-api.ts` at 1440px and 375px (`release_summary_rhythm`, `release_chart_toggles`, `release_chart_grouping` on, `revenueSources` false and true) across `last90` (`week`, `month`), `last28` (`week`), `last365` (`quarter`), and cross-year custom range `2025-12-01..2026-01-15` (`week`) — `dTop` was `0px` on every calendar window, heading-adjusted height difference was within `1.22px` (`0px` on `last90` `week`), and `tallRows` was `0` at every width.
- held: `release_chart_grouping: true` with `release_chart_toggles: false` held the grouped table placeholder rows (`7`, `6`, `7`) on `last28`/`week`, `last90`/`month`, and `last365`/`quarter` and rendered `.numbers-table-periods` on landing.
- cleared: `apps/web/src/chart-grouping.ts:209` (`mostPeriods` cache) — cannot grow unboundedly because `mostPeriodsOf` is only called from `periodsExpectedOf` (`numbers-table.ts:350`) when `choice.window !== 'custom'`, limiting keys to fixed `videoWindowDays` × 3 groupings (at most 15 entries).
- cleared: `apps/web/src/ChartModes.tsx:73-78` (`useChartGrouping` on failed preference save) — mirrors `useChartMode` (`ChartModes.tsx:24-29`) verbatim; failed save reverts preference and address via `routeAfterFailedSave` (`route.ts:515`).
- cleared: `apps/web/src/app.css:2827-2838` (`tfoot` wrapping in `.numbers-table-periods` at 375px) — `moneyTextOf` preserves non-breaking spaces in currency formats and numeric totals have no wrap breaks; Chrome probe confirmed single-line `tfoot` at 375px and 320px.
- cleared: `apps/web/src/VideoDetail.tsx:511` (`MetricChartsPlaceholder` caller) — omits `grouped` and `bounds`, defaulting to `grouped = false, bounds = null`, so video detail placeholders stay daily as designed.
- not run: API database suites — branch touches no files under `apps/api/` or `packages/`.
- not run: full `pnpm test:browser` walk — replaced by the targeted headless Chrome probe above covering all `#336` grouped table placeholder states and widths.

## Verdict

**Not ready to merge as-is.** One **MEDIUM** break blocks merge (Finding 1, introduced: young channel placeholder uses unbounded `windowDaysOf` for grouping selection while passing `bounds` to `numbersTableRowsOf`), and two **LOW** breaks are follow-up items (Finding 2, introduced: `periodCountOf` year-boundary infinite loop, wide-range stall, and `from > to` count; Finding 3, pre-existing, untouched: signed zero percent on non-zero differences under 0.05%).

## Remediation — 2026-12-10

| Finding    | Commit                                                                   | Proof                                                                                                                                                                                                                                                                                          | Comments added                                                                                                                                                              | Verify verdict                                                  |
| ---------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1 (MEDIUM) | `a31e1e3b` a young channel's place holds a grouping it cannot land under | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . young-channel-bounds suspense-young-channel` (5 of 5), and the new cases in `apps/web/src/chart-grouping.test.ts` and `apps/web/src/lazy-charts-grouping.test.ts`; web suite 3719 passed | 9 test comment lines naming the grouping thresholds behind each expected value, and docblock updates to `windowDaysOf`, `MetricChartsPlaceholder` and `FakeApi.creationDay` | fixed (proved by execution)                                     |
| 2 (LOW)    | deferred                                                                 | not run                                                                                                                                                                                                                                                                                        | n/a                                                                                                                                                                         | LOW tail, not worked this round                                 |
| 3 (LOW)    | deferred                                                                 | not run                                                                                                                                                                                                                                                                                        | n/a                                                                                                                                                                         | LOW tail, pre-existing; the wording needs Nick's approval first |

## Approach decisions

- The window the placeholder expects groupings over is cut by the channel's bounds with `prefillOf`, through `windowDaysOf(choice, bounds)`, the same rule `periodsExpectedOf` uses for the table's rows; `periodsExpectedOf` keeps calling `windowDaysOf(choice)` without bounds so Day's place stays as on main.
- A test that needs a young channel sets `FakeApi.creationDay`, which every fake answer carries, in place of wrapping `fetch` as the repros do.
