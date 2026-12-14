# Pre-PR review: stillstats#391 Hide "Show numbers as" when no chart changes and draw grouped average view duration (adversarial)

**Branch:** `stillstats-391-modes-and-grouped-avd` vs `origin/main` (merge-base `34697448` Merge pull request #395 from nick-vogel/stillstats-386-history-note-impressions-heading)
**Reviewed at:** HEAD `d791121060caf19733f86ccd44ec55573499cf57` (`Merge remote-tracking branch 'origin/main' into stillstats-391-modes-and-grouped-avd`), clean worktree, 21 files total, +1,180 / −518. Source: `apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/MetricCharts.tsx`, `apps/web/src/Placeholder.tsx`, `apps/web/src/VideoDetail.tsx`, `apps/web/src/app.css`, `apps/web/src/chart-choice.ts`, `apps/web/src/chart-grouping.ts`, `apps/web/src/metric-charts.ts`, `apps/web/src/metric-plot.ts`, `apps/web/src/views-chart.ts`. Docs: `CONTEXT.md`, `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md`. Tests and walk: `apps/web/src/average-view-duration-chart.test.ts`, `apps/web/src/chart-grouping.test.ts`, `apps/web/src/chart-modes-shown.test.ts` (added), `apps/web/src/chart-toggles.test.ts`, `apps/web/src/lazy-charts-grouping.test.ts`, `apps/web/src/metric-charts.test.ts`, `apps/web/src/placeholder.test.ts`, `apps/web/src/running-total-rates.test.ts`, `apps/site/test/screenshot/browser-walk.ts`.
**Reviewed against:** `stillstats#391` and its six acceptance criteria; `AGENTS.md`; `.claude/rules/public-repository.md`. No prior review doc was read.
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `d7911210` on Node 26.3.0, Vitest 5.1.2, and headless Chrome against the built web app (`apps/web/dist`) and stub API (`apps/site/test/screenshot/stub-api.ts`). Scratch Vitest, Node differential, and headless Chrome harnesses for attacks that held were deleted; both confirmed breaks reproduce directly against the repository's own `apps/web/src/chart-modes-shown.test.ts` and `apps/web/src/chart-toggles.test.ts`.

| Check                                                                                                             | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Result                                                   |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Setup: the branch's 8 modified/added web suites on HEAD                                                           | `pnpm exec vitest run apps/web/src/average-view-duration-chart.test.ts apps/web/src/chart-grouping.test.ts apps/web/src/chart-modes-shown.test.ts apps/web/src/chart-toggles.test.ts apps/web/src/lazy-charts-grouping.test.ts apps/web/src/metric-charts.test.ts apps/web/src/placeholder.test.ts apps/web/src/running-total-rates.test.ts`                                                                                                                                                                                                                                                                                                    | 8 files, 328 tests passed                                |
| Setup: types, lint, private terms                                                                                 | `pnpm --filter @creator-analytics/web typecheck`, `pnpm --filter @creator-analytics/site typecheck`, `pnpm exec biome check` on all 19 code/CSS/test files, `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                                                                                                                                                                      | typecheck passed; biome 0 errors; `check:private` passed |
| Setup: API database suites                                                                                        | not run: branch changes no file under `apps/api/` or `packages/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | not run                                                  |
| Setup: full `pnpm test:browser` walk                                                                              | not run: targeted headless Chrome probes ran directly against `stub-api.ts` and built `apps/web/dist`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | not run                                                  |
| 1. Flag-flip on this branch's new test file `apps/web/src/chart-modes-shown.test.ts`                              | `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}' pnpm exec vitest run apps/web/src/chart-modes-shown.test.ts` (and again with `release_chart_toggles: true` beside it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | broke: finding 1                                         |
| 2. Flag-flip across all other 93 web suites under `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}'`      | `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}' pnpm exec vitest run apps/web/src/` (and targeted checks with `release_chart_toggles: true`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | broke: finding 2                                         |
| 3. Real Chrome placeholder vs landed layout shift, visibility, and heading fit at 1440×900, 375×812, and 1440×600 | Executed in headless Chrome against `stub-api.ts` and built `apps/web/dist` holding `/api/channels/*/summary*` and `/api/channels/*/videos/*` via CDP `Fetch`: channel summary empty state (`last365`, `last7`), grouped AVD alone and beside `watchTime` + `ctr` under `Quarter` (including 1-line heading fit and no clipping at 375px), grouped AVD earlier line and dashed partial strokes under `Week`, custom rate-only layout (`averageViewDuration` + `ctr`), toggles-off `rpm` at 1440×600, flag-off `rpm`, and video detail `rpm` / `revenue,rpm` / empty / fallback (`averageViewDuration` → `engagedViews`) with toggles on and off | held                                                     |
| 4. Grouped `averageViewDuration` math, edge inputs, partial periods, earlier line, and running total              | Executed in Vitest (`periodsOf`, `earlierPointsOf`, `metricChartsOf`, `withEarlierScalesOf`, `scaleLabelsOf`, `averageViewDurationHoverOf`, rendered `App`): zero views with 0 and non-zero minutes (`0:00`, finite), fractional second rollovers (`1:00`, `1:00:00`), single-day leap-day/month/quarter partials (`1 of 29 days`, `1 of 31 days`, `2 of 91 days`), mixed missing `averageViewDuration` stripping stale `days[0]`, `VideoDay` without `averageViewDuration`, earlier line scale widening and Running total invariance, huge counts (`1e9`/`1e10`), and earlier range missing `averageViewDuration`                              | held                                                     |
| 5. Interactive transitions, concurrency, and failure paths in happy-dom                                           | Executed in Vitest/happy-dom on rendered `App`: rapid toggling between rate-only (`rpm,averageViewDuration,ctr`) and sum+rate in Running total across `Quarter` and `Month` (preserving saved `chartMode: 'aggregate'`, updating headings and running total note), refused revenue read on revenue-consented channel with `card=rpm` falling back to `engagedViews` and showing modes, and custom rate-only layout (`averageViewDuration` + `ctr`) across groupings                                                                                                                                                                             | held                                                     |
| 6. `stackModesHeldOf` and `MetricChartsPlaceholder` edge matrix                                                   | Executed in Vitest/SSR across built-in (`everything`, `revenue_only`, with/without revenue consent) and custom layouts (`ctr` only, `averageViewDuration` only, `impressions` + `ctr`) plus `VideoDetailPlaceholder` with toggles on/off, empty choice, fallback choice, and `card=rpm`/`revenue`                                                                                                                                                                                                                                                                                                                                               | held                                                     |
| 7. Differential flag-off (`release_chart_grouping: false`) identity against `$BASE`                               | Executed in Node directly importing `$BASE` (`git show 34697448:...`) and `HEAD` versions of `views-chart.ts`, `chart-grouping.ts`, and `metric-charts.ts` over 28-day and no-AVD fixtures across `daily`/`aggregate`, `adsAndPremiumOnly`, `summaryCharts`, `subscribersCard`, `revenueConsented`, and `choice` matrices, plus happy-dom `App` check of flag-off empty state and RPM-to-date                                                                                                                                                                                                                                                   | held                                                     |
| 8. Caller contracts and removed exports across the repo                                                           | `git grep` across `apps/` and `packages/` for `chartGroupingsOfferedOf`, `chartGroupingsExpectedOf`, `dayOnlyCharts`, `runningTotalHeadings`, `<MetricCharts`, `<MetricChartsPlaceholder`, `<VideoDetail`, `<VideoDetailScreen`, `<ChannelSummaryFigures`, `ownRates`, `useChartToggles`, `chartsDrawnOf`, `chartsExpectedOf`, `chartsHeldOf`, `chartHeadingOf`                                                                                                                                                                                                                                                                                 | cleared                                                  |
| 9. Promise check on ADR 0013 and `CONTEXT.md`                                                                     | Read `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:3,5,22` and `CONTEXT.md:62,207-212` against AC 6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | cleared                                                  |

**Overall:** All production behaviour promised by `stillstats#391` holds across unit, happy-dom, differential `$BASE`, and headless Chrome checks: with `release_chart_grouping` on, `"Show numbers as"` hides whenever every chart shown keeps its own line (or none shows) on both the channel summary and a video's detail screen at 1440px, 375px, and 1440×600 (toggles on and off), placeholders hold the exact toolbar and running total note geometry with zero layout shift, the average view duration chart draws under Day, Week, Month, and Quarter as period minutes watched over views with partial-period labels, earlier line, and grouped Running total headings, and flag-off behaviour is byte-identical to `$BASE`. Two **LOW** test-suite breaks were proved by execution when `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}'` runs (as CI's `flag-values` job will once `#283` flips the flag in `production.json`): four flag-off assertions in this branch's new `apps/web/src/chart-modes-shown.test.ts` fail because they omit `release_chart_grouping: false`, and one existing empty-state test in `apps/web/src/chart-toggles.test.ts:729-765` now fails because it asserts `modes: 1` without pinning `release_chart_grouping: false`. Neither affects production users; both are quick pre-merge fixes or LOW follow-ups.

## Confirmed Issues

### 1. Four flag-off tests in the new `apps/web/src/chart-modes-shown.test.ts` fail when `STILLSTATS_SUITE_FLAGS` turns `release_chart_grouping` on — LOW

- **Location:** `apps/web/src/chart-modes-shown.test.ts:121-125` and `apps/web/src/chart-modes-shown.test.ts:243-247`
- **Attribution:** introduced by this branch. `git log --oneline --reverse 34697448ece1bdc41c16c3ca028799a218a08e90..HEAD -- apps/web/src/chart-modes-shown.test.ts` shows this file was created in commit `dfb58013` (`stillstats#391 Draw average view duration under every grouping and hide "Show numbers as" where it changes nothing`) and updated in `93786be0` (`stillstats#391 review pass 1: hold "Group by" with the toggles off, red-provable flag tests, one average view duration reader`). Both `paidApi({ release_chart_toggles: true })` (`:121`) and `videoApi({ release_chart_toggles: true })` (`:243`) spread `...api.clientSettings.flags` (which reads `STILLSTATS_SUITE_FLAGS`) without explicitly setting `release_chart_grouping: false`.
- **Real-world trigger:** test-suite only; no production user path is affected. CI's `flag-values` job (`.github/workflows/ci.yml:125-138`) runs `pnpm test` with `STILLSTATS_SUITE_FLAGS=$(jq -c . apps/api/flags/production.json)` as soon as any flag in `production.json` is `true`, and local staging flag-flip runs use `release_chart_grouping: true`; these four tests fail there and will block flipping `release_chart_grouping` on in `#283`. Capped at LOW because there is no production user path.

**Evidence**

```ts
// apps/web/src/chart-modes-shown.test.ts:121-125
      paidApi({ release_chart_toggles: true })
      const flagOff = await render(`?window=lifetime&card=${cards}`)

      expect(modesShownIn(flagOff)).toBe(true)

// apps/web/src/chart-modes-shown.test.ts:243-247
    videoApi({ release_chart_toggles: true })
    const flagOff = await render('videos/video-1?card=rpm')

    expect(modesShownIn(flagOff)).toBe(true)
```

**Failure mode**

Running `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}' pnpm exec vitest run apps/web/src/chart-modes-shown.test.ts` fails 4 of 10 tests with `AssertionError: expected false to be true` at `apps/web/src/chart-modes-shown.test.ts:124:37` (all three `test.each` rows: `'rpm,ctr'`, `'averageViewDuration'`, `'rpm,averageViewDuration,ctr'`) and at `apps/web/src/chart-modes-shown.test.ts:246:35` (video detail `card=rpm`), because `release_chart_grouping` remains `true` from `STILLSTATS_SUITE_FLAGS`.

**Recommended fix**

```diff
--- a/apps/web/src/chart-modes-shown.test.ts
+++ b/apps/web/src/chart-modes-shown.test.ts
@@ -118,7 +118,7 @@ describe('"Show numbers as" on the channel summary with release_chart_grouping o
       expect(groupingShownIn(container)).toBe(true)
       rendered?.unmount()
 
-      paidApi({ release_chart_toggles: true })
+      paidApi({ release_chart_toggles: true, release_chart_grouping: false })
       const flagOff = await render(`?window=lifetime&card=${cards}`)
 
       expect(modesShownIn(flagOff)).toBe(true)
@@ -240,7 +240,7 @@ describe('"Show numbers as" on a video\'s detail screen with release_chart_group
     expect(modesShownIn(sum)).toBe(true)
     rendered?.unmount()
 
-    videoApi({ release_chart_toggles: true })
+    videoApi({ release_chart_toggles: true, release_chart_grouping: false })
     const flagOff = await render('videos/video-1?card=rpm')
 
     expect(modesShownIn(flagOff)).toBe(true)
```

**Remediation brief**

- **Design intent:** `paidApi` and `videoApi` inherit `STILLSTATS_SUITE_FLAGS` through `installFakeApi`, so any sub-assertion testing the flag-off path of `release_chart_grouping` must pass `release_chart_grouping: false` explicitly. That keeps the flag-off assertions red-provable and green under CI's `flag-values` run, and ensures TypeScript surfaces them when `release_chart_grouping` is removed in `stillstats#285`.
- **Full surface:** `apps/web/src/chart-modes-shown.test.ts:121` and `apps/web/src/chart-modes-shown.test.ts:243`.
- **Must preserve:** All 10 tests in `apps/web/src/chart-modes-shown.test.ts`, including both the flag-on assertions (`:114-119`, `:230-241`) and the flag-off assertions (`:121-125`, `:243-247`), under default flags and under `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}'` and `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true,"release_chart_toggles":true}'`.
- **Do not touch:** Production code in `apps/web/src/MetricCharts.tsx` and `apps/web/src/metric-charts.ts` (behaviour held in all unit, differential, and Chrome checks).
- **Proof:** `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}' pnpm exec vitest run apps/web/src/chart-modes-shown.test.ts` (fails 4/10 on HEAD; must pass 10/10 after the fix alongside `pnpm exec vitest run apps/web/src/chart-modes-shown.test.ts` with default flags).

### 2. Existing empty-state test in `apps/web/src/chart-toggles.test.ts` fails when `STILLSTATS_SUITE_FLAGS` turns `release_chart_grouping` on — LOW

- **Location:** `apps/web/src/chart-toggles.test.ts:729-765`
- **Attribution:** introduced by this branch. `git show 34697448ece1bdc41c16c3ca028799a218a08e90:apps/web/src/MetricCharts.tsx | grep -n -C 3 'const modes ='` shows `const modes = <ChartModes mode={mode} onChange={changeMode} />` rendered unconditionally on `$BASE`, so `apps/web/src/chart-toggles.test.ts:729-765` (`modes: 1`) passed under `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}'` on `$BASE`. Commit `dfb58013` (`stillstats#391 Draw average view duration under every grouping and hide "Show numbers as" where it changes nothing`) gated `modes` behind `chartModesShownOf(drawnAndShown, ownRates)`, which returns `false` for the empty set `[]` when `release_chart_grouping` is on, without pinning `release_chart_grouping: false` on this `#291` flag-off assertion (as `stillstats#383` and `stillstats#386` did for flag-off tests in `apps/web/src/app.test.ts`).
- **Real-world trigger:** test-suite only; no production user path is affected. CI's `flag-values` job (`.github/workflows/ci.yml:125-138`) runs `pnpm test` with `STILLSTATS_SUITE_FLAGS` whenever `production.json` turns a flag on; this test fails there and will block flipping `release_chart_grouping` on in `#283`. Capped at LOW because there is no production user path.

**Evidence**

```ts
// apps/web/src/chart-toggles.test.ts:729-754
  test('a press on the only chart shown saves the empty set and shows the toggles, the modes and the line, with no plot, axis or upload markers', async () => {
    const api = withUpload(paidApi())
    ...
    expect(chartsPartsIn(container)).toEqual({
      charts: 0,
      axis: 0,
      markerRows: 0,
      modes: 1,
      line: 'Choose a card to show its chart',
    })
```

**Failure mode**

Running `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}' pnpm exec vitest run apps/web/src/chart-toggles.test.ts -t "a press on the only chart shown saves the empty set"` fails 1/1 at `apps/web/src/chart-toggles.test.ts:748:38` with `modes: expected 1, received 0`. Every other test in `apps/web/src/chart-toggles.test.ts` (40/41) passes under the same flag, and the remaining three failures across the 94-file web suite (`apps/web/src/chart-grouping.test.ts:187` and `apps/web/src/app.test.ts:3434,13744`) are pre-existing `#249`/`#382` assertions unchanged by this branch.

**Recommended fix**

```diff
--- a/apps/web/src/chart-toggles.test.ts
+++ b/apps/web/src/chart-toggles.test.ts
@@ -728,6 +728,10 @@ describe("the charts card's empty state with release_chart_toggles on (stillstat
 
   test('a press on the only chart shown saves the empty set and shows the toggles, the modes and the line, with no plot, axis or upload markers', async () => {
     const api = withUpload(paidApi())
+    api.clientSettings = {
+      ...api.clientSettings,
+      flags: { ...api.clientSettings.flags, release_chart_grouping: false },
+    }
     const container = await render()
     expect(chartsPartsIn(container)).toEqual({
       charts: 1,
```

**Remediation brief**

- **Design intent:** Tests asserting flag-off behaviour moved by a release flag explicitly pin that flag to `false` on `api.clientSettings.flags` (matching the in-repo precedent in `apps/web/src/app.test.ts` from `stillstats#383` and `stillstats#386`), while `apps/web/src/chart-modes-shown.test.ts:143-149` already tests the flag-on empty state (`modes` hidden). Scoping the override to this single test (rather than `paidApi()` or `togglesApi()`) keeps the other 40 tests in `chart-toggles.test.ts` exercising the live suite flags. When `release_chart_grouping` is removed in `stillstats#285`, TypeScript will surface this override so the test's `modes: 1` expectation is updated to `modes: 0` cleanly.
- **Full surface:** `apps/web/src/chart-toggles.test.ts:729-765`. No other pre-existing test in the 94-file web suite fails due to `stillstats#391` under `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}'`.
- **Must preserve:** All assertions inside `apps/web/src/chart-toggles.test.ts:729-765` (`chartsPartsIn`, `lastSaveOf`, `track`, `headingTogglesIn`, `pressedIn`), the remaining 40 tests in `apps/web/src/chart-toggles.test.ts`, and `apps/web/src/chart-modes-shown.test.ts` (which covers the flag-on empty state).
- **Do not touch:** The three pre-existing `release_chart_grouping` failures in `apps/web/src/chart-grouping.test.ts:187` and `apps/web/src/app.test.ts:3434,13744` (belonging to `#249` and `#382`), and production code in `apps/web/src/MetricCharts.tsx`.
- **Proof:** `STILLSTATS_SUITE_FLAGS='{"release_chart_grouping":true}' pnpm exec vitest run apps/web/src/chart-toggles.test.ts -t "a press on the only chart shown saves the empty set"` (fails 1/1 on HEAD; must pass 1/1 after the fix alongside `pnpm exec vitest run apps/web/src/chart-toggles.test.ts` with default flags).

## Reviewed and Dismissed

- held: real Chrome placeholder vs landed layout shift, visibility, and heading fit at 1440×900, 375×812, and 1440×600 — all 12 channel summary checks (`empty` on `last365`/`last7`, `averageViewDuration` alone and `watchTime,averageViewDuration,ctr` under `Quarter`, custom rate-only layout `averageViewDuration`+`ctr`, and flag-off `rpm`) matched placeholder vs landed `top`, `height`, `toolbarHeight`, `firstOffset`, `tableTop`, `modesVisible`, and `noteVisible` within `≤0.5px` with zero heading wrapping or clipping at 375px; grouped AVD under `Week` with `release_card_comparison: true` painted earlier paths (`3`), dashed partial segments (`4`), and `"Average view duration by week"`; at 1440×600 (short desktop below the 45rem stack breakpoint) with toggles off and `card=rpm`, `modesVisible`, `noteVisible`, `toolbarHeight`, and `firstOffset` all matched placeholder vs landed (`false`/`false`, `≤0.5px`, with only the pre-existing 36px toggles-off upload-marker height difference); on video detail (`rpm`, `revenue,rpm`, empty, fallback `averageViewDuration` → `engagedViews`, and toggles-off `rpm`) at 1440×900, 375×812, and 1440×600, `modesVisible`, `noteVisible`, `toolbarHeight`, `firstOffset`, and `headings` all held.
- held: grouped `averageViewDuration` math, edge inputs, partial periods, earlier line, and running total — zero views (with 0 and 5 minutes watched) returned `0` (`0:00`, finite); fractional seconds (`59.6s`, `3599.6s`) rounded to `1:00` and `1:00:00` in hover and scale labels; leap-day/month/quarter single-day partials computed `(minutes * 60) / views` and marked `1 of 29 days`, `1 of 31 days`, `2 of 91 days`; mixed missing `averageViewDuration` stripped `days[0].averageViewDuration` and prevented drawing; `VideoDay` gained no `averageViewDuration` key; `earlierPointsOf` computed earlier period ratios, widened the combined scale, and kept each period's own value in Running total; huge counts (`1e9`/`1e10`) stayed finite (`10:00`); and an earlier range missing `averageViewDuration` rendered the current grouped AVD line cleanly with no earlier figure.
- held: interactive transitions, concurrency, and failure paths in happy-dom — rapid toggling between rate-only (`rpm,averageViewDuration,ctr`) and sum+rate in Running total across `Quarter` and `Month` preserved saved `chartMode: 'aggregate'` across hide/show cycles and updated headings and running total note accurately; a refused revenue read on a revenue-consented channel with `card=rpm` fell back to `engagedViews` and showed modes and the running total note; and a custom rate-only layout (`averageViewDuration` + `ctr`) hid modes across groupings while keeping `"Group by"`.
- held: `stackModesHeldOf` and `MetricChartsPlaceholder` edge matrix — `stackModesHeldOf` matched `chartModesShownOf` across `everything`, `revenue_only`, revenue-consented/unconsented, custom layouts (`ctr` only, `averageViewDuration` only, `impressions` + `ctr`), and `detailCharts`; `VideoDetailPlaceholder` with toggles off and `ownRates: true` marked `.placeholder-toolbar` and `.placeholder-total-note` `placeholder-stacked-only` for `card=rpm` and kept them visible for `card=revenue`, and with toggles on hid both for empty choice `[]` and showed both for fallback choice `['averageViewDuration']`.
- held: differential flag-off (`release_chart_grouping: false`) identity against `$BASE` — direct Node execution comparing `$BASE` (`34697448`) and `HEAD` versions of `views-chart.ts`, `chart-grouping.ts`, and `metric-charts.ts` proved byte-identical results across `periodsOf(..., 'day')`, `runningTotalOf`, `metricChartsOf`, `scaleLabelsOf`, `chartHeadingOf`, `chartsDrawnOf`, `chartsExpectedOf`, and `chartsHeldOf`, and happy-dom `App` confirmed flag-off empty state still shows modes and RPM still draws rate-to-date (`$300.00`).
- cleared: `apps/web/src/App.tsx:1659-1668,1735-1752`, `apps/web/src/ChannelSummaryFigures.tsx:240-270,389-412`, `apps/web/src/VideoDetail.tsx:280-290,428-438,541-549,828-841` — `git grep` across `apps/` and `packages/` found zero remaining references to removed exports (`chartGroupingsOfferedOf`, `chartGroupingsExpectedOf`, `dayOnlyCharts`, `runningTotalHeadings`), and every production call site of `MetricCharts`, `MetricChartsPlaceholder`, `VideoDetail`, and `VideoDetailScreen` passes `ownRates` consistently with `release_chart_grouping`.
- cleared: `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:3,5,22` and `CONTEXT.md:62,207-212` — ADR 0013 records a period's average view duration as its minutes watched over its views in seconds beside grouped RPM and CTR and in the Running total paragraph, and `CONTEXT.md` updates the **Grouping**, **Running total**, and **Card** entries to match `stillstats#391` AC 6.

## Verdict

Ready to open PR with two **LOW** test-suite fixes (or follow-ups): **0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW** — no merge blockers. Both findings (`apps/web/src/chart-modes-shown.test.ts:121,243` and `apps/web/src/chart-toggles.test.ts:729-765` failing when `STILLSTATS_SUITE_FLAGS` enables `release_chart_grouping`) are test-only breaks with no production user path; fixing them before merge keeps CI's `flag-values` job clean when `release_chart_grouping` flips in `stillstats#283`.
