import {
  type ChartCard,
  type ChartMode,
  chartCards,
  type RevenueCurrency,
  rpmRevenueOf,
} from '@creator-analytics/api-types'
import type { RpmOptions } from './cards.ts'
import type { HoverCard } from './chart-slider.ts'
import { ctrTextOf, dayCtrOf, daysCarryHistory, historyText, impressionsOf } from './history.ts'
import type { ProductEvent } from './landing.ts'
import { everyMetric, type MetricSet, rpmShownIn } from './metric-set.ts'
import { axisMoneyTextOf, moneyTextOf, rpmOf } from './revenue.ts'
import {
  axisCountTextOf,
  axisLabelOf,
  type ChartDay,
  type ChartPoint,
  daysCarryRevenue,
  seriesNames,
  viewsChartOf,
} from './views-chart.ts'
import { axisWatchHoursTextOf, watchHoursTextOf } from './watch-hours.ts'

// The text is approved word for word in creator-analytics#82. Change it only with Nick.
export const metricChartsText = {
  headings: {
    engagedViews: 'Engaged views and views',
    watchTime: 'Watch hours',
    revenue: 'Estimated revenue',
    // Approved word for word on 2026-11-04, in creator-analytics#356.
    rpm: 'RPM',
    // The views card's label and the numbers table's column (stillstats#293).
    views: seriesNames.views,
    impressions: historyText.impressions,
    ctr: historyText.ctr,
  } satisfies Record<ChartCard, string>,
  // The channel summary's engaged views chart with the toggles on, which draws no views line, as the
  // views chart draws the views (stillstats#293). Approved by Nick on 2026-12-07 (stillstats#246).
  engagedViewsAloneHeading: 'Engaged views',
  modes: { daily: 'Daily', aggregate: 'Running total' } satisfies Record<ChartMode, string>,
  modesLabel: 'Show numbers as',
  runningTotalNote:
    'The running total adds the daily numbers, so its last point can differ from the totals above.',
  hoverLabels: { watchTime: 'Watch hours', revenue: 'Estimated revenue', rpm: 'RPM' },
  // The charts card's line with every chart turned off. Approved word for word by Nick on
  // 2026-12-07 (stillstats#291). Change it only with Nick.
  emptyCharts: 'Choose a card to show its chart',
}

/**
 * Each chart's heading on a screen, which its heading toggle repeats (stillstats#291): with
 * `summaryCharts`, the channel summary's charts with `release_chart_toggles` on, the engaged views
 * chart draws engaged views alone and is headed "Engaged views" (stillstats#293); elsewhere, as on
 * a video's detail screen, it keeps its views line and "Engaged views and views".
 */
export function chartHeadingsOf(summaryCharts: boolean): Record<ChartCard, string> {
  return summaryCharts
    ? { ...metricChartsText.headings, engagedViews: metricChartsText.engagedViewsAloneHeading }
    : metricChartsText.headings
}

/**
 * The charts the cards show and a press of a card. With `release_chart_toggles` off, on a screen
 * too small to stack the charts, the one chart that shows, which a press replaces; with it on
 * (stillstats#290), the set shown, which a press toggles the card's chart in or out of.
 */
export interface ChartCardChoice {
  shown: readonly ChartCard[]
  choose(card: ChartCard): void
  /** The charts the days draw: only their cards choose. */
  charts: ChartCard[]
}

/** One number's line on its own scale: the number at its top edge. */
export interface MetricLine {
  top: number
  /** The number at the bottom edge, the lowest day, when a day is below zero. Absent: zero. */
  bottom?: number
}

/** The engaged views chart's two lines, on one scale: the number at its top edge. */
export interface EngagedViewsLines {
  top: number
}

