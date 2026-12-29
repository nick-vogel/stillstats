# stillstats#285 pre-PR review 1 (Gemini)

Review of `stillstats-285-remove-chart-grouping-flag` at d0f1eaea against origin/main. Reviewer: Gemini 4 Neon (high).

## Standards

Reviewed `git diff origin/main...HEAD` (36 files; commits `5f12f469` and merge `d0f1eaea`, verified with `git show --remerge-diff d0f1eaea`) against the global rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`), repo rules (`.claude/rules/`), and the Fowler smell baseline.

### Findings

1. **HIGH — Hard violation (`whole-surface-of-a-change.md`, `comments-must-be-load-bearing.md`, `tests-state-a-rule.md`)**: Dead CTR-to-date calculation, stale ADR 0013 comment, and flag-off test left in `runningTotalOf`
   - Evidence: `apps/web/src/views-chart.ts:112-128` and `apps/web/src/views-chart.test.ts:37-59`
   - Quoted hunk (`views-chart.ts:112-128`):

     ```ts
      * A day the stored history holds carries the impressions of every held day up to it, and their
      * channel CTR (ADR 0013), never a sum of daily CTRs; a day it does not hold carries neither.
      */
     export function runningTotalOf<Day extends ChartDay>(days: Day[]): Day[] {
       ...
       const reach = { impressions: 0, clicks: 0 }
       return days.map((day) => {
         ...
         reach.impressions += impressions
         reach.clicks += impressions * (dayCtrOf(day) ?? 0)
         const ctr = reach.impressions === 0 ? null : reach.clicks / reach.impressions
         return { ...day, ...sums, impressions: reach.impressions, ctr }
       })
     }
     ```
   - Quoted hunk (`views-chart.test.ts:37-58`):

     ```ts
     test('sums impressions over the days the history holds, gives each the channel CTR of every held day to it, and leaves a day before the history without either', () => {
       ...
       // (100 x 0.1 + 300 x 0.02) / 400, never 0.1 + 0.02.
       expect(running.map(({ impressions, ctr }) => ({ impressions, ctr }))).toEqual([
         { impressions: undefined, ctr: undefined },
         { impressions: 100, ctr: 0.1 },
         { impressions: 100, ctr: 0.1 },
         { impressions: 400, ctr: 0.04 },
       ])
     })
     ```
   - Why: `metricChartsOf` and `MetricCharts` now always draw the CTR chart from `ratePoints` (each point's own CTR), so nothing in production reads `ctr` from `runningTotalOf`. Leaving `reach.clicks` and `ctr` to date violates `whole-surface-of-a-change.md` (the other half of removing RPM/CTR to date), `comments-must-be-load-bearing.md` (the comment cites ADR 0013 for CTR to date, which ADR 0013 now rejects), and `tests-state-a-rule.md` (`views-chart.test.ts:37-59` asserts the removed CTR-to-date rule, though the impressions running-total assertion in that test stays).

2. **MEDIUM — Hard violation (`comments-must-be-load-bearing.md`)**: `MetricChartsPlaceholder` JSDoc contradicts the code beside it
   - Evidence: `apps/web/src/Placeholder.tsx:161-162` and `apps/web/src/Placeholder.tsx:175-176`
   - Quoted hunks:

     ```ts
      * charts card's heading toggles, one per expected chart (stillstats#291); for the saved empty set,
      * the toggles', the toolbar's and the empty state's line's alone.
     ```

     ```ts
      * in place of the mode buttons'. Without `grouped`, as on the video detail, it holds Day's places
      * and the mode buttons' place.
     ```
   - Why: With `ownRates` removed, `modesHeld = chartModesShownOf(held)` (`Placeholder.tsx:238`). For the saved empty set (`held = []`), `modesHeld` is `false`, so no mode-buttons toolbar is held (and on Day-only windows or without `grouped`, no toolbar place is held at all, per `placeholder.test.ts:212`). Likewise, without `grouped` on the video detail, it does not unconditionally hold the mode buttons' place (e.g., RPM alone holds no toolbar place, per `placeholder.test.ts:792` and lines 177-180 immediately below).

3. **LOW — Hard violation (`tests-state-a-rule.md`, `leave-the-code-better.md`)**: Duplicate test in `client-settings.test.ts`
   - Evidence: `apps/web/src/client-settings.test.ts:74-93`
   - Quoted hunk:

     ```ts
       test('reads a flag the registry holds by its name alone', async () => {
         const api = installFakeApi()
         api.clientSettings = { ...api.clientSettings, flags: { release_date_range_picker: true } }
         const settings = await readClientSettings()

         expect(flagOf(settings, 'release_date_range_picker')).toBe(true)
       })

       test.for(['release_date_range_picker'] as const)(
         'reads %s by its name alone, as the fake API carries it',
         async (name) => {
           const api = installFakeApi()
           expect(typeof api.clientSettings.flags[name]).toBe('boolean')

           api.clientSettings = { ...api.clientSettings, flags: { [name]: true } }
           const settings = await readClientSettings()

           expect(flagOf(settings, name)).toBe(true)
         },
       )
     ```
   - Why: Replacing `release_chart_grouping` with `release_date_range_picker` in lines 74-80 made that test a strict subset of lines 82-93 right below it (`One rule, one test`).

4. **LOW — Hard violation (`comments-must-be-load-bearing.md`, `leave-the-code-better.md`)**: Stale flag-era comments left in touched files
   - Evidence:
     - `apps/web/src/running-total-rates.test.ts:8-9`: `Nick checks the look at /app with the flag on in staging.`
     - `apps/web/src/running-total-rates.test.ts:40`: `* and the earlier range's earlierDays, with every chart flag on.` (no flags remain in this file)
     - `packages/api-types/src/channel-summary.ts:266-267`: `With the charts' earlier line on (stillstats#281), its every day too.` and `packages/api-types/src/channel-summary.ts:280`: `/** Why daily is missing when the charts asked for it and a read of the earlier days refused. */` (the earlier days are no longer gated separately from the earlier range)
     - `apps/web/src/earlier-line.test.ts:10`: `Nick checks the look at /app with the flags on in staging.` (plural `the flags` refers to the removed chart flags; the `#281` earlier line needs no flag and only the `#534` calendar-matching block uses `release_date_range_picker`).

