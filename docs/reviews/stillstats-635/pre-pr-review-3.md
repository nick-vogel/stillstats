# Pre-PR review: stillstats#635 Chart Average viewed by day, week, month and quarter (adversarial)

**Branch:** `stillstats-635-average-viewed-chart` vs `origin/main` (merge-base `8b449e071713f5ef10648944030bbda59fca24b1`, Merge pull request #640 from nick-vogel/stillstats-634-average-viewed-card)
**Reviewed at:** HEAD `9506004f16c49fe0e9f30bdfb9d333684e280095` (stillstats#635 pre-PR review 2), 0 uncommitted files, 0 untracked files at the start. 22 files, +789 / -48, two of them the earlier review docs.
**Reviewed against:** nick-vogel/stillstats#635 (its acceptance criteria), `AGENTS.md`, `.claude/rules/`, ADR 0013 as the branch changes it, and `CONTEXT.md` (Grouping, Running total, Change). Prior review docs skipped, per the adversarial pass.
**Date:** 2026-12-22
**Reviewer:** Claude Opus 5.5 (high), adversarial pass

## What was verified and how

| Check                                                                                              | Method                                                                                                                                                                                                                                                                                      | Result                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Suites on HEAD                                                                                     | `pnpm exec vitest run apps/web/src/chart-grouping.test.ts apps/web/src/metric-charts.test.ts apps/web/src/metric-plot.test.ts apps/web/src/phone-chart-options.test.ts apps/web/src/components.test.ts`                                                                                     | 5 files, 384 passed.                                                                                                        |
| App suites for the ticket on HEAD                                                                  | `pnpm exec vitest run apps/web/src/app.test.ts -t "Average viewed\|hidden chart\|chosen, the card and the restored chart\|each day must carry"`                                                                                                                                             | 29 passed.                                                                                                                  |
| A1 Weighting, uneven days, partial first and last period                                           | Scratch vitest file: 100 days from Wed 2026-08-12 with percentages 0 to 159, engaged views 0 to 999 and views up to 50,000 unrelated to them; each `periodsOf` point under week, month and quarter against an independent sum(pct x engaged) / sum(engaged) over the days that period holds | Held, all three groupings, first and last periods partial.                                                                  |
| A2 Above 100%, scale and hover, earlier line too                                                   | Scratch: a range peaking at 134.26 and an earlier range at 212.5 through `metricChartsOf`, `withEarlierScalesOf`, `scaleLabelsOf`, `averageViewedHoverOf`                                                                                                                                   | Held: top 212.5, labels `212.5%` and `0%`, hover `134.3%`.                                                                  |
| A3 Running total keeps each point's figure, heading and modes                                      | Scratch: `metricChartsOf(points, 'aggregate')` against `'daily'` under day, week and month; `chartHeadingOf`; `chartModesShownOf`                                                                                                                                                           | Held: same line and points, "Average viewed by <grouping>", modes hidden with own-line charts alone and shown beside views. |
| A4 Earlier laid periods weight the same way                                                        | Scratch: `earlierLaidPeriodsOf` over 28 alternating days (10% at 9 engaged views, 150% at 1 engaged view and 999 views) against the independent sum                                                                                                                                         | Held.                                                                                                                       |
| A5 A day lacking the figure                                                                        | Scratch: one day of three without the field, through `chartsDrawnOf` (with the Average viewed metric in the set), `metricChartsOf` and a week grouping                                                                                                                                      | Held: no Average viewed chart, average view duration and the others still drawn.                                            |
| A6 Hover with an earlier day lacking the figure                                                    | `repro/earlier-hover.test.ts`, `pairedHoverOf` with `averageViewedHoverOf` against `averageViewDurationHoverOf`                                                                                                                                                                             | **Broke**: Average viewed shows the earlier figure as `0%`, average view duration leaves it blank. Finding 1.               |
| A7 A zero row and a zero-engaged period                                                            | Scratch: a week holding a zero row (0%, 0 engaged views) among 60% days, then a week of 75% days with 0 engaged views                                                                                                                                                                       | Held: 60, then 0.                                                                                                           |
| A8 Binary error in the weighted figure                                                             | Scratch: seven 40.05% days with uneven engaged views, the week's hover                                                                                                                                                                                                                      | Held: `40.1%`.                                                                                                              |
| A9 Format filter changes card and chart together                                                   | The branch's app test, every format and Shorts (`app.test.ts`, "with %s chosen, the card and the restored chart show that format's figures"), in the app run above                                                                                                                          | Held.                                                                                                                       |
| A10 Flag-off press keeps the hidden chart, with and without an address override, desktop and phone | The branch's app and phone tests, in the runs above                                                                                                                                                                                                                                         | Held.                                                                                                                       |
| Repo state after the runs                                                                          | `git status --porcelain`, `git rev-parse HEAD`                                                                                                                                                                                                                                              | Only `docs/reviews/stillstats-635/` added; HEAD unchanged.                                                                  |

**Overall:** The weighting, the zero and missing-row rules, partial periods, the earlier line, Running total, the scale past 100% and the flag-off saves all held under execution. One break: a hover card shows "0%" for an earlier figure that does not exist, where average view duration leaves it blank. No writer in the system produces that state today, so it is LOW and a follow-up, not a merge blocker.

## Confirmed Issues

### 1. The Average viewed hover card shows a missing figure as 0% — LOW

- **Location:** `apps/web/src/metric-charts.ts:469`
- **Attribution:** Introduced. `averageViewedHoverOf` is new on this branch: `git log --oneline -S"averageViewPercentageOf(day) ?? 0" 8b449e07..HEAD` gives only `24820625` (stillstats#635 Chart Average viewed by day, week, month and quarter), and `git show 8b449e07:apps/web/src/metric-charts.ts` has no `averageViewedHoverOf`.
- **Real-world trigger:** None known. The range's days and the earlier range's days come in one answer from one API image, and both daily series' cache keys were versioned when the field arrived (`channelDailySeries:v4`, `earlierChannelDailySeries:v2` in `packages/youtube-gateway/src/reads/channel-daily-series.ts`), and the web app keeps no copy of an answer across loads. LOW, capped as a manufactured input: upgrade to MEDIUM if any path can answer the earlier days without `averageViewPercentage` while the range's days carry it (check: any change to the earlier series read or its cache key that drops the field).

**Evidence**

```ts
export function averageViewedHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.averageViewPercentage,
        value: averageViewedTextOf(averageViewPercentageOf(day) ?? 0, locale),
      },
    ],
  }
}
```
The precedent beside it, `averageViewDurationHoverOf` (`apps/web/src/metric-charts.ts:518`), writes `seconds === null ? '' : timeLabelOf(seconds, locale)`.

**Failure mode**

When only the earlier day lacks `averageViewPercentage`, `pairedHoverOf` calls the chart's `cardOf` on the earlier point, and the card reads "Previous 7 days 0%" where no earlier figure exists and the earlier line draws no point there (`stackedSeries.averageViewPercentage` returns null for it). The ticket asks that the hover card read correctly for the earlier line. Executed: `repro/earlier-hover.test.ts` fails with `expected '0%' to be ''`, and the average view duration line of the same test passes.

**Recommended fix**

```diff
 export function averageViewedHoverOf(day: ChartDay, locale?: string): HoverCard {
+  const percent = averageViewPercentageOf(day)
   return {
     title: axisLabelOf(day, locale),
     values: [
       {
         label: metricChartsText.hoverLabels.averageViewPercentage,
-        value: averageViewedTextOf(averageViewPercentageOf(day) ?? 0, locale),
+        value: percent === null ? '' : averageViewedTextOf(percent, locale),
       },
     ],
   }
 }
```

**Remediation brief**

- **Design intent:** A hover card names only a figure the point carries. A day YouTube has no row for already carries 0 from the API (`noChannelDay` in `apps/api/src/channel-summary.ts`), so a real zero still reads "0%"; only a point with no field at all, as from an answer before the field, reads blank, as average view duration's card does (stillstats#295).
- **Full surface:** `apps/web/src/metric-charts.ts:463-473` (`averageViewedHoverOf`) alone. Its callers: `apps/web/src/MetricCharts.tsx:256` (`cardOf` of the Average viewed plot), reached through `pairedHoverOf` in `apps/web/src/chart-pairing.ts:265`. No symmetric pair needs changing: `averageViewDurationHoverOf` already does this.
- **Must preserve:** "0%" for a point that carries 0, as in the app test "in Running total both lines keep their weekly figures and the higher earlier line sets the scale" (`Average viewed 0%, Previous 28 days 0%, 2 of 7 days`) and the format test's `Average viewed 0%` in `apps/web/src/app.test.ts`; the rounding to a tenth with the binary error cleared (`averageViewedTextOf`), pinned by `apps/web/src/components.test.ts` and the app test's `41.3%` and `134.2%`.
- **Do not touch:** the weighting in `averageViewedPartOf` (`apps/web/src/chart-grouping.ts:223`) and the every-day rule in `daysCarryAverageViewPercentage`, both held under attacks A1, A4, A5 and A7.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-635/repro/vitest.config.ts --root .` fails now (`expected '0%' to be ''`) and passes after the fix. Carry the case into `apps/web/src/metric-charts.test.ts` beside the `averageViewDurationHoverOf` tests (line 1234 on).

## Reviewed and Dismissed

- held: A1, `periodsOf` under week, month and quarter over 100 uneven days with partial first and last periods matched sum(pct x engaged) / sum(engaged) to 9 places; a plain average or a views weighting would not.
- held: A2, a 134.26% day and a 212.5% earlier day: scale top 212.5 labelled `212.5%`, hover `134.3%`.
- held: A3, Running total equals Daily for the Average viewed line and points under day, week and month; heading names the grouping; "Show numbers as" hides with only own-line charts.
- held: A4, `earlierLaidPeriodsOf` weights the earlier periods by engaged views.
- held: A5, one day without the field drops the Average viewed chart alone, daily and weekly.
- held: A7, a zero row adds no weight, and a period with no engaged views is 0.
- held: A8, seven 40.05% days weighted unevenly still read `40.1%`.
- held: A9, the branch's app test for every format and Shorts: card and chart change together.
- held: A10, the branch's app and phone tests: a flag-off press keeps the hidden chart, with and without an address override.
- cleared: `apps/web/src/chart-choice.ts:63-66`, a duplicate `averageViewPercentage` in the save when `next` already holds it; `chartChoiceSaveOf` (`apps/web/src/preferences.ts:106`) filters `chartCards`, so the saved set has each chart once.
- cleared: `apps/web/src/chart-choice.ts:63-66`, two presses before the first save lands; `keepViewed` reads the saved choice, which holds the hidden chart before and after the first save, and the address written holds it whenever the choice came from the saved set.
- cleared: flag off with no saved layout offering the chart; `layoutOf` falls back to `everythingAtFlagDefaults` (`apps/web/src/preferences.ts:173`), which holds no Average viewed card, so the metric set lacks it and `chartsDrawnOf` never draws it.
- cleared: flag off with a saved choice of Average viewed alone shows the fallback chart after the last visible chart is pressed off; same as the detail screen's rule for a chart it cannot draw (stillstats#342, `chartChoiceToggledOf`), and only reachable after the flag was on and turned off again.
- cleared: Running total summing the percentage; `summedColumnsOf` (`apps/web/src/views-chart.ts:68`) never lists `averageViewPercentage`, so `runningTotalOf` carries each point's own figure.
- cleared: a day YouTube has no row for dropping the chart; the API fills it with `averageViewPercentage: 0` (`noChannelDay`, `apps/api/src/channel-summary.ts:53-61`).
- cleared: a cached daily series from before the field mixed with new days; both series' cache keys were versioned with the field (`packages/youtube-gateway/src/reads/channel-daily-series.ts:42`, `:56`).
- cleared: a saved chart choice from before the ticket; `chartCards` only gains a member, and the API validates against the same list (`apps/api/src/preferences.ts:50`).
- not run: the first load's JavaScript budget and the browser walk at 1280px and 375px in light and dark; both need a build and headless Chrome, left to CI and `pnpm test:browser`.

## Verdict

One proven break, LOW: the Average viewed hover card writes "0%" for an earlier figure the point does not carry. It is a follow-up, not a merge blocker. No MEDIUM-or-higher break.