/** The stacked charts' lines over the same drawn days, which share one x axis. */
export interface MetricLines {
  /** The drawn days, one array for every chart, so one point reads them all. */
  points: ChartPoint[]
  engagedViews: EngagedViewsLines
  /**
   * Engaged views alone, the channel summary's engaged views chart with the toggles on, which draws
   * no views line and so scales to the highest engaged views day (stillstats#293).
   */
  engagedViewsOnly: MetricLine
  /** The views chart's line (stillstats#293). */
  views: MetricLine
  /** The top is in minutes, as the days carry them, and shows as watch hours. */
  watchTime: MetricLine
  /**
   * Null when the days carry no revenue: without revenue consent, for a channel outside the YouTube
   * Partner Program, and for days the API sends no revenue on.
   */
  revenue: MetricLine | null
  /** The RPM line's scale, over the days that have an RPM. Null exactly when `revenue` is. */
  rpm: MetricLine | null
  /**
   * Null when the days carry no stored history: a free channel, or a paid one whose history holds
   * none of them. Its scale is over the days the history holds.
   */
  impressions: MetricLine | null
  /** The CTR line's scale, from 0 to 1, over the days with a CTR. Null exactly when `impressions` is. */
  ctr: MetricLine | null
}

/** A day's estimated revenue, or 0 for a day that carries none. */
export function revenueOf(day: ChartDay): number {
  return 'estimatedRevenue' in day ? (day.estimatedRevenue ?? 0) : 0
}

/**
 * A drawn day's RPM under #244's rule: the revenue `rpmRevenueOf` counts over its engaged views,
 * times 1,000, or null with no engaged views or no revenue on the day. That revenue is the
 * estimated revenue, or ads plus YouTube Premium with the RPM switch on (`adsAndPremiumOnly`), a
 * missing source amount as 0. A running total day carries the sums up to it, so there it is the RPM
 * to date, never a running sum of daily RPM.
 */
export function dayRpmOf(day: ChartDay, adsAndPremiumOnly = false): number | null {
  if (!('estimatedRevenue' in day)) return null
  const amounts = {
    estimatedRevenue: revenueOf(day),
    estimatedAdRevenue: day.estimatedAdRevenue ?? 0,
    estimatedRedPartnerRevenue: day.estimatedRedPartnerRevenue ?? 0,
  }
  return rpmOf(rpmRevenueOf(amounts, adsAndPremiumOnly), day.engagedViews)
}

/**
 * One number over the drawn days, on its own scale from zero, or from the lowest day when one is
 * below zero, as revenue can be after a refund, up to the highest day, or zero when every day is
 * below it.
 */
function lineOf(values: number[]): MetricLine {
  const top = Math.max(0, ...values)
  const bottom = Math.min(0, ...values)
  return bottom < 0 ? { top, bottom } : { top }
}

/**
 * Engaged views and views, watch hours, estimated revenue and RPM, and impressions and CTR over
 * the window's days in one mode, each on its own scale and every one over the same days, or null
 * with no day. The API puts revenue on the days exactly when the revenue part answered, so the
 * revenue and RPM charts are there only then, and the history on the days a paid channel's history
 * holds, so the impressions and CTR charts are there only then. The RPM scale follows the RPM
 * switch (`adsAndPremiumOnly`), off by default.
 */
export function metricChartsOf(
  days: ChartDay[],
  mode: ChartMode,
  { adsAndPremiumOnly = false }: RpmOptions = {},
): MetricLines | null {
  const views = viewsChartOf(days, mode)
  if (!views) return null
  const drawn = views.points.map(({ day }) => day)
  const earning = daysCarryRevenue(drawn)
  const held = daysCarryHistory(drawn)
  const present = (values: (number | null)[]) =>
    values.filter((value): value is number => value !== null)
  return {
    points: views.points,
    engagedViews: { top: views.top },
    engagedViewsOnly: lineOf(drawn.map(({ engagedViews }) => engagedViews)),
    views: lineOf(drawn.map(({ views }) => views)),
    watchTime: lineOf(drawn.map(({ estimatedMinutesWatched }) => estimatedMinutesWatched)),
    revenue: earning ? lineOf(drawn.map(revenueOf)) : null,
    rpm: earning
      ? lineOf(
          drawn
            .map((day) => dayRpmOf(day, adsAndPremiumOnly))
            .filter((rpm): rpm is number => rpm !== null),
        )
      : null,
    impressions: held ? lineOf(present(drawn.map(impressionsOf))) : null,
    ctr: held ? lineOf(present(drawn.map(dayCtrOf))) : null,
  }
}

