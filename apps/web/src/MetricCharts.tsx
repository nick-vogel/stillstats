import type {
  ChartCard,
  ChartGrouping,
  ChartMode,
  RevenueCurrency,
  SummaryUpload,
} from '@creator-analytics/api-types'
import { Fragment, type ReactNode, useMemo } from 'react'
import { everyFormatText } from './audience.ts'
import { ChartGroupings, ChartModes, useChartGrouping, useChartMode } from './ChartModes.tsx'
import { ChartToggles } from './ChartToggles.tsx'
import { type ChartCursorGroup, CursorPlot, useChartCursor } from './CursorPlot.tsx'
import { otherSourcesHeading, sectionNoteOf } from './card-notes.ts'
import type { EarlierLine } from './channel-summary.ts'
import {
  axisNameOf,
  chartGroupingText,
  earlierPointsOf,
  groupingsOfferedOf,
  type Period,
  periodHoverOf,
  periodsOf,
} from './chart-grouping.ts'
import type { HoverCard } from './chart-slider.ts'
import { historyStartIndexOf, historyText } from './history.ts'
import {
  averageViewDurationHoverOf,
  type ChartCardChoice,
  chartHeadingOf,
  chartHeadingsOf,
  chartModesShownOf,
  chartsDrawnOf,
  ctrHoverOf,
  engagedViewsHoverOf,
  type HeadingOptions,
  impressionsHoverOf,
  isRateOfSumsChart,
  type MetricLines,
  metricChartsOf,
  metricChartsText,
  netSubscribersHoverOf,
  revenueHoverOf,
  rpmHoverOf,
  scaleLabelsOf,
  subscribersGainedHoverOf,
  viewsHoverOf,
  watchHoursHoverOf,
  withEarlierHoverOf,
  withEarlierScalesOf,
} from './metric-charts.ts'
import {
  engagedViewsAloneSeries,
  type MetricSeries,
  metricPlotDefinitionOf,
  rpmSeriesOf,
  stackedSeries,
  yDomainOf,
  zeroPlaceOf,
} from './metric-plot.ts'
import { NumbersTable } from './NumbersTable.tsx'
import {
  defaultViewsSort,
  isHistoryColumn,
  type ViewsTotal,
  viewsTableOf,
} from './numbers-table.ts'
import { metricSetOf, rpmAdsAndPremiumOnlyOf, usePreferences } from './preferences.ts'
import { revenueText } from './revenue.ts'
import type { Navigate, Route } from './route.ts'
import { SectionHeading } from './SectionHeading.tsx'
import {
  HistoryStartLine,
  UploadDayLines,
  UploadMarkers,
  useUploadDayPlaces,
} from './UploadMarkers.tsx'
import { placeOf } from './upload-markers.ts'
import {
  type ChartDay,
  type ChartPoint,
  dayAfterPublishOf,
  daysCarryRevenue,
  seriesNames,
  viewsCardOf,
} from './views-chart.ts'

export { useChartChoice } from './chart-choice.ts'

const text = {
  ...metricChartsText,
  dateColumn: 'Date',
  dayColumn: 'Day',
  // The numbers table's total row is approved word for word in creator-analytics#67, its caption
  // by Nick on 2026-10-10 for the creator-analytics#64 PR, and its captions under a grouping in
  // stillstats#249.
  tableCaptions: chartGroupingText.tableCaptions,
  totalRow: 'Total',
  // Approved word for word in creator-analytics#76. Change it only with Nick.
  watchHoursColumn: 'Watch hours',
  // Approved word for word in creator-analytics#78. Change them only with Nick.
  revenueColumns: {
    estimatedRevenue: 'Estimated revenue',
    estimatedAdRevenue: 'Ads',
    estimatedRedPartnerRevenue: 'YouTube Premium',
    otherSources: 'Other sources',
  },
  // The glossary term, approved as the column's heading in creator-analytics#244. Change it only
  // with Nick.
  rpmColumn: 'RPM',
  impressionsColumn: historyText.impressions,
  ctrColumn: historyText.ctrColumn,
}

