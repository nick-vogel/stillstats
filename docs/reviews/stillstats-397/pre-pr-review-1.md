# Pre-PR review: stillstats#397 The numbers table's columns follow the layout's card order (adversarial)

**Branch:** `stillstats-397-table-columns-follow-cards` vs `origin/main` (merge-base `494abd1d` Merge pull request #399 from nick-vogel/stillstats-391-modes-and-grouped-avd)
**Reviewed at:** HEAD `21ece75fb43e68b516ddd479a7d8474142a01f88` (`Merge remote-tracking branch 'origin/main' into stillstats-397-table-columns-follow-cards`), clean worktree, 10 files total (`CONTEXT.md`, `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/MetricCharts.tsx`, `apps/web/src/NumbersTable.tsx`, `apps/web/src/VideoDetail.tsx`, `apps/web/src/chart-toggles.test.ts`, `apps/web/src/numbers-table.test.ts`, `apps/web/src/numbers-table.ts`, `apps/web/src/video-chart-toggles.test.ts`), +511 / −50.
**Reviewed against:** `stillstats#397` and its six acceptance criteria; parent epic `stillstats#246`; `stillstats#394`; `AGENTS.md`; `.claude/rules/public-repository.md`; global rules (`tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `comments-must-be-load-bearing`). No prior review doc was read.
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `21ece75f` on Node 26.3.0 and Vitest 5.1.2. Targeted probes ran through `docs/reviews/stillstats-397/repro/vitest.config.ts`, reusing the repo's config with `globalSetup` cleared and `include` narrowed to `docs/reviews/stillstats-397/repro/*.test.ts`. Scratch probes for attacks that held were deleted; the repro for the one confirmed LOW break is preserved under `docs/reviews/stillstats-397/repro/`.

| Check                                                                                                | Method                                                                                                                                                                                                                                                                                                                                                                                                                               | Result                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Setup: workspace typecheck, Biome lint, private terms                                                | `pnpm -r typecheck` (all 19 workspace packages, including `apps/site/test/tsconfig.json`), `pnpm exec biome check` on all 10 changed files, `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                           | all passed (0 errors, 0 warnings)                                                                                                                                  |
| Setup: touched suites and full web suite (default flags)                                             | `pnpm exec vitest run apps/web/src/numbers-table.test.ts apps/web/src/chart-toggles.test.ts apps/web/src/video-chart-toggles.test.ts` (3 files, 170 tests) and `pnpm exec vitest run apps/web` (97 files, 3,974 tests)                                                                                                                                                                                                               | all passed                                                                                                                                                         |
| Setup: related web suites under `release_chart_toggles: true`                                        | `STILLSTATS_SUITE_FLAGS='{"release_chart_toggles":true}' pnpm exec vitest run` on `heading-notes`, `numbers-table`, `chart-toggles`, `video-chart-toggles`, `components`, `chart-grouping`, `card-change`                                                                                                                                                                                                                            | 6/7 files passed (846/848 tests); the 2 failures in `chart-grouping.test.ts:494, :530` are pre-existing `stillstats#293` views-line-split pins unrelated to `#397` |
| 1. Edge layouts (`NumbersTable` + `ChannelSummaryFigures`)                                           | executed in happy-dom: reordered layout without `charts` card, `[revenue, watchTime]` without `engagedViews` (RPM hidden) with `revenueSources: true`, `[ctr, impressions, views, engagedViews]` under Week grouping (`HeldDays` on history columns only), `Everything` with `revenueSources: true`, and non-table-only layout (`subscribers`, `subscribersGained`, `averageViewDuration`)                                           | held                                                                                                                                                               |
| 2. Staging flag matrix + live revenue sources toggle + toggletips + sort                             | executed in happy-dom: `release_chart_toggles`, `release_summary_rhythm`, `release_chart_grouping`, and `release_card_comparison` all on in `everythingReordered`; verified `"About this revenue"` toggletip on moved `Estimated revenue` (col 2), live click on `"Show revenue sources"`, handoff to `"About other sources"` on moved `"Other"` column, and sorting by `"Other"` (`"Other, highest first"`)                         | held                                                                                                                                                               |
| 3. Edit-mode transitions (`ChannelSummaryFigures` + `NumbersTable`)                                  | executed in happy-dom: in edit mode with `revenueSources: true`, sorted by `Estimated revenue`, moved `revenue` right (`ArrowRight`) verifying colgroup + subheadings + cells + `aria-sort="descending"` move together, removed `revenue` verifying reset to `"Date, newest first"`, and added `Impressions` verifying it appears at its card's place                                                                                | held                                                                                                                                                               |
| 4. Video detail screen isolation under reordered layouts                                             | executed in happy-dom: rendered `videos/video-1` with `everythingReordered`, with a reordered layout lacking `views`, and with `revenueOnlySaved`, all with `revenueSources: true` and `release_chart_toggles: true`                                                                                                                                                                                                                 | held                                                                                                                                                               |
| 5. `tests-can-go-red` check on new tests (`video-chart-toggles.test.ts:503-517` et al.)              | executed in happy-dom: verified `video-chart-toggles.test.ts:503-517` matches `$BASE` inherently because a video detail screen's own card order equals `$BASE`'s fixed order, while genuinely catching both dropping `!viewsCharted` in `tableColumnOrderOf` and passing `chartOrderOf(layout)` instead of `detailCharts` to `VideoDetail`; confirmed every channel-summary and `viewsTableOf(..., { order })` test fails on `$BASE` | held                                                                                                                                                               |
| 6. `tableColumnOrderOf` & `viewsTableOf` with `'revenue'` omitted `'rpm'` (`numbers-table.ts:77-86`) | executed in Vitest (`docs/reviews/stillstats-397/repro/table-column-order-revenue-without-rpm.test.ts`): called `tableColumnOrderOf(['revenue', 'engagedViews', 'watchTime'])` and `viewsTableOf(..., { sources: true, metrics: new Set(['revenue', 'watchTime']), order: ['revenue', 'watchTime'] })`                                                                                                                               | broke: finding 1                                                                                                                                                   |
| 7. Differential identity of `viewsTableOf` vs `$BASE` (`494abd1d`)                                   | executed in Vitest: imported `git show 494abd1d:apps/web/src/numbers-table.ts` from a temp folder and compared against HEAD across 2,640 combinations with `order: undefined`, plus verified row/total text and sort invariance across `order` permutations                                                                                                                                                                          | held                                                                                                                                                               |
| 8. Direct `MetricCharts` caller contracts and edge inputs                                            | executed in happy-dom / Vitest: `MetricCharts` with `toggled: false` + `chartOrder`, `toggled: true` + `chartOrder: undefined`, `days: []`, plus `tableColumnOrderOf([])`, duplicate charts, and non-table-only charts                                                                                                                                                                                                               | held                                                                                                                                                               |
| 9. Duplicate metric cards and live layout switching                                                  | executed in happy-dom: layout with duplicate `watchTime` and `revenue` cards (first card wins, no duplicate columns) and live switch from `Everything` to `Revenue only` with `revenueSources: true`                                                                                                                                                                                                                                 | held                                                                                                                                                               |
| 10. 2D HTML table header-grid geometry and CSS rules                                                 | executed in happy-dom: validated `rowSpan`/`colSpan` 2D placement matrix (zero overlaps, zero gaps, exact 1:1 `thead`/`tbody`/`tfoot` column alignment) across 5 layouts including mid-table `Revenue sources` colgroup; inspected `apps/web/src/app.css:2772-2891`                                                                                                                                                                  | held                                                                                                                                                               |
| 11. Live Chrome browser walk (`pnpm test:browser`, AC 5)                                             | not run: requires running local servers and headless Chrome; statically verified `apps/site/test/screenshot/browser-walk.ts:9423-9488` via `apps/site/test/tsconfig.json`, Biome, and DOM selector compatibility with `release_summary_rhythm` toggletips                                                                                                                                                                            | not run                                                                                                                                                            |
| 12. `CONTEXT.md` terminology and placeholder/grid consistency                                        | read `CONTEXT.md:62`, `apps/web/src/ChannelSummaryFigures.tsx:218, 262`, and `apps/web/src/Placeholder.tsx:397-407`                                                                                                                                                                                                                                                                                                                  | cleared                                                                                                                                                            |

**Overall:** Every production user path for `stillstats#397` holds across channel summary layouts (including reordered layouts without a `charts` card, layouts without `engagedViews`, `Everything` with mid-table revenue sources, `Revenue only`, edit-mode moves/removes/adds, duplicate cards, full staging flags with toggletips, and video detail isolation), and `viewsTableOf` is byte-identical to `$BASE` across 2,640 flag-off input combinations. One **LOW** edge-input break was proved by execution: the exported `tableColumnOrderOf` function (`apps/web/src/numbers-table.ts:77-86`) attaches `rpm` and the revenue source columns only to `'rpm'`, so a partial `ChartCard[]` containing `'revenue'` without `'rpm'` detaches `rpm` and the revenue sources to the end of the table instead of keeping them right after `estimatedRevenue` (capped at LOW because every current production caller supplies `'rpm'` immediately after `'revenue'`). There are no merge blockers.

## Confirmed Issues

### 1. `tableColumnOrderOf` detaches `rpm` and revenue sources from `estimatedRevenue` when a partial chart list includes `'revenue'` without `'rpm'` — LOW

- **Location:** `apps/web/src/numbers-table.ts:77-86` (with `chartColumns` at `:48-59`)
- **Attribution:** introduced by commit `d29ff97dc17a4ae08ee6072c5fdad0e960f09908` (`stillstats#397 The numbers table's columns follow the layout's card order`). `git show 494abd1dcf8fa80b8ab37a233b028fa998246d32:apps/web/src/numbers-table.ts | grep -n -A8 'tableColumnOrderOf'` returns no match; `git log --oneline --reverse -S'tableColumnOrderOf' 494abd1dcf8fa80b8ab37a233b028fa998246d32..HEAD` shows only `d29ff97d`.
- **Real-world trigger:** no current production user path reaches this state, because `ChannelSummaryFigures.tsx:218` builds `chartOrder` through `chartOrderOf(cards)` (which emits `['revenue', 'rpm']` via `cardCharts.revenue` in `apps/web/src/metric-charts.ts:710`) and `VideoDetail.tsx:292` passes `detailCharts` (`['engagedViews', 'watchTime', 'revenue', 'rpm']` in `apps/web/src/video-detail.ts:45`). A future caller or screen passing a partial `ChartCard[]` with `'revenue'` and no `'rpm'` (for instance, a screen whose cards include revenue and watch time without an RPM chart) would render `Revenue sources` detached at the end of the table after unrelated columns. Capped at LOW because there is no current production user path; upgrade to MEDIUM if any caller passes a `ChartCard[]` containing `'revenue'` without `'rpm'` (check via `git grep -n 'tableColumnOrderOf\|chartOrder=' apps/web/src/`).

**Evidence**

```ts
// apps/web/src/numbers-table.ts:48-59, 77-86
const chartColumns: Record<ChartCard, readonly ValueColumn[]> = {
  ...
  revenue: ['estimatedRevenue'],
  rpm: ['rpm', ...revenueSourceSortKeys],
  ...
}
export function tableColumnOrderOf(charts: readonly ChartCard[]): ValueColumn[] {
  const viewsCharted = charts.includes('views')
  const placed = charts.flatMap((chart) =>
    chart === 'engagedViews' && !viewsCharted
      ? (['engagedViews', 'views'] as const)
      : chartColumns[chart],
  )
  const unique = [...new Set(placed)]
  return [...unique, ...fixedValueColumns.filter((column) => !unique.includes(column))]
}
```

`tableColumnOrderOf` explicitly handles partial chart lists that omit `'views'` (`chart === 'engagedViews' && !viewsCharted`), keeping `'views'` right after `'engagedViews'`, and its JSDoc (`:69-75`) states that RPM and the revenue sources follow revenue. Because `rpm` and `revenueSourceSortKeys` are emitted only under `'rpm'`, omitting `'rpm'` from `charts` leaves all four columns out of `placed`, so `fixedValueColumns.filter(...)` appends them at the very end.

**Failure mode**

`docs/reviews/stillstats-397/repro/table-column-order-revenue-without-rpm.test.ts` fails 2/2 on HEAD:

- `tableColumnOrderOf(['revenue', 'engagedViews', 'watchTime'])` returns `['estimatedRevenue', 'engagedViews', 'views', 'estimatedMinutesWatched', 'impressions', 'ctr', 'rpm', 'estimatedAdRevenue', 'estimatedRedPartnerRevenue', 'otherSources']` instead of placing `rpm` and the three revenue sources immediately after `estimatedRevenue`.
- `viewsTableOf(..., { sources: true, metrics: new Set(['revenue', 'watchTime']), order: ['revenue', 'watchTime'] })` returns `columns: ['day', 'estimatedRevenue', 'estimatedMinutesWatched', 'estimatedAdRevenue', 'estimatedRedPartnerRevenue', 'otherSources']`, splitting the revenue source columns away from `Estimated revenue` behind `Watch hours`.

**Recommended fix**

```diff
--- a/apps/web/src/numbers-table.ts
+++ b/apps/web/src/numbers-table.ts
@@ -76,10 +76,13 @@ const fixedValueColumns: readonly ValueColumn[] = [
  */
 export function tableColumnOrderOf(charts: readonly ChartCard[]): ValueColumn[] {
   const viewsCharted = charts.includes('views')
+  const rpmCharted = charts.includes('rpm')
   const placed = charts.flatMap((chart) =>
     chart === 'engagedViews' && !viewsCharted
       ? (['engagedViews', 'views'] as const)
-      : chartColumns[chart],
+      : chart === 'revenue' && !rpmCharted
+        ? revenueColumns
+        : chartColumns[chart],
   )
   const unique = [...new Set(placed)]
   return [...unique, ...fixedValueColumns.filter((column) => !unique.includes(column))]
```

**Remediation brief**

- **Design intent:** `tableColumnOrderOf` maps a screen's chart list to a full permutation of `fixedValueColumns` so `viewsTableOf` can sort `valueCellsOf(...)` without changing which columns show. Just as `'engagedViews'` keeps `'views'` immediately after it when `'views'` is absent from `charts`, `'revenue'` should keep `rpm` and the three `revenueSourceSortKeys` (`revenueColumns`) immediately after `estimatedRevenue` whenever `'rpm'` is absent from `charts`. When `'rpm'` is present in `charts` (as in `chartOrderOf` and `detailCharts`), `'revenue'` and `'rpm'` keep their existing `chartColumns` entries unchanged.
- **Full surface:** `apps/web/src/numbers-table.ts:77-86` (and add a unit test case in `apps/web/src/numbers-table.test.ts` under the `stillstats#397` describe block). Both production callers (`apps/web/src/ChannelSummaryFigures.tsx:218` and `apps/web/src/VideoDetail.tsx:292`) pass through `MetricCharts.tsx:760` -> `NumbersTable.tsx:93` -> `viewsTableOf` -> `tableColumnOrderOf` and need no change.
- **Must preserve:** All existing behaviour for full `chartOrderOf(cards)` lists, `detailCharts` (`['engagedViews', 'watchTime', 'revenue', 'rpm']`), empty `[]`, duplicate chart entries, and `order: undefined`. Pinned by `apps/web/src/numbers-table.test.ts`, `apps/web/src/chart-toggles.test.ts`, and `apps/web/src/video-chart-toggles.test.ts`.
- **Do not touch:** `apps/web/src/NumbersTable.tsx:135-150` (2D header grid placement held across all layouts), `apps/web/src/ChannelSummaryFigures.tsx:218, 262`, `apps/web/src/VideoDetail.tsx:292`, and `apps/web/src/video-chart-toggles.test.ts:503-517` (all reviewed and held below).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-397/repro/vitest.config.ts --root .` (`docs/reviews/stillstats-397/repro/table-column-order-revenue-without-rpm.test.ts`, fails 2/2 on HEAD; must pass 2/2 after the fix alongside `pnpm exec vitest run apps/web/src/numbers-table.test.ts apps/web/src/chart-toggles.test.ts apps/web/src/video-chart-toggles.test.ts`).

## Reviewed and Dismissed

- held: edge layouts in happy-dom — reordered layout without a `charts` card still ordered columns by cards (`Date, Estimated revenue, RPM, Ads, YouTube Premium, Other sources, Engaged views, Watch hours`); `[revenue, watchTime]` without `engagedViews` (RPM hidden) placed `Revenue sources` right after `Estimated revenue` before `Watch hours`; `[ctr, impressions, views, engagedViews]` under Week grouping placed `HeldDays` (`2 of 7 days`) only on `CTR` and `Impressions`; `Everything` with `revenueSources: true` placed `Revenue sources` in the middle before `Views, Impressions, CTR`; and a layout of only non-table cards (`subscribers`, `subscribersGained`, `averageViewDuration`) rendered no numbers table.
- held: full staging flag matrix (`release_chart_toggles`, `release_summary_rhythm`, `release_chart_grouping`, `release_card_comparison`) in happy-dom — with `everythingReordered`, `"About this revenue"` opened and closed cleanly on the moved `Estimated revenue` heading (col 2), clicking `"Show revenue sources"` inserted `Revenue sources` (`Ads`, `YouTube Premium`, `Other`) right after `RPM` and moved the toggletip to `"About other sources"` on `"Other"`, and sorting by `"Other"` announced `"Other, highest first"`.
- held: edit-mode state transitions in happy-dom — sorting by `Estimated revenue` with `revenueSources: true` and moving `revenue` right (`ArrowRight`) moved `Estimated revenue`, `RPM`, `Revenue sources` (`colSpan=3` at col 4), and its 3 subheadings and body cells together while preserving `aria-sort="descending"`; removing `revenue` reset the sort to `"Date, newest first"`; and adding `Impressions` via `"Add card"` appended `Impressions` at the new card's position.
- held: video detail screen isolation in happy-dom — `videos/video-1` with `everythingReordered` kept its own card order (`Date, Engaged views, Views, Watch hours, Estimated revenue, RPM, Ads, YouTube Premium, Other sources`), with a reordered layout lacking `views` hid `Views` while keeping its own order, and with `revenueOnlySaved` showed `Date, Estimated revenue` plus revenue sources.
- held: `tests-can-go-red` check on `apps/web/src/video-chart-toggles.test.ts:503-517` and the rest of the new tests — a video detail screen's own card order equals `$BASE`'s fixed order (since video days carry no daily impressions/CTR), so matching `$BASE` is inherent to the spec rather than a test flaw, while the test genuinely fails if `tableColumnOrderOf` drops `!viewsCharted` or if `VideoDetail` mistakenly passes `chartOrderOf(layout)` (which moves `Views` after `Other sources` in `Everything`); every channel-summary and `viewsTableOf(..., { order })` test fails against `$BASE`.
- held: differential check of `viewsTableOf` against `$BASE` (`494abd1d`) — 2,640 combinations (6 period sets × 5 metric sets × 2 `sources` × 2 `adsAndPremiumOnly` × 22 sort column/direction pairs) produced byte-identical results with `order: undefined`, and permutations of `order` preserved exact row texts, total texts, and sort order.
- held: direct `MetricCharts` caller contracts and edge inputs — `toggled: false` ignored `chartOrder` and kept fixed order, `toggled: true` with `chartOrder: undefined` fell back cleanly to fixed order, `days: []` rendered nothing without throwing, and `tableColumnOrderOf([])`, duplicate charts, and non-table-only charts returned valid 10-column permutations with no duplicates.
- held: duplicate metric cards and live layout switching in happy-dom — a layout with duplicate `watchTime` and `revenue` cards placed each column at its first card's position with no duplicates, and switching live from `Everything` to `Revenue only` with `revenueSources: true` updated columns cleanly to `Date, Estimated revenue, Ads, YouTube Premium, Other sources`.
- held: 2D HTML table header-grid geometry and CSS rules — a strict `rowSpan`/`colSpan` matrix validator confirmed zero overlaps, zero gaps, and exact 1:1 `thead`/`tbody`/`tfoot` column alignment across 5 layouts (including mid-table `Revenue sources` colgroup), and `apps/web/src/app.css:2772-2891` relies only on `thead tr:first-child > :first-child` (`Date`), so borders and centering remain accurate when `Revenue sources` is not last.
- cleared: `CONTEXT.md:62`, `apps/web/src/ChannelSummaryFigures.tsx:218, 262`, and `apps/web/src/Placeholder.tsx:397-407` — `CONTEXT.md` matches `#397` and the implementation, and `TablePlaceholder` reserves vertical row height (`numbersTableRowsOf`) independently of horizontal column order.
- not run: live Chrome browser walk (`pnpm test:browser`, AC 5) — requires running local servers and headless Chrome; `apps/site/test/screenshot/browser-walk.ts:9423-9488` passed `apps/site/test/tsconfig.json` typecheck and Biome check, and its `nameOf` helper reads `button.sortable-heading` so `release_summary_rhythm`'s sibling toggletip button does not corrupt heading names.

## Verdict

**Ready to merge with one LOW follow-up** (**0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW** — zero merge blockers). Finding 1 (`apps/web/src/numbers-table.ts:77-86`) only triggers when an exported caller passes a partial `ChartCard[]` containing `'revenue'` without `'rpm'`; no current production caller does, so it can be fixed as a quick follow-up or before merge.

## Remediation (2026-12-11)

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (LOW) | deferred, no commit | not run: outside the default remediation scope (CRITICAL, HIGH, MEDIUM) | 0 | deferred: LOW tail, reported to Nick for a decision |

No CRITICAL, HIGH or MEDIUM finding was confirmed, so this round changed no code and ran no verify pass. Finding 1 stays open as a LOW: its brief, proof command and preserved repro under `docs/reviews/stillstats-397/repro/` are unchanged, ready if the LOW tail is opted in.

### Known regressions, deferred

- None. This round made no code change.

### Rework briefs

- None.
