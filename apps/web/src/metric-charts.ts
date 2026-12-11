import {
  type CardType,
  type ChannelDay,
  type ChannelSummaryAnswer,
  type ChartCard,
  type ChartGrouping,
  type ChartMode,
  chartCards,
  chartGroupings,
  type LayoutCard,
  type RevenueCurrency,
  rpmRevenueOf,
  type VideoFormatFilter,
} from '@creator-analytics/api-types'
import { cardLabels, type RpmOptions } from './cards.ts'
import { groupingsOfferedOf } from './chart-grouping.ts'
import type { HoverCard } from './chart-slider.ts'
import { ctrTextOf, dayCtrOf, daysCarryHistory, historyText, impressionsOf } from './history.ts'
import type { ProductEvent } from './landing.ts'
import { everyMetric, type MetricSet, rpmShownIn } from './metric-set.ts'
import { timeLabelOf } from './retention.ts'
import { axisMoneyTextOf, moneyTextOf, rpmOf } from './revenue.ts'
import {
  axisCountTextOf,
  axisLabelOf,
  type ChartDay,
  type ChartPoint,
  daysCarry,
  daysCarryRevenue,
  netSubscribersOf,
  type SummaryDay,
  seriesNames,
  subscribersGainedOf,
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
    // The subscribers gained card's label (stillstats#294).
    subscribersGained: cardLabels.subscribersGained,
    // The average view duration card's label (stillstats#295).
    averageViewDuration: cardLabels.averageViewDuration,
    impressions: historyText.impressions,
    ctr: historyText.ctr,
    // The Subscribers card's chart, gained less lost by day. Approved by Nick on 2026-12-09
    // (stillstats#294), as its hover card's label too.
    subscribers: 'Net subscribers',
  } satisfies Record<ChartCard, string>,
  // The channel summary's engaged views chart with the toggles on, which draws no views line, as the
  // views chart draws the views (stillstats#293). Approved by Nick on 2026-12-07 (stillstats#246).
  engagedViewsAloneHeading: 'Engaged views',
  // The headings a chart takes in Running total mode in place of its own: the average view duration
  // chart keeps its daily line there, as the summary never works an average view duration out
  // (ADR 0013), and says so (stillstats#295). Drafted for Nick's approval word for word.
  runningTotalHeadings: {
    averageViewDuration: 'Average view duration by day',
  } as Partial<Record<ChartCard, string>>,
  // The RPM and CTR charts' headings in Running total mode with `release_chart_grouping` on, for
  // the grouping in force, as each keeps its own line there (stillstats#382). Approved by Nick on
  // 2026-12-11 (stillstats#382).
  runningTotalRateHeadings: {
    rpm: {
      day: 'RPM by day',
      week: 'RPM by week',
      month: 'RPM by month',
      quarter: 'RPM by quarter',
    },
    ctr: {
      day: 'Impressions click-through rate by day',
      week: 'Impressions click-through rate by week',
      month: 'Impressions click-through rate by month',
      quarter: 'Impressions click-through rate by quarter',
    },
  } satisfies Record<RateOfSumsChart, Record<ChartGrouping, string>>,
  modes: { daily: 'Daily', aggregate: 'Running total' } satisfies Record<ChartMode, string>,
  modesLabel: 'Show numbers as',
  runningTotalNote:
    'The running total adds the daily numbers, so its last point can differ from the totals above.',
  hoverLabels: {
    watchTime: 'Watch hours',
    revenue: 'Estimated revenue',
    rpm: 'RPM',
    subscribersGained: cardLabels.subscribersGained,
    netSubscribers: 'Net subscribers',
    averageViewDuration: cardLabels.averageViewDuration,
  },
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
 * The charts of a rate the product works out from a day's or a period's sums: with
 * `release_chart_grouping` on (`ownRates`), each draws its points' own rate in Running total mode,
 * as daily, since a running total adds sums only (stillstats#382). The average view duration chart,
 * YouTube's own ratio, keeps its own line whatever the flag (stillstats#295).
 */
const rateOfSumsCharts = ['rpm', 'ctr'] as const satisfies readonly ChartCard[]
type RateOfSumsChart = (typeof rateOfSumsCharts)[number]

export function isRateOfSumsChart(card: ChartCard): card is RateOfSumsChart {
  return (rateOfSumsCharts as readonly ChartCard[]).includes(card)
}

/** A chart heading's options: the grouping in force, and whether the rates keep their own line. */
export interface HeadingOptions {
  grouping: ChartGrouping
  ownRates: boolean
}

/**
 * A chart's own heading on a screen in a mode, over its heading toggle's (`chartHeadingsOf`): in
 * Running total mode, the average view duration chart, which keeps its daily line, is headed
 * "Average view duration by day" (stillstats#295), and with `ownRates` the RPM and CTR charts,
 * which keep theirs, are headed for the grouping in force, such as "RPM by week" (stillstats#382);
 * every other chart, and every chart daily, keeps the heading its toggle has.
 */
export function chartHeadingOf(
  card: ChartCard,
  mode: ChartMode,
  summaryCharts: boolean,
  { grouping, ownRates }: HeadingOptions = { grouping: 'day', ownRates: false },
): string {
  if (mode === 'aggregate' && ownRates && isRateOfSumsChart(card))
    return metricChartsText.runningTotalRateHeadings[card][grouping]
  const runningTotal =
    mode === 'aggregate' ? metricChartsText.runningTotalHeadings[card] : undefined
  return runningTotal ?? chartHeadingsOf(summaryCharts)[card]
}

/**
 * The charts the cards show and a press of a card. With `release_chart_toggles` off, on a screen
 * too small to stack the charts, the one chart that shows, which a press replaces; with it on
 * (stillstats#290), the set shown, which a press toggles the card's chart in or out of, except the
 * `fallback`, whose toggles show pressed and unavailable and which a press leaves as it is
 * (stillstats#351).
 */
export interface ChartCardChoice {
  shown: readonly ChartCard[]
  choose(card: ChartCard): void
  /**
   * The charts the days draw: only their cards choose. With `release_chart_toggles` on, in the
   * order of the screen's charts, its cards' order (stillstats#394), which the toggle row lists.
   */
  charts: ChartCard[]
  /**
   * With `release_chart_toggles` on, the default shown in place of a choice this screen cannot
   * draw (`chartFallbackOf`); none with the flag off.
   */
  fallback?: ChartCard | undefined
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
  /**
   * The points the RPM and CTR charts draw where they differ from `points`: in Running total mode
   * with `ownRates`, each point's own figures before the running total, as daily (stillstats#382).
   * Absent: they draw `points`.
   */
  ratePoints?: ChartPoint[]
  engagedViews: EngagedViewsLines
  /**
   * Engaged views alone, the channel summary's engaged views chart with the toggles on, which draws
   * no views line and so scales to the highest engaged views day (stillstats#293).
   */
  engagedViewsOnly: MetricLine
  /** The views chart's line (stillstats#293). */
  views: MetricLine
  /** The subscribers gained chart's line, or null when the days carry none (stillstats#294). */
  subscribersGained: MetricLine | null
  /**
   * The net subscribers chart's line, the Subscribers card's chart, below zero on a losing day, or
   * null when the days carry no net subscribers (stillstats#294).
   */
  subscribers: MetricLine | null
  /**
   * The average view duration chart's line, in seconds, each day's own figure in both modes, or null
   * unless every drawn day carries one (stillstats#295).
   */
  averageViewDuration: MetricLine | null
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

/**
 * The summary's days with each day's net subscribers, gained less lost, which the net subscribers
 * chart draws (stillstats#294): with every format, the day's own; with a format chosen, the whole
 * channel's on the same day (`everyFormatSubscribers`), never the format's own, since YouTube ties
 * almost no unsubscribes to a format, and zero on a day those days lack. The days stay as they are,
 * so the chart does not draw, when they carry no subscribers, as in an answer from before them, or
 * with a format chosen and no whole channel's days, as when their read was refused.
 */
export function withNetSubscribersOf(
  days: ChannelDay[],
  everyFormatSubscribers: ChannelSummaryAnswer['everyFormatSubscribers'],
  format: VideoFormatFilter,
): SummaryDay[] {
  const netOf = ({ subscribersGained = 0, subscribersLost = 0 }: Partial<ChannelDay>) =>
    subscribersGained - subscribersLost
  if (!days.every((day) => day.subscribersGained !== undefined)) return days
  if (format === 'all') return days.map((day) => ({ ...day, netSubscribers: netOf(day) }))
  if (!everyFormatSubscribers) return days
  const everyFormatOf = new Map(everyFormatSubscribers.map((entry) => [entry.day, entry]))
  return days.map((day) => ({ ...day, netSubscribers: netOf(everyFormatOf.get(day.day) ?? {}) }))
}

/**
 * A day's average view duration in seconds, YouTube's own (stillstats#288), or null for a day that
 * carries none: a video's, or a day of an answer from before the field. A running total day carries
 * its own day's, as the running total adds only its sums (`runningTotalOf`).
 */
export function averageViewDurationOf(day: ChartDay): number | null {
  return 'averageViewDuration' in day ? (day.averageViewDuration ?? null) : null
}

/** Whether every day carries its average view duration (stillstats#295). */
function daysCarryAverageViewDuration(days: ChartDay[]): boolean {
  return days.length > 0 && days.every((day) => averageViewDurationOf(day) !== null)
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

/** The stacked charts' options: the RPM switch, and whether the rates keep their own line. */
type MetricChartsOptions = RpmOptions & {
  /**
   * Whether the RPM and CTR charts draw each point's own rate in Running total mode, as daily, in
   * place of the rate to date (`release_chart_grouping`, stillstats#382). Off when absent.
   */
  ownRates?: boolean
}

/**
 * Engaged views and views, watch hours, estimated revenue and RPM, and impressions and CTR over
 * the window's days in one mode, each on its own scale and every one over the same days, or null
 * with no day. The API puts revenue on the days exactly when the revenue part answered, so the
 * revenue and RPM charts are there only then, and the history on the days a paid channel's history
 * holds, so the impressions and CTR charts are there only then. The RPM scale follows the RPM
 * switch (`adsAndPremiumOnly`), off by default. In Running total mode the RPM and CTR charts draw
 * the rate to date, or with `ownRates` each point's own rate (`ratePoints`, stillstats#382).
 */
export function metricChartsOf(
  days: ChartDay[],
  mode: ChartMode,
  { adsAndPremiumOnly = false, ownRates = false }: MetricChartsOptions = {},
): MetricLines | null {
  const views = viewsChartOf(days, mode)
  if (!views) return null
  const drawn = views.points.map(({ day }) => day)
  const drawsOwnRates = ownRates && mode === 'aggregate'
  const rateDays = drawsOwnRates ? days : drawn
  const earning = daysCarryRevenue(drawn)
  const held = daysCarryHistory(drawn)
  const present = (values: (number | null)[]) =>
    values.filter((value): value is number => value !== null)
  return {
    points: views.points,
    ...(drawsOwnRates ? { ratePoints: days.map((day) => ({ day })) } : {}),
    engagedViews: { top: views.top },
    engagedViewsOnly: lineOf(drawn.map(({ engagedViews }) => engagedViews)),
    views: lineOf(drawn.map(({ views }) => views)),
    subscribersGained: daysCarry(drawn, 'subscribersGained')
      ? lineOf(present(drawn.map(subscribersGainedOf)))
      : null,
    subscribers: daysCarry(drawn, 'netSubscribers')
      ? lineOf(present(drawn.map(netSubscribersOf)))
      : null,
    averageViewDuration: daysCarryAverageViewDuration(drawn)
      ? lineOf(present(drawn.map(averageViewDurationOf)))
      : null,
    watchTime: lineOf(drawn.map(({ estimatedMinutesWatched }) => estimatedMinutesWatched)),
    revenue: earning ? lineOf(drawn.map(revenueOf)) : null,
    rpm: earning ? lineOf(present(rateDays.map((day) => dayRpmOf(day, adsAndPremiumOnly)))) : null,
    impressions: held ? lineOf(present(drawn.map(impressionsOf))) : null,
    ctr: held ? lineOf(present(rateDays.map(dayCtrOf))) : null,
  }
}

/** A line's scale wide enough for `earlier` too, or `own` as it is with no earlier line. */
function widerOf<Line extends MetricLine | null>(own: Line, earlier: MetricLine | null): Line {
  if (own === null || earlier === null) return own
  return lineOf([own.top, own.bottom ?? 0, earlier.top, earlier.bottom ?? 0]) as Line
}

/**
 * The charts' lines with each scale wide enough for the earlier range's line on the same chart
 * (stillstats#281), so neither line is drawn past an edge: its top the highest of both, its bottom
 * the lowest. A chart is drawn exactly when the chosen range's days draw it, so a line the earlier
 * days lack, such as revenue on a refused earlier revenue read, leaves the scale as it is.
 */
export function withEarlierScalesOf(charts: MetricLines, earlier: MetricLines | null): MetricLines {
  if (!earlier) return charts
  return {
    ...charts,
    engagedViews: { top: Math.max(charts.engagedViews.top, earlier.engagedViews.top) },
    engagedViewsOnly: widerOf(charts.engagedViewsOnly, earlier.engagedViewsOnly),
    views: widerOf(charts.views, earlier.views),
    subscribersGained: widerOf(charts.subscribersGained, earlier.subscribersGained),
    subscribers: widerOf(charts.subscribers, earlier.subscribers),
    averageViewDuration: widerOf(charts.averageViewDuration, earlier.averageViewDuration),
    watchTime: widerOf(charts.watchTime, earlier.watchTime),
    revenue: widerOf(charts.revenue, earlier.revenue),
    rpm: widerOf(charts.rpm, earlier.rpm),
    impressions: widerOf(charts.impressions, earlier.impressions),
    ctr: widerOf(charts.ctr, earlier.ctr),
  }
}

/**
 * A hover card with the earlier line's figure at its point after its own (stillstats#281): the
 * line's name, "Previous 28 days", and the first figure of the chart's own card at the earlier
 * point, or the name alone where the earlier point has none, as on a day the stored history does
 * not hold.
 */
export function withEarlierHoverOf(card: HoverCard, earlier: HoverCard, name: string): HoverCard {
  return {
    ...card,
    values: [...card.values, { label: name, value: earlier.values[0]?.value ?? '' }],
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
 * lowest day when one is below zero, as the net subscribers chart's on a losing day. The average
 * view duration chart's are in minutes and seconds, as its card is, from "0:00" (stillstats#295).
 * The revenue, RPM, subscribers gained, net subscribers and average view duration charts' are null
 * when they do not show. The hover cards and the tables keep the full numbers.
 */
export function scaleLabelsOf(
  charts: MetricLines,
  currency: RevenueCurrency | undefined,
  locale?: string,
): {
  engagedViews: ScaleLabels
  engagedViewsOnly: ScaleLabels
  views: ScaleLabels
  subscribersGained: ScaleLabels | null
  subscribers: ScaleLabels | null
  averageViewDuration: ScaleLabels | null
  watchTime: ScaleLabels
  revenue: ScaleLabels | null
  rpm: ScaleLabels | null
  impressions: ScaleLabels | null
  ctr: ScaleLabels | null
} {
  const { engagedViews, engagedViewsOnly, views, watchTime, revenue, rpm, impressions, ctr } =
    charts
  const zero = axisCountTextOf(0, locale)
  const countLabelsOf = (line: MetricLine | null): ScaleLabels | null =>
    line && {
      top: axisCountTextOf(line.top, locale),
      bottom: line.bottom === undefined ? zero : axisCountTextOf(line.bottom, locale),
    }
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
    subscribersGained: countLabelsOf(charts.subscribersGained),
    subscribers: countLabelsOf(charts.subscribers),
    averageViewDuration: charts.averageViewDuration && {
      top: timeLabelOf(charts.averageViewDuration.top, locale),
      bottom: timeLabelOf(0, locale),
    },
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

/** The subscribers gained chart's hover card at a day as the chart draws it (stillstats#294). */
export function subscribersGainedHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.subscribersGained,
        value: (subscribersGainedOf(day) ?? 0).toLocaleString(locale),
      },
    ],
  }
}

/**
 * The net subscribers chart's hover card at a day as the chart draws it (stillstats#294): the
 * locale's minus sign on a losing day, and no plus sign on a gaining one.
 */
export function netSubscribersHoverOf(day: ChartDay, locale?: string): HoverCard {
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.netSubscribers,
        value: (netSubscribersOf(day) ?? 0).toLocaleString(locale),
      },
    ],
  }
}