/** One stacked chart: its heading, what it draws, and its hover card. */
interface Plot {
  card: ChartCard
  heading: string
  /** Whether the engaged views and views legend shows under the heading. */
  legend: boolean
  topText: string
  /** The number at the bottom edge: zero, or the lowest day when one is below zero. */
  bottomText: string
  series: MetricSeries[]
  /** The y domain, from the numbers at the bottom and top edges the scale labels read. */
  domain: [number, number]
  cardOf: (day: ChartDay) => HoverCard
  /**
   * A note under the heading, the net subscribers chart's, that it counts every format; or, with
   * `noteInHeading`, in the heading's toggletip (stillstats#482).
   */
  note?: string
  /** Whether the heading's info button holds `note` in place of the line under the heading. */
  noteInHeading?: boolean
  /** Whether the plot draws a line at zero: the net subscribers chart's alone (stillstats#294). */
  zeroLine?: boolean
}

/**
 * The plots of the charts' lines. The revenue chart is in the currency its amounts are in, and the
 * RPM chart, which shows exactly when it does, after it in the same currency, its line and hover
 * card following the RPM switch (`adsAndPremiumOnly`). The impressions and CTR charts come last,
 * exactly when the days carry the stored history. With `summaryCharts` (stillstats#293), the views
 * chart sits after RPM, and the engaged views chart draws engaged views alone: no views line, no
 * legend, its own scale and hover card, and its heading "Engaged views". With `summaryCharts` too,
 * exactly when the days carry them (stillstats#294), the subscribers gained chart after the views
 * chart, and the net subscribers chart last, with a line at zero and, with `netEveryFormat`, the
 * note that it counts every format, under its heading, or with `everyFormatNoteInHeading` in its
 * heading's toggletip (stillstats#482). With `summaryCharts` too, exactly when every day carries it
 * (stillstats#295), the average view duration chart after the subscribers gained chart, in minutes
 * and seconds, headed in its `mode` for the grouping in force (`chartHeadingOf`), such as "by day"
 * in Running total mode, as its line stays each point's own. With the `headingOptions`' own rates
 * (stillstats#382), the RPM and CTR charts are headed in Running total mode for their grouping too,
 * as their lines stay each point's own.
 */
