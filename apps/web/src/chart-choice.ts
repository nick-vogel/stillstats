import { type ChartCard, type ChartGrouping, chartCards } from '@creator-analytics/api-types'
import { useSyncExternalStore } from 'react'
import { track } from './analytics.ts'
import { groupingInForceOf } from './chart-grouping.ts'
import {
  type ChartCardChoice,
  chartChoiceToggledOf,
  chartFallbackOf,
  chartGroupingsOfferedOf,
  chartMetricChangedEvent,
  chartShownOf,
  chartsDrawnOf,
  chartsShownOf,
  chartToggledEvent,
} from './metric-charts.ts'
import {
  chartCardOf,
  chartChoiceOf,
  chartChoiceSaveOf,
  chartGroupingOf,
  metricSetOf,
  usePreferences,
} from './preferences.ts'
import { type Navigate, type Route, routeWithChartChoice } from './route.ts'
import { stackedChartsQuery } from './stacked-charts.ts'
import type { ChartDay } from './views-chart.ts'

// The cards' chart choice, in two behaviours under `release_chart_toggles` (stillstats#290). With
// the flag off, `useChartChoice`: on a screen too small to stack the charts, a card chooses the one
// chart that shows, and on a larger one every chart shows. With it on, `useChartToggles`: at every
// screen size, each card toggles its chart in or out of the stack, which shows the chosen charts in
// the order of the screen's cards (stillstats#394). The channel summary and a video's detail screen (stillstats#292) both call
// the two hooks on every render and use the one the flag picks. Only `useChartToggles` offers the
// views chart (stillstats#293), and only to the summary, as the detail screen's charts leave it out.

function subscribeToViewport(onChange: () => void): () => void {
  const query = window.matchMedia(stackedChartsQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the screen is wide and tall enough for every chart, stacked. */
function useStackedCharts(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(stackedChartsQuery).matches,
    // Only the tests' server renderer reads this, as no server renders the app: every chart.
    () => true,
  )
}

/**
 * On a screen too small to stack the charts, the card whose chart shows: the chart choice's first
 * chart (`chartCardOf`), then engaged views, and engaged views in place of a revenue or RPM chart
 * that does not show. Only the cards of the charts drawn (`charts`) choose. A card choosing another
 * chart saves a chart choice of that chart alone, writes the address and sends
 * `chart_metric_changed`, together.
 */
function useChartCardChoice(
  route: Route,
  navigate: Navigate,
  charts: ChartCard[],
): ChartCardChoice & { chosen: ChartCard } {
  const { saved, save } = usePreferences()
  const chosen = chartShownOf(
    chartCardOf(route, saved),
    charts.includes('revenue'),
    charts.includes('impressions'),
  )

  function choose(card: ChartCard) {
    if (card === chosen) return
    save(chartChoiceSaveOf([card]))
    navigate(routeWithChartChoice(route, [card]))
    track(chartMetricChangedEvent(card))
  }

  return { chosen, shown: [chosen], choose, charts }
}

/**
 * With `release_chart_toggles` off, what a screen passes its cards and its charts over the days in
 * the saved metric set (`metricSetOf`, stillstats#124): on a screen too small to stack the charts,
 * the cards' choice and the one chart it shows, a set of one; on a larger one, or where at most one
 * chart is drawn, as in Revenue only (stillstats#102), no choice, and every chart drawn (null).
 */
export function useChartChoice(
  route: Route,
  navigate: Navigate,
  days: ChartDay[],
): { choice: ChartCardChoice | undefined; shown: readonly ChartCard[] | null } {
  const stacked = useStackedCharts()
  const charts = chartsDrawnOf(days, metricSetOf(usePreferences().saved))
  const choice = useChartCardChoice(route, navigate, charts)
  return stacked || charts.length < 2
    ? { choice: undefined, shown: null }
    : { choice, shown: choice.shown }
}

/**
 * With `release_chart_toggles` on (stillstats#290), what the channel summary and a video's detail
 * screen (stillstats#292) pass their cards and their charts, at every screen size: the charts shown
 * (`chartsShownOf`), the chosen charts the days draw in the saved metric set among the screen's own
 * `charts`, none for the empty set (stillstats#291), or the screen's default, and the toggles.
 * `charts` is the screen's charts in the order of its cards, which the charts shown, the toggles
 * and the default follow (stillstats#394). The summary passes every chart in its layout's order
 * (`chartOrderOf`), the views chart included (`chartsDrawnOf` with `summaryCharts`,
 * stillstats#293); the detail screen its `detailCharts`, so a chosen chart it cannot
 * draw is skipped there, and a press there keeps it chosen for the summary. A press on either screen
 * keeps every chosen chart that screen cannot draw, so the empty set is saved only when the press
 * takes out the last chosen chart (stillstats#342). The choice's `charts`, the charts
 * drawn, are the cards that toggle and the toggles in the charts card's heading (stillstats#291).
 * The summary's net subscribers chart draws only while its layout holds the Subscribers card
 * (`subscribersCard`, stillstats#294); the detail screen's `charts` leave it out. The summary's
 * average view duration chart draws only under the Day grouping (stillstats#295): with `grouped`
 * (`release_chart_grouping`), the grouping in force is read as `MetricCharts` reads it, so under
 * Week, Month or Quarter its card is no toggle.
 * The cards toggle only while the screen holds the charts card (`chartsCard`): on the summary,
 * while its layout does; the detail screen always does. Without it, no choice. A press saves the
 * set (`chartChoiceToggledOf`), writes the address and sends `chart_toggled` with the metric and
 * whether it is now on, together. The default shown in place of a choice that is not empty and of
 * which nothing draws on this screen is the choice's `fallback` (`chartFallbackOf`): its toggles show
 * pressed and unavailable, and a press on one does nothing (stillstats#351).
 */
export function useChartToggles(
  route: Route,
  navigate: Navigate,
  days: ChartDay[],
  chartsCard: boolean,
  charts: readonly ChartCard[] = chartCards,
  subscribersCard = false,
  grouped = false,
): { choice: ChartCardChoice | undefined; shown: ChartCard[] } {
  const { saved, save } = usePreferences()
  const metrics = metricSetOf(saved)
  const offered: ChartGrouping[] = grouped
    ? chartGroupingsOfferedOf(days, metrics, true, subscribersCard)
    : ['day']
  const grouping = groupingInForceOf(chartGroupingOf(route, saved), offered)
  // With the toggles, the summary's charts include the views chart (stillstats#293), the
  // subscriber charts (stillstats#294) and the average view duration chart (stillstats#295); the
  // detail screen's `charts` leave them out. They draw in `charts`' order, the screen's cards'
  // (stillstats#394).
  const drawnFixed = chartsDrawnOf(days, metrics, true, subscribersCard, grouping)
  const drawn = charts.filter((card) => drawnFixed.includes(card))
  const chosen = chartChoiceOf(route, saved)
  const shown = chartsShownOf(chosen, drawn)
  const fallback = chartFallbackOf(chosen, drawn)

  function choose(card: ChartCard) {
    if (card === fallback) return
    const next = chartChoiceToggledOf(card, chosen, drawn)
    save(chartChoiceSaveOf(next))
    navigate(routeWithChartChoice(route, next))
    track(chartToggledEvent(card, !shown.includes(card)))
  }

  return { choice: chartsCard ? { shown, choose, charts: drawn, fallback } : undefined, shown }
}