### Checks Verified Clean (Standards)

- **Public repository check (`public-repository.md`)**: `pnpm check:private --range origin/main..HEAD` exited `0` with no private terms, home paths, non-RFC-5737 IPs, or non-noreply authors.
- **Red check (`tests-can-go-red.md`)**: Ran `~/.claude/bin/red-check origin/main`, which flagged 15 of 48 renamed tests as green on `origin/main`. Hand-checked all 15 — none is a violation because none is a newly added test for new behaviour:
  - 11 tests (`average-view-duration-chart.test.ts` ×1, `earlier-line.test.ts` ×6, `running-total-rates.test.ts` ×4) passed on `origin/main` solely because `red-check` reverts `apps/web/src/summary-charts-fixture.ts` (not matched by `testSide`) to `origin/main`'s copy, where `earlierApi` defaulted to `chartFlags = { release_chart_grouping: true }`.
  - 1 test (`apps/api/src/channel-summary.test.ts`, `too_new` `the day after` row) returned `too_new` with `0` queries regardless of the flag; its companion `the day` row went red on `origin/main`.
  - 2 tests (`apps/web/src/placeholder.test.ts`, `without the grouping` toolbar and table-rows tests) were renamed from `with the grouping off` and exercise `grouped = false`, which already existed for video detail.
  - 1 test (`apps/web/src/chart-toggles.test.ts:928`, `#280` upload marker rows under saved Week grouping) was renamed to drop `with release_chart_grouping on`; its `held === landed` (`markerRows: 2`) assertion already passed under Day on `origin/main`.
- **Smell baseline**: No actionable baseline smells in the diff (`withFlags({}, ...)` in `browser-walk.ts:8248` mirrors 13+ existing steps using `withFlags` for its `finally` cleanup).

---

## Spec