function plotsOf(
  charts: MetricLines,
  currency: RevenueCurrency | undefined,
  adsAndPremiumOnly: boolean,
  summaryCharts: boolean,
  netEveryFormat: boolean,
  mode: ChartMode,
  headingOptions: HeadingOptions,
  everyFormatNoteInHeading: boolean,
): Plot[] {
  const { engagedViews, engagedViewsOnly, views, watchTime, revenue, rpm, impressions, ctr } =
    charts
  const labels = scaleLabelsOf(charts, currency)
  const headings = chartHeadingsOf(summaryCharts)
  const plots: Plot[] = [
    summaryCharts
      ? {
          card: 'engagedViews',
          heading: headings.engagedViews,
          legend: false,
          topText: labels.engagedViewsOnly.top,
          bottomText: labels.engagedViewsOnly.bottom,
          series: engagedViewsAloneSeries,
          domain: yDomainOf(engagedViewsOnly.top),
          cardOf: engagedViewsHoverOf,
        }
      : {
          card: 'engagedViews',
          heading: headings.engagedViews,
          legend: true,
          topText: labels.engagedViews.top,
          bottomText: labels.engagedViews.bottom,
          series: stackedSeries.engagedViews,
          domain: yDomainOf(engagedViews.top),
          cardOf: viewsCardOf,
        },
    {
      card: 'watchTime',
      heading: headings.watchTime,
      legend: false,
      topText: labels.watchTime.top,
      bottomText: labels.watchTime.bottom,
      series: stackedSeries.watchTime,
      domain: yDomainOf(watchTime.top, watchTime.bottom),
      cardOf: watchHoursHoverOf,
    },
  ]
  if (revenue && currency && labels.revenue) {
    plots.push({
      card: 'revenue',
      heading: headings.revenue,
      legend: false,
      topText: labels.revenue.top,
      bottomText: labels.revenue.bottom,
      series: stackedSeries.revenue,
      domain: yDomainOf(revenue.top, revenue.bottom),
      cardOf: (day) => revenueHoverOf(day, currency),
    })
    if (rpm && labels.rpm) {
      plots.push({
        card: 'rpm',
        heading: chartHeadingOf('rpm', mode, summaryCharts, headingOptions),
        legend: false,
        topText: labels.rpm.top,
        bottomText: labels.rpm.bottom,
        series: rpmSeriesOf(adsAndPremiumOnly),
        domain: yDomainOf(rpm.top, rpm.bottom),
        cardOf: (day) => rpmHoverOf(day, currency, undefined, { adsAndPremiumOnly }),
      })
    }
  }
  if (summaryCharts) {
    plots.push({
      card: 'views',
      heading: headings.views,
      legend: false,
      topText: labels.views.top,
      bottomText: labels.views.bottom,
      series: stackedSeries.views,
      domain: yDomainOf(views.top),
      cardOf: viewsHoverOf,
    })
    if (charts.subscribersGained && labels.subscribersGained) {
      plots.push({
        card: 'subscribersGained',
        heading: headings.subscribersGained,
        legend: false,
        topText: labels.subscribersGained.top,
        bottomText: labels.subscribersGained.bottom,
        series: stackedSeries.subscribersGained,
        domain: yDomainOf(charts.subscribersGained.top, charts.subscribersGained.bottom),
        cardOf: subscribersGainedHoverOf,
      })
    }
    if (charts.averageViewDuration && labels.averageViewDuration) {
      plots.push({
        card: 'averageViewDuration',
        heading: chartHeadingOf('averageViewDuration', mode, summaryCharts, headingOptions),
        legend: false,
        topText: labels.averageViewDuration.top,
        bottomText: labels.averageViewDuration.bottom,
        series: stackedSeries.averageViewDuration,
        domain: yDomainOf(charts.averageViewDuration.top),
        cardOf: averageViewDurationHoverOf,
      })
    }
  }
  if (impressions && ctr && labels.impressions && labels.ctr) {
    plots.push(
      {
        card: 'impressions',
        heading: headings.impressions,
        legend: false,
        topText: labels.impressions.top,
        bottomText: labels.impressions.bottom,
        series: stackedSeries.impressions,
        domain: yDomainOf(impressions.top),
        cardOf: (day) => impressionsHoverOf(day),
      },
      {
        card: 'ctr',
        heading: chartHeadingOf('ctr', mode, summaryCharts, headingOptions),
        legend: false,
        topText: labels.ctr.top,
        bottomText: labels.ctr.bottom,
        series: stackedSeries.ctr,
        domain: yDomainOf(ctr.top),
        cardOf: (day) => ctrHoverOf(day),
      },
    )
  }
  if (summaryCharts && charts.subscribers && labels.subscribers) {
    plots.push({
      card: 'subscribers',
      heading: headings.subscribers,
      legend: false,
      topText: labels.subscribers.top,
      bottomText: labels.subscribers.bottom,
      series: stackedSeries.subscribers,
      domain: yDomainOf(charts.subscribers.top, charts.subscribers.bottom),
      cardOf: netSubscribersHoverOf,
      zeroLine: true,
      ...(netEveryFormat ? { note: everyFormatText, noteInHeading: everyFormatNoteInHeading } : {}),
    })
  }
  return plots
}

/**
 * The line at zero on the net subscribers chart (stillstats#294), across the plot at zero's place
 * (`zeroPlaceOf`): above the bottom edge when a day is below zero. It is drawn as the history start
 * line is, under the chart and taking no pointer, and stays off the accessibility tree, as the
 * scale labels and the hover card give the numbers.
 */
function ZeroLine({ place }: { place: number }) {
  return (
    <span
      className="zero-line text-muted-foreground"
      aria-hidden="true"
      style={{ top: `${place * 100}%` }}
    />
  )
}

/**
 * A drawn point with the period it stands for, which names it and says how much of it it holds,
 * and with the earlier line on (stillstats#281), the earlier range's point under it.
 */
interface PeriodPoint extends ChartPoint {
  period: Period
  earlier?: ChartDay | undefined
}

