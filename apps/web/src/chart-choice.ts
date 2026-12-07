import type { ChartCard } from '@creator-analytics/api-types'
import { useSyncExternalStore } from 'react'
import { track } from './analytics.ts'
import {
  type ChartCardChoice,
  chartMetricChangedEvent,
  chartShownOf,
  chartsDrawnOf,
} from './metric-charts.ts'
import { chartCardOf, chartChoiceSaveOf, metricSetOf, usePreferences } from './preferences.ts'
import { type Navigate, type Route, routeWithChartChoice } from './route.ts'
import { stackedChartsQuery } from './stacked-charts.ts'
import type { ChartDay } from './views-chart.ts'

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
): ChartCardChoice {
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

  return { chosen, choose, charts }
}

/**
 * What a screen passes its cards and its charts over the days in the saved metric set
 * (`metricSetOf`, stillstats#124): on a screen too small to stack the charts, the cards' choice and
 * the one chart it shows; on a larger one, or where at most one chart is drawn, as in Revenue only
 * (stillstats#102), no choice, and every chart drawn.
 */
export function useChartChoice(
  route: Route,
  navigate: Navigate,
  days: ChartDay[],
): { choice: ChartCardChoice | undefined; shown: ChartCard | null } {
  const stacked = useStackedCharts()
  const charts = chartsDrawnOf(days, metricSetOf(usePreferences().saved))
  const choice = useChartCardChoice(route, navigate, charts)
  return stacked || charts.length < 2
    ? { choice: undefined, shown: null }
    : { choice, shown: choice.chosen }
}