Reviewed against [nick-vogel/stillstats#285](https://github.com/nick-vogel/stillstats/issues/285) (including Nick's `#410` comment) and parent epic [nick-vogel/stillstats#245](https://github.com/nick-vogel/stillstats/issues/245)'s Release Strategy.

### Findings

1. **HIGH — Requirement partial / flag-off path left (`#285` AC 3: "No flag-off path is left" and "The tests that hold the flag-off charts go with it")**
   - Evidence: `apps/web/src/views-chart.ts:119-128` and `apps/web/src/views-chart.test.ts:37-59`
   - Why: `runningTotalOf` still computes the removed CTR-to-date (`reach.clicks += impressions * (dayCtrOf(day) ?? 0)`, `ctr = reach.impressions === 0 ? null : reach.clicks / reach.impressions`) and `views-chart.test.ts:37-59` still asserts that CTR-to-date output (`{ impressions: 400, ctr: 0.04 }`), even though CTR to date was part of the `release_chart_grouping`-off path and is no longer drawn anywhere.

2. **MEDIUM — Implementation wrong in ADR 0013 edit (`#285` "No flag-off path is left" / ADR 0013 accuracy)**
   - Evidence: `docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:3`
   - Quoted line:
     > `...RPM per 1,000 engaged views, the running estimated revenue over the running engaged views, times 1,000, on the channel's or the video's own numbers (#356), RPM without other sources...`
   - Why: Removing `the RPM to date on the RPM chart's running total while release_chart_grouping is off (stillstats#382),` left behind its appositive defining RPM to date (`, the running estimated revenue over the running engaged views, times 1,000, on the channel's or the video's own numbers (#356)`). As edited, paragraph 1 still lists RPM to date as an active dashboard use, directly contradicting paragraph 2 (`docs/adr/0013-simple-arithmetic-is-not-a-derived-metric.md:5`: `so the charts draw neither the RPM to date nor the CTR to date (stillstats#285)`).

### Checks Verified Clean (Spec)

- **AC 1 (repository search)**: `git grep -n release_chart_grouping -- . ':!docs/reviews' ':!evals/tasks'` exits `1` (zero matches); the same search for `release_chart_toggles` and `release_card_comparison` also exits `1`. Matches remain only in `docs/reviews` and `evals/tasks` per the `#259` precedent.
- **Registry and values files**: Only `release_date_range_picker` remains in `packages/api-types/src/flags.ts:30-34`, `apps/api/flags/production.json`, `apps/api/flags/staging.json`, and `packages/api-types/test/suite-flags.test.ts:21-25`. `pnpm flags check` passed.
- **Flag checks (d) & (e)**: No new flags added; this is `#245`'s removal ticket (`#285`), deleting `release_chart_grouping` and keeping the flag-on path.
- **Earlier totals & days without a flag, zero extra read when switch is off or on lifetime**: Verified in `apps/api/src/routes/channel-summary.ts:70-82`, `apps/api/src/channel-summary.ts:198-206`, `apps/api/src/channel-summary.ts:364-374`, `apps/api/src/channel-summary.ts:435-496`, and `apps/site/test/screenshot/stub-api.ts:477-481` / `apps/site/test/screenshot/stub-api.ts:1367-1373`. When `compareToEarlierRange === false` or `window === 'lifetime'` (or `tooNew`), `earlierRequest` is `null` so `earlierBatch` does not run (0 extra queries) and `stub-api.ts` skips `earlierOf`.
- **`grouped` prop semantics**: Correctly distinguishes the channel summary (`apps/web/src/ChannelSummaryFigures.tsx:234`) from a video's detail screen (`apps/web/src/VideoDetail.tsx:266`, where `grouped` defaults to `false`, keeping daily points).
- **`#410` note on `#285`**: Both tests in `apps/web/src/app.test.ts:3309-3360` and `apps/web/src/app.test.ts:13667-13684` dropped the flag pin and moved to `'RPM by day'` and `'Impressions click-through rate by day'` / `'CTR 2.0%'` rather than being deleted.
- **Deleted tests & merge resolutions (`d0f1eaea`)**: Every deleted test in the diff and merge report held only a removed flag's off path or became an exact duplicate once both chart flags were removed:
  - `#297`'s restored grouping-off placeholder case (`63cc5979`, in `apps/web/src/placeholder.test.ts:690-701`) passed `grouped=false, ownRates=false` specifically to assert the flag-off rule that RPM/CTR in Running total drew a rate to date and therefore held the toolbar and running total note; with `ownRates` removed, that rule is gone, while the video-detail `grouped=false` tests (`without the grouping` toolbar and table-rows tests) are properly kept.
  - The new recovery step in `apps/web/src/card-change.test.ts:1495-1501` is sound and necessary: now that the `switch saved off` race runs also exercise `checkEarlierLine` and the end-of-run `[true, true]` recovery check, `switch, save lands, read fails` legitimately ends with figures kept, switch checked, and `linesOnView().engagedViews == null` (per the failed-refresh rule tested at line 1078 and asserted at line 1445), so switching windows in recovery reaches the change-on + earlier-line-on state without dropping any invariant.
  - All other deleted tests (`channel-summary.test.ts` flag-off rows and pinned-off cold-read test covered by line 2510; `channel-history.test.ts` flag-off row; `chart-grouping.test.ts` flag-off test; `chart-modes-shown.test.ts` flag-off assertions and `#558`'s 375px toggles-off tests; `chart-toggles.test.ts` two `#394` grouping-on duplicates of base tests; `earlier-line.test.ts` flag-off test; `metric-charts.test.ts` 5 RPM-to-date tests and flag-off rows; `card-change.test.ts` duplicate `chartFlags` saved-on run; `browser-walk.ts` `#394` grouping-off/on loop collapsed to one run and `#558`'s toggles-off walk step dropped) held no surviving rule.

---

**Summary (executed inline):** Standards: 4 findings (worst: HIGH — dead CTR-to-date path, stale ADR 0013 comment, and obsolete test in `apps/web/src/views-chart.ts:112-128` / `views-chart.test.ts:37-59`); Spec: 2 findings (worst: HIGH — flag-off CTR-to-date calculation and test left in `apps/web/src/views-chart.ts:119-128` / `views-chart.test.ts:37-59`).