/** The drawn points with the periods they stand for, and the earlier points under them. */
function periodPointsOf(
  periods: Period[],
  drawn: ChartPoint[] | undefined,
  earlierDrawn: ChartPoint[] | undefined,
): PeriodPoint[] {
  return (
    drawn?.map((point, index) => {
      const period = periods[index] as Period
      return {
        ...point,
        period,
        partial: period.partial !== null,
        earlier: earlierDrawn?.[index]?.day,
      }
    }) ?? []
  )
}

function MetricPlot({
  plot,
  points,
  earlierName,
  group,
  overlay,
}: {
  plot: Plot
  points: PeriodPoint[]
  /** The earlier line's name, "Previous 28 days", while it draws (stillstats#281), else null. */
  earlierName: string | null
  group: ChartCursorGroup
  /** Drawn in the plot's box under its chart: the upload days' lines, or nothing. */
  overlay?: ReactNode
}) {
  const { heading, series } = plot
  const [bottom, top] = plot.domain
  const { cursor } = group
  const earlier = useMemo(
    () => (earlierName === null ? undefined : points.map((point) => point.earlier)),
    [earlierName, points],
  )
  // The definition's identity is the library's update boundary, so it changes only with its lines.
  const definition = useMemo(
    () =>
      metricPlotDefinitionOf({
        points,
        series,
        earlier,
        domain: [bottom, top],
        cursor,
      }),
    [points, series, earlier, bottom, top, cursor],
  )
  const history = isHistoryColumn(plot.card)
  const cardAt = ({ day, period, earlier: earlierDay }: PeriodPoint) => {
    const card = plot.cardOf(day)
    const withEarlier =
      earlierName !== null && earlierDay
        ? withEarlierHoverOf(card, plot.cardOf(earlierDay), earlierName)
        : card
    return periodHoverOf(withEarlier, period, history)
  }
  return (
    <div className="metric-chart">
      <SectionHeading
        heading={heading}
        note={plot.note && plot.noteInHeading ? sectionNoteOf([plot.note]) : null}
      />
      {plot.note && !plot.noteInHeading && <p className="note">{plot.note}</p>}
      {plot.legend && (
        <ul className="views-chart-legend">
          <li>
            <span className="views-chart-key views-chart-key-engaged" />
            {seriesNames.engagedViews}
          </li>
          <li>
            <span className="views-chart-key views-chart-key-views" />
            {seriesNames.views}
          </li>
        </ul>
      )}
      <div className="chart">
        <span className="chart-label" style={{ top: '0%' }}>
          {plot.topText}
        </span>
        <span className="chart-label" style={{ top: '100%' }}>
          {plot.bottomText}
        </span>
        <CursorPlot
          heading={heading}
          points={points}
          cardOf={cardAt}
          definition={definition}
          group={group}
          overlay={
            <>
              {overlay}
              {plot.zeroLine && <ZeroLine place={zeroPlaceOf(plot.domain)} />}
            </>
          }
        />
      </div>
    </div>
  )
}