/** A chart's y axis labels: the number at its top edge and the one at its bottom edge. */
export interface ScaleLabels {
  top: string
  bottom: string
}

/**
 * The stacked charts' y axis labels, in compact notation as the locale writes it, the revenue and
 * RPM in the answer's currency: zero at the bottom, in the locale's own digits, or the chart's
 * lowest day when one is below zero.
 * The revenue and RPM charts' are null when they do not show. The hover cards and the tables keep
 * the full numbers.
 */
export function scaleLabelsOf(
  charts: MetricLines,
  currency: RevenueCurrency | undefined,
  locale?: string,
): {
  engagedViews: ScaleLabels
  engagedViewsOnly: ScaleLabels
  views: ScaleLabels
  watchTime: ScaleLabels
  revenue: ScaleLabels | null
  rpm: ScaleLabels | null
  impressions: ScaleLabels | null
  ctr: ScaleLabels | null
} {
  const { engagedViews, engagedViewsOnly, views, watchTime, revenue, rpm, impressions, ctr } =
    charts
  const zero = axisCountTextOf(0, locale)
  const moneyLabelsOf = (line: MetricLine | null): ScaleLabels | null =>
    line && currency
      ? {
          top: axisMoneyTextOf(line.top, currency, locale),
          bottom: line.bottom === undefined ? zero : axisMoneyTextOf(line.bottom, currency, locale),
        }
      : null
  return {
    engagedViews: { top: axisCountTextOf(engagedViews.top, locale), bottom: zero },
    engagedViewsOnly: { top: axisCountTextOf(engagedViewsOnly.top, locale), bottom: zero },
    views: { top: axisCountTextOf(views.top, locale), bottom: zero },
    watchTime: { top: axisWatchHoursTextOf(watchTime.top, locale), bottom: zero },
    revenue: moneyLabelsOf(revenue),
    rpm: moneyLabelsOf(rpm),
    impressions: impressions && { top: axisCountTextOf(impressions.top, locale), bottom: zero },
    ctr: ctr && { top: ctrTextOf(ctr.top, locale), bottom: ctrTextOf(0, locale) },
  }
}

/** The views chart's hover card at a day as the chart draws it (stillstats#293). */
export function viewsHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [{ label: seriesNames.views, value: day.views.toLocaleString(locale) }],
  }
}

/**
 * The hover card of the channel summary's engaged views chart with the toggles on, which draws no
 * views line: the day's engaged views alone (stillstats#293).
 */
export function engagedViewsHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [{ label: seriesNames.engagedViews, value: day.engagedViews.toLocaleString(locale) }],
  }
}

/** The watch hours chart's hover card at a day as the chart draws it. */
export function watchHoursHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.watchTime,
        value: watchHoursTextOf(day.estimatedMinutesWatched, locale),
      },
    ],
  }
}

/** The revenue chart's hover card at a day as the chart draws it, in the answer's currency. */
export function revenueHoverOf(
  day: ChartDay,
  currency: RevenueCurrency,
  locale?: string,
): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.revenue,
        value: moneyTextOf(revenueOf(day), currency, locale),
      },
    ],
  }
}

/**
 * The RPM chart's hover card at a day as the chart draws it, in the answer's currency: the label
 * with no value on a day with no RPM, as the numbers table's empty cell. It follows the RPM switch
 * (`adsAndPremiumOnly`), off by default.
 */