/**
 * The average view duration chart's hover card at a day (stillstats#295): the day's own figure as
 * YouTube returned it, in minutes and seconds as the card shows it, in both modes, or the label with
 * no value on a day that carries none.
 */
export function averageViewDurationHoverOf(day: ChartDay, locale?: string): HoverCard {
  const seconds = averageViewDurationOf(day)
  return {
    title: axisLabelOf(day, locale),
    values: [
      {
        label: metricChartsText.hoverLabels.averageViewDuration,
        value: seconds === null ? '' : timeLabelOf(seconds, locale),
      },
    ],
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

/**
 * Whether each chart's metric is in the metric set: RPM needs revenue and engaged views both. The
 * net subscribers chart, whose Subscribers card declares no metric, needs that card in the layout
 * (`subscribersCard`, stillstats#294).
 */
function chartsInSetOf(metrics: MetricSet, subscribersCard: boolean): Record<ChartCard, boolean> {
  return {
    engagedViews: metrics.has('engagedViews'),
    watchTime: metrics.has('watchTime'),
    revenue: metrics.has('revenue'),
    rpm: rpmShownIn(metrics),
    views: metrics.has('views'),
    subscribersGained: metrics.has('subscribersGained'),
    averageViewDuration: metrics.has('averageViewDuration'),
    impressions: metrics.has('impressions'),
    ctr: metrics.has('ctr'),
    subscribers: subscribersCard,
  }
}

/**
 * Whether the days carry each chart's numbers: the revenue and RPM charts only when they carry
 * revenue, the impressions and CTR charts only when they carry the stored history, and the
 * subscribers gained and net subscribers charts only when they carry those (stillstats#294), and
 * the average view duration chart only when each day carries its own (stillstats#295).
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
    subscribersGained: daysCarry(days, 'subscribersGained'),
    averageViewDuration: daysCarryAverageViewDuration(days),
    impressions: held,
    ctr: held,
    subscribers: daysCarry(days, 'netSubscribers'),
  }
}

/**
 * The charts only the channel summary's toggled stack draws (`summaryCharts`): the views chart
 * (stillstats#293), the subscribers gained and net subscribers charts (stillstats#294), and the
 * average view duration chart (stillstats#295).
 */
const summaryOnlyCharts: readonly ChartCard[] = [
  'views',
  'subscribersGained',
  'averageViewDuration',
  'subscribers',
]

/**
 * The charts that draw by day alone (stillstats#295): the average view duration chart, as a
 * period's average view duration is no sum of its days, and working one out from Google's daily
 * ratios gives a figure YouTube never reported (ADR 0013).
 */
const dayOnlyCharts: readonly ChartCard[] = ['averageViewDuration']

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
 * chart instead. So do the subscribers gained chart, after the views chart, and the net subscribers
 * chart, last, which needs the Subscribers card in the layout (`subscribersCard`) and the days'
 * net subscribers (stillstats#294). So does the average view duration chart, after the subscribers
 * gained chart, which needs every day's own figure and draws only under the Day grouping
 * (`grouping`, the grouping in force, Day by default; stillstats#295).
 */
export function chartsDrawnOf(
  days: ChartDay[],
  metrics: MetricSet = everyMetric,
  summaryCharts = false,
  subscribersCard = false,
  grouping: ChartGrouping = 'day',
): ChartCard[] {
  if (days.length === 0) return []
  const inSet = chartsInSetOf(metrics, subscribersCard)
  const onDays = chartsOnDaysOf(days)
  // The fixed chart order: with the toggles on, `useChartToggles` puts them in the order of the
  // screen's cards (stillstats#394).
  return chartCards.filter(
    (card) =>
      inSet[card] &&
      onDays[card] &&
      (summaryCharts || !summaryOnlyCharts.includes(card)) &&
      (grouping === 'day' || !dayOnlyCharts.includes(card)),
  )
}

/**
 * The charts each card type's place in a layout holds (stillstats#394): its own metric's chart, the
 * revenue card's revenue chart with RPM right after it, the Subscribers card's net subscribers
 * chart, and none for a card that draws no chart.
 */
const cardCharts: Record<CardType, readonly ChartCard[]> = {
  engagedViews: ['engagedViews'],
  watchTime: ['watchTime'],
  revenue: ['revenue', 'rpm'],
  views: ['views'],
  subscribersGained: ['subscribersGained'],
  averageViewDuration: ['averageViewDuration'],
  impressions: ['impressions'],
  ctr: ['ctr'],
  subscribers: ['subscribers'],
  getMoreViews: [],
  charts: [],
  numbersTable: [],
}

/**
 * With `release_chart_toggles` on, the channel summary's charts in the order of its layout's cards
 * (stillstats#394): each chart at its card's place, the first card of its type when the layout
 * holds two, then every chart whose card the layout does not hold, in the fixed chart order. Such a
 * chart never draws on the summary, but the list holds all of them, so it still reads as the
 * summary's charts (`MetricChartsPlaceholder` tells them from a video's detail screen's by the views
 * chart). What is stored stays in the fixed chart order: this is the order the charts show in.
 */
export function chartOrderOf(cards: readonly LayoutCard[]): ChartCard[] {
  const placed = [...new Set(cards.flatMap(({ type }) => cardCharts[type]))]
  return [...placed, ...chartCards.filter((card) => !placed.includes(card))]
}

/**
 * The groupings the charts offer over `days` with `release_chart_grouping` on: those the range holds
 * two periods of (`groupingsOfferedOf`), less each one under which no chart draws while Day draws
 * one, as when the average view duration chart is the only chart in the set (stillstats#295). Such
 * a grouping would empty the charts card, its "Group by" control with it, and leave no way back to
 * Day.
 */
export function chartGroupingsOfferedOf(
  days: ChartDay[],
  metrics: MetricSet,
  summaryCharts: boolean,
  subscribersCard: boolean,
): ChartGrouping[] {
  const drawnBy = (grouping: ChartGrouping) =>
    chartsDrawnOf(days, metrics, summaryCharts, subscribersCard, grouping).length > 0
  const byDay = drawnBy('day')
  return groupingsOfferedOf(days.length).filter((grouping) => !byDay || drawnBy(grouping))
}

/**
 * With `release_chart_toggles` and `release_chart_grouping` on, the groupings the page expects the
 * charts to offer before the answer lands, so the placeholder holds the grouping in force and the
 * "Group by" control's place (stillstats#357): those a range of `dayCount` days holds two periods of
 * (`groupingsOfferedOf`), every grouping for Lifetime (`null`), whose days come with the answer, less
 * each one under which no expected chart draws while Day draws one, as `chartGroupingsOfferedOf`
 * narrows them over the charts expected (`chartsExpectedOf`) in place of the charts drawn.
 */
export function chartGroupingsExpectedOf(
  dayCount: number | null,
  metrics: MetricSet,
  revenueConsented: boolean,
  charts: readonly ChartCard[] = chartCards,
  subscribersCard = false,
): ChartGrouping[] {
  const expectedBy = (grouping: ChartGrouping) =>
    chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard, grouping).length > 0
  const byDay = expectedBy('day')
  const offered = dayCount === null ? [...chartGroupings] : groupingsOfferedOf(dayCount)
  return offered.filter((grouping) => !byDay || expectedBy(grouping))
}

/**
 * With `release_chart_toggles` on (stillstats#290), the charts that show: the chosen charts that
 * draw (`drawn`), in `drawn`'s order, the order of the screen's cards (stillstats#394), whatever the
 * press order. The empty set, every chart turned off, is a choice of its own and shows none, the
 * charts card's empty state (stillstats#291). When none of a choice that is not empty draws (a
 * choice of charts this channel or screen cannot draw), or with no choice, the layout's default:
 * the first chart it draws in its cards' order, engaged views in Everything, revenue in Revenue
 * only and in any layout that starts with the revenue card, or none when nothing draws.
 */
export function chartsShownOf(
  choice: readonly ChartCard[] | undefined,
  drawn: readonly ChartCard[],
): ChartCard[] {
  if (choice?.length === 0) return []
  const shown = drawn.filter((card) => choice?.includes(card))
  if (shown.length > 0) return shown
  const [first] = drawn
  return first ? [first] : []
}

/**
 * With `release_chart_toggles` on, the screen's fallback (stillstats#351): the default
 * `chartsShownOf` shows in place of a choice that is not empty and of which nothing draws, the
 * first chart drawn in the screen's cards' order (stillstats#394). None with no choice, whose
 * default stays a live toggle, for the empty set, when a chosen chart draws, or when nothing draws.
 */
export function chartFallbackOf(
  choice: readonly ChartCard[] | undefined,
  drawn: readonly ChartCard[],
): ChartCard | undefined {
  if (choice === undefined || choice.length === 0) return undefined
  return choice.some((card) => drawn.includes(card)) ? undefined : drawn[0]
}

/**
 * With `release_chart_toggles` on (stillstats#290), the chart choice a press on `card` saves: the
 * saved choice with `card` added, or taken out when it shows, in the fixed chart order whatever
 * order the screen shows the charts in (stillstats#394). With nothing saved, the charts shown, the
 * default, stand in for the choice. A press turns only its own chart on or off: the channel summary and a video's detail screen share the choice, so a
 * chart one screen cannot draw stays chosen for the other, and the default shown in place of a
 * choice this screen cannot draw is not saved beside it (stillstats#342). A press on that default,
 * the screen's fallback (`chartFallbackOf`), no longer reaches here: `useChartToggles` drops it
 * (stillstats#351). The result is the empty set only when the press takes out the last chosen chart
 * (stillstats#291).
 */
export function chartChoiceToggledOf(
  card: ChartCard,
  choice: readonly ChartCard[] | undefined,
  drawn: readonly ChartCard[],
): ChartCard[] {
  const shown = chartsShownOf(choice, drawn)
  const on = !shown.includes(card)
  const chosen = choice ?? shown
  return chartCards.filter((chart) => (chart === card ? on : chosen.includes(chart)))
}

/** The event a card toggling its chart sends (stillstats#290): the metric, and whether it is on. */
export function chartToggledEvent(metric: ChartCard, on: boolean): ProductEvent {
  return { name: 'chart_toggled', metric, on }
}

/**
 * With `release_chart_toggles` on, the charts the page expects to draw before the answer lands, in
 * the order of the screen's `charts`, its cards' order (stillstats#394), whose toggles the placeholder's row holds the places of (stillstats#291):
 * the charts whose metric is in the metric set, the revenue and RPM charts only on a channel with
 * revenue consent (`revenueConsented`), as no answer without it carries revenue, and the charts that
 * draw by day alone (`dayOnlyCharts`) only under the Day grouping (`grouping`, the grouping the page
 * expects to be in force, Day by default; stillstats#357), as `chartsDrawnOf` draws them. The
 * revenue consent and the grouping are what the placeholder can know; the answer decides whether
 * the revenue, RPM, impressions and CTR charts draw, so their places hold whatever lands, as the
 * cards' placeholder holds the revenue and history cards' places (stillstats#133). Only the
 * screen's own `charts` count, every chart by default, and a video's detail screen's `detailCharts`
 * there (stillstats#292). With none, the placeholder holds no charts place at all, as no chart
 * lands (stillstats#333). The net subscribers chart counts with the Subscribers card in the layout
 * (`subscribersCard`, stillstats#294), whatever the answer.
 */
export function chartsExpectedOf(
  metrics: MetricSet,
  revenueConsented: boolean,
  charts: readonly ChartCard[] = chartCards,
  subscribersCard = false,
  grouping: ChartGrouping = 'day',
): ChartCard[] {
  const inSet = chartsInSetOf(metrics, subscribersCard)
  const earning = (card: ChartCard) => card === 'revenue' || card === 'rpm'
  return charts.filter(
    (card) =>
      inSet[card] &&
      (revenueConsented || !earning(card)) &&
      (grouping === 'day' || !dayOnlyCharts.includes(card)),
  )
}

/**
 * With `release_chart_toggles` on (stillstats#290), the charts whose places the placeholder holds
 * before the answer lands under `grouping` (stillstats#357): `chartsShownOf` over the charts the
 * page expects to draw (`chartsExpectedOf`), one rule for the placeholder and the landed charts. So
 * a choice of charts the screen never draws, or draws by day alone under another grouping, holds its
 * default's place, and the saved empty set none (stillstats#291).
 */
export function chartsHeldOf(
  choice: readonly ChartCard[] | undefined,
  metrics: MetricSet,
  revenueConsented: boolean,
  charts: readonly ChartCard[] = chartCards,
  subscribersCard = false,
  grouping: ChartGrouping = 'day',
): ChartCard[] {
  return chartsShownOf(
    choice,
    chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard, grouping),
  )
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