/**
 * Engaged views and views, watch hours, estimated revenue and RPM over the window's days, daily or
 * as a running total under one toggle, with the processed note (`note`) under the charts, where one
 * is given (none with `release_summary_rhythm` on, stillstats#385), and their numbers table under
 * them, and the line on other sources under the table when the days carry revenue. The toggle
 * changes the charts only: the numbers table under them stays each point's own numbers in both
 * modes. With `grouped` (`release_chart_grouping`, stillstats#249), "Group by" beside the toggle
 * offers the groupings the range holds two periods of (`groupingsOfferedOf`), hidden when it offers
 * Day alone; the grouping in force is the address's, then the saved preference, then Day, or the
 * largest offered when the range cannot hold that one (`useChartGrouping`). The charts, their axis
 * and the numbers table then read the range's periods (`periodsOf`): a point per period, named
 * for it, the segment into a partial one dashed, its hover card and its table row saying how many
 * of its days it holds, and the upload markers and their day lines sit at the point of the period
 * that holds their publish day, uploads in one period sharing one tile (stillstats#280). With
 * `shown` null, every chart the days have shows, stacked on one x axis, and one cursor shows a card
 * on each; with a set, only its charts show, stacked the same way. With `toggled`
 * (`release_chart_toggles`, stillstats#290), they stack in the order of `shown`, the screen's
 * cards' (stillstats#394), and the section is marked so each chart below the first plots at 6rem at
 * every screen size, where without it only a screen large enough to stack them does; with a
 * `choice` too, the charts part opens with the charts card's heading toggles, one per chart drawn
 * (`ChartToggles`, stillstats#291), and with every chart turned off while the days draw one, it
 * holds its empty state: the toggles, the modes, the line "Choose a card to show its chart" and the
 * processed note, with no plot, axis, upload markers or running total note. With
 * `summaryCharts`, the channel summary's with the flag on (stillstats#293), the views chart draws
 * after RPM and the engaged views chart draws engaged views alone, headed "Engaged views"; the
 * subscribers gained chart after the views chart, and with `subscribersCard`, the net subscribers
 * chart last, from a line at zero, noting with `netSubscribersEveryFormat` that it counts every
 * format (stillstats#294), or with `everyFormatNoteInHeading` (`release_summary_rhythm`,
 * stillstats#482) holding that note in its heading's toggletip, "About these numbers", in place of
 * the line. With `summaryCharts` too, the average view duration chart after the
 * subscribers gained chart, each point's own figure in both modes, a period's its minutes watched
 * over its views (stillstats#391), headed for the grouping in force in Running total mode, such as
 * "Average view duration by day" (stillstats#295). With `ownRates` (`release_chart_grouping`,
 * stillstats#382), the RPM and CTR charts draw each point's own rate in Running total mode, as
 * daily, with their earlier line and hover cards, headed for the grouping in force, such as "RPM
 * by week", since a running total adds sums only; and "Show numbers as" shows only where a chart
 * shown draws differently in Running total mode (`chartModesShownOf`, stillstats#391), so not over
 * the rates alone or the empty state, where the charts draw daily whatever the mode saved, with no
 * running total note. The
 * revenue chart shows only when the days carry
 * revenue and the total names its currency, which its amounts show in, and the RPM chart after it
 * exactly then. The mode is the address's, then the saved preference, then daily (`chartModeOf`).
 * A change saves the preference and writes the address together. The total is YouTube's own over the window, for the table's total row.
 * With `uploads`, the channel summary's, the upload marker row sits right under the axis, whatever
 * the mode and the chart shown, every plot draws a faint line at each upload day's point, and with
 * the charts stacked a second, pointer-only row sits under the first plot, so a wide screen shows the
 * uploads at the top too; a screen that passes none, such as the video detail, draws no row and no
 * line.
 * With no day, it shows the note alone, or nothing with no `note`. It shows only the charts
 * `chartsDrawnOf` draws in the saved metric set (`metricSetOf`, stillstats#124), and the upload
 * markers and upload day lines only with the engaged views chart, which they sit under; with
 * `toggled`, with any chart shown, the markers under the first chart shown and the lines on every
 * chart shown (stillstats#334). With no chart drawn and neither engaged views nor watch time in the
 * set, the two charts every day draws, it shows nothing at all. So Revenue only (stillstats#102)
 * shows the revenue chart, with its mode switch, its note and a numbers table of the date and the
 * revenue, and nothing with no revenue on the days.
 * With a `part`, it shows that part alone, each by the same rules, for the channel summary's grid,
 * where the charts and the numbers table are cards of their own (stillstats#127): `charts`, the
 * modes, the plots, the axis, the upload markers, the running total note and the processed note;
 * `table`, the numbers table and the line on other sources. Without one, as on the video detail,
 * both in one section. With `otherNoteInHeading`, the line on other sources is no line: the other
 * sources heading reads "Other" and holds it in its toggletip, or, with the revenue sources
 * hidden, the "Estimated revenue" heading does (stillstats#383). With `toggled` and a `chartOrder`,
 * the numbers table's value columns follow the screen's cards, as the charts do (stillstats#397).
 */