export function rpmHoverOf(
  day: ChartDay,
  currency: RevenueCurrency,
  locale?: string,
  { adsAndPremiumOnly = false }: RpmOptions = {},
): HoverCard {
  const rpm = dayRpmOf(day, adsAndPremiumOnly)
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.rpm,
        value: rpm === null ? '' : moneyTextOf(rpm, currency, locale),
      },
    ],
  }
}

/** The impressions chart's hover card at a day: the label with no value on a day not held. */
export function impressionsHoverOf(day: ChartDay, locale?: string): HoverCard {
  const impressions = impressionsOf(day)
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: historyText.impressions,
        value: impressions === null ? '' : impressions.toLocaleString(locale),
      },
    ],
  }
}

/** The CTR chart's hover card at a day: the label with no value on a day with no CTR. */
export function ctrHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [{ label: historyText.ctrColumn, value: ctrTextOf(dayCtrOf(day), locale) }],
  }
}

/** Whether each chart's metric is in the metric set: RPM needs revenue and engaged views both. */
function chartsInSetOf(metrics: MetricSet): Record<ChartCard, boolean> {
  return {
    engagedViews: metrics.has('engagedViews'),
    watchTime: metrics.has('watchTime'),
    revenue: metrics.has('revenue'),
    rpm: rpmShownIn(metrics),
    views: metrics.has('views'),
    impressions: metrics.has('impressions'),
    ctr: metrics.has('ctr'),
  }
}

/**
 * Whether the days carry each chart's numbers: the revenue and RPM charts only when they carry
 * revenue, the impressions and CTR charts only when they carry the stored history.
 */
function chartsOnDaysOf(days: ChartDay[]): Record<ChartCard, boolean> {
  const earning = daysCarryRevenue(days)
  const held = daysCarryHistory(days)
  return {
    engagedViews: true,
    watchTime: true,
    revenue: earning,
    rpm: earning,
    views: true,
    impressions: held,
    ctr: held,
  }
}

/**
 * The charts the days draw in the metric set (`metrics`, stillstats#124), which are the cards a
 * screen too small to stack them lets choose, each only when its metric is in the set: none with no
 * day, the revenue and RPM charts only when the days carry revenue, and the impressions and CTR
 * charts only when they carry the stored history. The engaged views chart's views line rides with
 * engaged views, and RPM needs revenue and engaged views both (`rpmShownIn`). Revenue only's set
 * draws the revenue chart alone when the days carry revenue, and none without it (stillstats#102);
 * every metric by default. The views chart, after RPM, draws only with `summaryCharts`, the channel
 * summary's stack with `release_chart_toggles` on, and with the views in the set (stillstats#293):
 * the stack with the flag off and a video's detail screen keep the views line on the engaged views
 * chart instead.
 */
export function chartsDrawnOf(
  days: ChartDay[],
  metrics: MetricSet = everyMetric,
  summaryCharts = false,
): ChartCard[] {
  if (days.length === 0) return []
  const inSet = chartsInSetOf(metrics)
  const onDays = chartsOnDaysOf(days)
  // The charts stack in the fixed chart order.
  return chartCards.filter(
    (card) => inSet[card] && onDays[card] && (card !== 'views' || summaryCharts),
  )
}

/**
 * With `release_chart_toggles` on (stillstats#290), the charts that show: the chosen charts that
 * draw (`drawn`), in the fixed chart order whatever the press order. The empty set, every chart
 * turned off, is a choice of its own and shows none, the charts card's empty state (stillstats#291).
 * When none of a choice that is not empty draws (a choice of charts this channel or screen cannot
 * draw), or with no choice, the layout's default: the first chart it draws, engaged views in
 * Everything and revenue in Revenue only, or none when nothing draws.
 */
export function chartsShownOf(
  choice: readonly ChartCard[] | undefined,
  drawn: readonly ChartCard[],
): ChartCard[] {
  if (choice?.length === 0) return []
  const shown = chartCards.filter((card) => drawn.includes(card) && choice?.includes(card))
  if (shown.length > 0) return shown
  const [first] = drawn
  return first ? [first] : []
}

