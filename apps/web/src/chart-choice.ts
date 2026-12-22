import { type ChartCard, chartCards } from '@creator-analytics/api-types'
import { track } from './analytics.ts'
import {
  type ChartCardChoice,
  chartChoiceToggledOf,
  chartFallbackOf,
  chartsDrawnOf,
  chartsShownOf,
  chartToggledEvent,
} from './metric-charts.ts'
import { chartChoiceOf, chartChoiceSaveOf, metricSetOf, usePreferences } from './preferences.ts'
import { type Navigate, type Route, routeWithChartChoice } from './route.ts'
import type { ChartDay } from './views-chart.ts'

/**
 * What the channel summary (stillstats#290) and a video's detail screen (stillstats#292) pass their
 * cards and their charts, at every screen size: the charts shown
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
 * (`subscribersCard`, stillstats#294); the detail screen's `charts` leave it out.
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
): { choice: ChartCardChoice | undefined; shown: ChartCard[] } {
  const { saved, save, hiddenCards } = usePreferences()
  const metrics = metricSetOf(saved)
  // The summary's charts include the views chart (stillstats#293), the
  // subscriber charts (stillstats#294) and the average view duration chart (stillstats#295); the
  // detail screen's `charts` leave them out. They draw in `charts`' order, the screen's cards'
  // (stillstats#394).
  const drawnFixed = chartsDrawnOf(days, metrics, true, subscribersCard)
  const drawn = charts.filter((card) => drawnFixed.includes(card))
  const chosen = chartChoiceOf(route, saved)
  const shown = chartsShownOf(chosen, drawn)
  const fallback = chartFallbackOf(chosen, drawn)

  function choose(card: ChartCard) {
    if (card === fallback) return
    const next = chartChoiceToggledOf(card, chosen, drawn)
    // An address can override the choice with just the visible charts. A press while
    // the flag is off must still keep the hidden chart in the saved set (stillstats#635).
    const keepViewed =
      hiddenCards?.has('averageViewPercentage') &&
      saved.chartChoice?.includes('averageViewPercentage')
    save(chartChoiceSaveOf(keepViewed ? [...next, 'averageViewPercentage'] : next))
    navigate(routeWithChartChoice(route, next))
    track(chartToggledEvent(card, !shown.includes(card)))
  }

  return { choice: chartsCard ? { shown, choose, charts: drawn, fallback } : undefined, shown }
}