export function MetricCharts({
  days,
  total,
  route,
  navigate,
  note,
  shown,
  uploads,
  part,
  grouped = false,
  ownRates = false,
  toggled = false,
  summaryCharts = false,
  subscribersCard = false,
  netSubscribersEveryFormat = false,
  choice,
  earlier = null,
  otherNoteInHeading = false,
  everyFormatNoteInHeading = false,
  chartOrder,
}: {
  days: ChartDay[]
  total: ViewsTotal
  route: Route
  navigate: Navigate
  note?: string | null
  /**
   * The charts that show, or null for every chart drawn: with `release_chart_toggles` off, the one
   * chart a screen too small to stack them shows, else null; with it on (stillstats#290), the
   * charts the cards toggled on, in the order they stack in, the screen's cards' (stillstats#394).
   */
  shown: readonly ChartCard[] | null
  /** The window's uploads, which the upload markers show under the axis and the plots' lines mark. */
  uploads?: SummaryUpload[]
  /** The one part to show, the charts or the numbers table, or both without one. */
  part?: 'charts' | 'table'
  /**
   * Whether `release_chart_grouping` is on (stillstats#249): off when absent, as on the video
   * detail, whose charts stay daily.
   */
  grouped?: boolean
  /**
   * Whether the RPM and CTR charts keep each point's own rate in Running total mode
   * (`release_chart_grouping`, stillstats#382), on the channel summary and a video's detail screen:
   * off when absent.
   */
  ownRates?: boolean
  /**
   * Whether `release_chart_toggles` is on (stillstats#290), on the channel summary and a video's
   * detail screen (stillstats#292): off when absent. With it on, each chart below the first plots
   * at 6rem at every screen size (app.css).
   */
  toggled?: boolean
  /**
   * Whether these are the channel summary's charts with `release_chart_toggles` on (stillstats#293):
   * the views chart draws after RPM, and the engaged views chart draws engaged views alone, headed
   * "Engaged views", its heading toggle named the same. Off when absent, as on a video's detail
   * screen, whose engaged views chart keeps its views line with `toggled` on too (stillstats#292).
   */
  summaryCharts?: boolean
  /**
   * With `summaryCharts`, whether the layout holds the Subscribers card, whose net subscribers
   * chart then draws (stillstats#294). Off when absent.
   */
  subscribersCard?: boolean
  /**
   * Whether the days' net subscribers count every format while a format is chosen, so the net
   * subscribers chart notes it (stillstats#294). Off when absent.
   */
  netSubscribersEveryFormat?: boolean
  /**
   * With `toggled`, the screen's chart choice (`useChartToggles`), whose toggles the charts part's
   * heading repeats (stillstats#291); absent where the cards toggle nothing.
   */
  choice?: ChartCardChoice | undefined
  /**
   * The earlier range's line (stillstats#281), which each chart drawn draws under its own where
   * the earlier days would draw that chart too, or null for none: the channel summary's with the
   * chart grouping and its chart layout on and the comparison on. Absent: none, as on a video's
   * detail screen.
   */
  earlier?: EarlierLine | null | undefined
  /**
   * Whether the numbers table's other sources heading reads "Other" and holds the line on other
   * sources in its toggletip, or, with the revenue sources hidden, its "Estimated revenue" heading
   * does, in place of the line under the table (stillstats#383): the channel summary's and a
   * video's detail screen's (stillstats#413) with `release_summary_rhythm` on. Off when absent.
   */
  otherNoteInHeading?: boolean | undefined
  /**
   * Whether the net subscribers chart's heading holds its note that it counts every format in its
   * toggletip, in place of the line under the heading (stillstats#482): the channel summary's with
   * `release_summary_rhythm` on. Off when absent.
   */
  everyFormatNoteInHeading?: boolean | undefined
  /**
   * The screen's charts in the order of its cards (`chartOrderOf`, or a video's detail screen's
   * `detailCharts`), which the numbers table's value columns follow with `toggled`
   * (stillstats#397). Absent, or without `toggled`, the fixed column order.
   */
  chartOrder?: readonly ChartCard[] | undefined
}) {
  const { mode, changeMode } = useChartMode(route, navigate)
  const { saved } = usePreferences()
  const adsAndPremiumOnly = rpmAdsAndPremiumOnlyOf(saved)
  const metrics = metricSetOf(saved)
  const offered = useMemo<ChartGrouping[]>(
    () => (grouped ? groupingsOfferedOf(days.length) : ['day']),
    [grouped, days],
  )
  const { grouping, changeGrouping } = useChartGrouping(route, navigate, offered)
  const drawnOf = (drawnDays: ChartDay[]) =>
    chartsDrawnOf(drawnDays, metrics, summaryCharts, subscribersCard)
  const drawn = drawnOf(days)
  const drawnAndShown = drawn.filter((card) => shown === null || shown.includes(card))
  // While "Show numbers as" hides, the charts draw daily whatever mode is saved, so a saved Running
  // total heads no chart "by week" with no control left to leave it (stillstats#391).
  const modesShown = chartModesShownOf(drawnAndShown, ownRates)
  const chartMode: ChartMode = modesShown ? mode : 'daily'
  // Kept across renders, so each plot's definition changes only with the days, the grouping, the
  // mode or the RPM switch.
  const periods = useMemo(() => periodsOf(days, grouping), [days, grouping])
  const pointDays = useMemo(() => periods.map(({ point }) => point), [periods])
  const earlierCharts = useMemo(
    () =>
      earlier
        ? metricChartsOf(earlierPointsOf(earlier.days, days, grouping), chartMode, {
            adsAndPremiumOnly,
            ownRates,
          })
        : null,
    [earlier, days, grouping, chartMode, adsAndPremiumOnly, ownRates],
  )
  const charts = useMemo(() => {
    const own = metricChartsOf(pointDays, chartMode, { adsAndPremiumOnly, ownRates })
    return own && withEarlierScalesOf(own, earlierCharts)
  }, [pointDays, chartMode, adsAndPremiumOnly, ownRates, earlierCharts])
  const points = useMemo(
    () => periodPointsOf(periods, charts?.points, earlierCharts?.points),
    [charts, periods, earlierCharts],
  )
  const ratePoints = useMemo(
    () =>
      charts?.ratePoints
        ? periodPointsOf(periods, charts.ratePoints, earlierCharts?.ratePoints)
        : points,
    [charts, periods, earlierCharts, points],
  )
  // Each point's x is its index, kept with the charts.
  const xs = useMemo(() => points.map((_, index) => index), [points])
  // One cursor for every chart, created here so a pointer, tap or key on any plot moves them all.
  const group = useChartCursor(xs)
  // A chart draws the earlier line only where the earlier days would draw that chart themselves,
  // so a refused earlier revenue read draws no revenue line at zero (stillstats#281).
  const earlierDrawn = earlier ? drawnOf(earlier.days) : []
  // With the toggles on, the upload markers sit under the first chart shown, whatever chart that
  // is, and their day lines on every chart shown (stillstats#334); without them, under the engaged
  // views chart, so they show with it.
  const uploadsShown = toggled ? drawnAndShown.length > 0 : drawn.includes('engagedViews')
  const shownUploads = uploadsShown ? uploads : undefined
  const dayPlaces = useUploadDayPlaces(shownUploads, periods)
  const historyStart = historyStartIndexOf(pointDays)
  const first = days[0]
  const last = days.at(-1)
  const firstPeriod = periods[0]
  const lastPeriod = periods.at(-1)
  const chartsShown = drawn.length > 0 || metrics.has('engagedViews') || metrics.has('watchTime')
  const tableShown =
    viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
  if (!(part !== 'table' && chartsShown) && !(part !== 'charts' && tableShown)) return null
  const noteLine = note && <p className="note">{note}</p>
  if (!charts || !first || !last || !firstPeriod || !lastPeriod) {
    return part === 'table' ? null : noteLine || null
  }

  const plots = plotsOf(
    charts,
    total.currency,
    adsAndPremiumOnly,
    summaryCharts,
    netSubscribersEveryFormat,
    chartMode,
    { grouping, ownRates },
    everyFormatNoteInHeading,
  ).filter(({ card }) => drawnAndShown.includes(card))
  // With the toggles, the charts stack in the order of `shown`, the screen's cards' order, so the
  // first card with a chart shown gets the first plot and the upload markers (stillstats#394).
  if (toggled && shown !== null) {
    plots.sort((a, b) => shown.indexOf(a.card) - shown.indexOf(b.card))
  }

  const modes = modesShown && <ChartModes mode={mode} onChange={changeMode} />
  const toolbar = (
    <>
      {toggled && choice && (
        <ChartToggles choice={choice} headings={chartHeadingsOf(summaryCharts)} />
      )}
      {offered.length > 1 ? (
        <div className="metric-charts-toolbar">
          {modes}
          <ChartGroupings grouping={grouping} offered={offered} onChange={changeGrouping} />
        </div>
      ) : (
        modes
      )}
    </>
  )
  // Every chart turned off, while the days draw one (stillstats#291): the empty state.
  const empty = toggled && drawn.length > 0 && shown !== null && shown.length === 0
  const chartsPart = empty ? (
    <>
      {toolbar}
      <p className="charts-empty">{text.emptyCharts}</p>
      {noteLine}
    </>
  ) : (
    <>
      {toolbar}
      {plots.map((plot, index) => (
        <Fragment key={plot.card}>
          <MetricPlot
            plot={plot}
            points={isRateOfSumsChart(plot.card) ? ratePoints : points}
            earlierName={earlier && earlierDrawn.includes(plot.card) ? earlier.name : null}
            group={group}
            overlay={
              <>
                {dayPlaces && <UploadDayLines places={dayPlaces} />}
                {historyStart !== null && isHistoryColumn(plot.card) && (
                  <HistoryStartLine
                    place={placeOf(historyStart, points.length)}
                    label={historyText.startMarker}
                  />
                )}
              </>
            }
          />
          {shownUploads && index === 0 && plots.length > 1 && (
            <UploadMarkers
              uploads={shownUploads}
              points={periods}
              route={route}
              navigate={navigate}
              mirror
            />
          )}
        </Fragment>
      ))}
      <div className="metric-charts-axis" aria-hidden="true">
        <span>{axisNameOf(firstPeriod, undefined)}</span>
        {lastPeriod !== firstPeriod && <span>{axisNameOf(lastPeriod, firstPeriod)}</span>}
      </div>
      {shownUploads && (
        <UploadMarkers uploads={shownUploads} points={periods} route={route} navigate={navigate} />
      )}
      {chartMode === 'aggregate' && <p className="note">{text.runningTotalNote}</p>}
      {noteLine}
    </>
  )
  // Where the line on other sources shows with the flag off, and the heading holds it with it on.
  const otherSourcesNoted = metrics.has('revenue') && daysCarryRevenue(days)
  const tablePart = (
    <>
      <NumbersTable
        periods={periods}
        total={total}
        text={{
          caption: text.tableCaptions[grouping],
          headings: {
            day: dayAfterPublishOf(first) === undefined ? text.dateColumn : text.dayColumn,
            engagedViews: seriesNames.engagedViews,
            views: seriesNames.views,
            estimatedMinutesWatched: text.watchHoursColumn,
            ...text.revenueColumns,
            ...(otherNoteInHeading && { otherSources: otherSourcesHeading.label }),
            rpm: text.rpmColumn,
            impressions: text.impressionsColumn,
            ctr: text.ctrColumn,
          },
          otherSourcesNoteInHeading: otherNoteInHeading && otherSourcesNoted,
          total: text.totalRow,
        }}
        order={toggled ? chartOrder : undefined}
      />
      {!otherNoteInHeading && otherSourcesNoted && (
        <p className="note">{revenueText.otherSourcesNote}</p>
      )}
    </>
  )

  return (
    <section
      className={`video-detail-section metric-charts${toggled ? ' metric-charts-toggled' : ''}`}
    >
      {part !== 'table' && chartsShown && chartsPart}
      {part !== 'charts' && tableShown && tablePart}
    </section>
  )
}