/**
 * With `release_chart_toggles` on (stillstats#290), the chart choice a press on `card` saves: the
 * charts shown now with `card` added, or taken out when it shows, plus every chosen chart this
 * screen cannot draw, in the fixed chart order. A press turns only its own chart on or off: the
 * channel summary and a video's detail screen share the choice, so a chart one screen cannot draw
 * stays chosen for the other (stillstats#342). The result is the empty set only when the press
 * takes out the last chosen chart (stillstats#291). A press on the default shown in place of a
 * choice this screen cannot draw saves that choice unchanged, so the default shows again.
 */
export function chartChoiceToggledOf(
  card: ChartCard,
  choice: readonly ChartCard[] | undefined,
  drawn: readonly ChartCard[],
): ChartCard[] {
  const shown = chartsShownOf(choice, drawn)
  const kept = (choice ?? []).filter((chosen) => !drawn.includes(chosen))
  const on = !shown.includes(card)
  const shownNext = chartCards.filter((chart) => (chart === card ? on : shown.includes(chart)))
  return chartCards.filter((chart) => shownNext.includes(chart) || kept.includes(chart))
}

/** The event a card toggling its chart sends (stillstats#290): the metric, and whether it is on. */
export function chartToggledEvent(metric: ChartCard, on: boolean): ProductEvent {
  return { name: 'chart_toggled', metric, on }
}

/**
 * With `release_chart_toggles` on, the charts the page expects to draw before the answer lands, in
 * the fixed chart order, whose toggles the placeholder's row holds the places of (stillstats#291):
 * the charts whose metric is in the metric set, the revenue and RPM charts only on a channel with
 * revenue consent (`revenueConsented`), as no answer without it carries revenue. Otherwise the
 * answer decides whether the revenue, RPM, impressions and CTR charts draw, so their places hold
 * whatever lands, as the cards' placeholder holds the revenue and history cards' places
 * (stillstats#133). Only the screen's own `charts` count, every chart by default, and a video's
 * detail screen's `detailCharts` there (stillstats#292).
 */
export function chartsExpectedOf(
  metrics: MetricSet,
  revenueConsented: boolean,
  charts: readonly ChartCard[] = chartCards,
): ChartCard[] {
  const inSet = chartsInSetOf(metrics)
  const earning = (card: ChartCard) => card === 'revenue' || card === 'rpm'
  return chartCards.filter(
    (card) => charts.includes(card) && inSet[card] && (revenueConsented || !earning(card)),
  )
}

/**
 * With `release_chart_toggles` on (stillstats#290), the charts whose places the placeholder holds
 * before the answer lands: `chartsShownOf` over the charts the page expects to draw
 * (`chartsExpectedOf`), one rule for the placeholder and the landed charts. So a choice of charts
 * the screen never draws holds its default's place, and the saved empty set none (stillstats#291).
 */
export function chartsHeldOf(
  choice: readonly ChartCard[] | undefined,
  metrics: MetricSet,
  revenueConsented: boolean,
  charts: readonly ChartCard[] = chartCards,
): ChartCard[] {
  return chartsShownOf(choice, chartsExpectedOf(metrics, revenueConsented, charts))
}

/**
 * The chart a screen too small to stack them shows: the chosen card's, except revenue or RPM with
 * no revenue chart, or impressions or CTR with no history chart, which shows engaged views and
 * leaves the choice saved for when the chart returns.
 */
export function chartShownOf(
  card: ChartCard,
  revenueShown: boolean,
  historyShown = false,
): ChartCard {
  if ((card === 'revenue' || card === 'rpm') && !revenueShown) return 'engagedViews'
  if ((card === 'impressions' || card === 'ctr') && !historyShown) return 'engagedViews'
  return card
}

/** The event a card choosing a chart sends: the metric, and nothing else. */
export function chartMetricChangedEvent(metric: ChartCard): ProductEvent {
  return { name: 'chart_metric_changed', metric }
}
