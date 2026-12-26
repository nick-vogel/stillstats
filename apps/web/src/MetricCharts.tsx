import type {
  ChartCard,
  ChartGrouping,
  ChartMode,
  EarlierMatch,
  RevenueCurrency,
  SummaryUpload,
} from '@creator-analytics/api-types'
import { Fragment, type ReactNode, useId, useMemo } from 'react'
import { everyFormatText } from './audience.ts'
import { ChartAxis, useAxisWidth } from './ChartAxis.tsx'
import { ChartGroupings, ChartModes, useChartGrouping, useChartMode } from './ChartModes.tsx'
import { ChartToggles } from './ChartToggles.tsx'
import { type ChartCursorGroup, CursorPlot, useChartCursor } from './CursorPlot.tsx'
import { otherSourcesHeading, sectionNoteOf } from './card-notes.ts'
import type { EarlierLine } from './channel-summary.ts'
import { axisTicksOf, periodDotsFit, placeOf } from './chart-axis.ts'
import { chartGroupingText, groupingsOfferedOf, type Period, periodsOf } from './chart-grouping.ts'
import { chartOptionsButtonOf, chartOptionsText } from './chart-options.ts'
import {
  earlierPeriodsOf,
  type PairedPoint,
  pairedAxisNameOf,
  pairedHoverOf,
  pairedPointsOf,
  pairedSlotsOf,
} from './chart-pairing.ts'
import type { HoverCard } from './chart-slider.ts'
import { historyStartIndexOf, historyText } from './history.ts'
import {
  averageViewDurationHoverOf,
  averageViewedHoverOf,
  type ChartCardChoice,
  chartHeadingOf,
  chartModesShownOf,
  chartsDrawnOf,
  ctrHoverOf,
  type HeadingOptions,
  impressionsHoverOf,
  isRateOfSumsChart,
  keepsOwnLine,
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
  withEarlierScalesOf,
} from './metric-charts.ts'
import {
  engagedViewsEarlierSeries,
  type MetricSeries,
  metricPlotDefinitionOf,
  rpmSeriesOf,
  stackedSeries,
  yDomainOf,
  zeroPlaceOf,
} from './metric-plot.ts'
import { NumbersTable } from './NumbersTable.tsx'
import {
  type AverageColumn,
  defaultViewsSort,
  isHistoryColumn,
  type ViewsTotal,
  viewsTableOf,
} from './numbers-table.ts'
import { OptionsSheet } from './OptionsSheet.tsx'
import { OptionsSheetButton, useOptionsSheet } from './OptionsSheetButton.tsx'
import { metricSetOf, rpmAdsAndPremiumOnlyOf, usePreferences } from './preferences.ts'
import type { Navigate, Route } from './route.ts'
import { SectionHeading } from './SectionHeading.tsx'
import {
  HistoryStartLine,
  UploadDayLines,
  UploadMarkers,
  useUploadDayPlaces,
} from './UploadMarkers.tsx'
import {
  type ChartDay,
  dayAfterPublishOf,
  daysCarryRevenue,
  seriesNames,
  viewsCardOf,
} from './views-chart.ts'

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
  // The cards' own names, for Nick's approval word for word as the columns' headings
  // (stillstats#636, stillstats#591).
  averageColumns: {
    averageViewDuration: metricChartsText.hoverLabels.averageViewDuration,
    averageViewPercentage: metricChartsText.hoverLabels.averageViewPercentage,
  },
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
  /** The series whose earlier lines draw (stillstats#481): every one of `series` when absent. */
  earlierSeries?: MetricSeries[]
  /** The y domain, from the numbers at the bottom and top edges the scale labels read. */
  domain: [number, number]
  cardOf: (day: ChartDay) => HoverCard
  /**
   * A note in the heading's toggletip, the net subscribers chart's, that it counts every format
   * (stillstats#482).
   */
  note?: string
  /** Whether the plot draws a line at zero: the net subscribers chart's alone (stillstats#294). */
  zeroLine?: boolean
}

/**
 * The plots of the charts' lines. The revenue chart is in the currency its amounts are in, and the
 * RPM chart, which shows exactly when it does, after it in the same currency, its line and hover
 * card following the RPM switch (`adsAndPremiumOnly`). The impressions and CTR charts come last,
 * exactly when the days carry the stored history. The engaged views chart draws its views line and
 * legend on every screen, its earlier line engaged views' alone (stillstats#481). With
 * `summaryCharts` (stillstats#293), the views chart sits after RPM. With `summaryCharts` too,
 * exactly when the days carry them (stillstats#294), the subscribers gained chart after the views
 * chart, and the net subscribers chart last, with a line at zero and, with `netEveryFormat`, the
 * note that it counts every format in its heading's toggletip (stillstats#482). With `summaryCharts` too, exactly when every day carries it
 * (stillstats#295), the average view duration chart after the subscribers gained chart, in minutes
 * and seconds, headed in its `mode` for the grouping in force (`chartHeadingOf`), such as "by day"
 * in Running total mode, as its line stays each point's own. The RPM and CTR charts are headed the
 * same way in Running total mode, for the `headingOptions`' grouping, as their lines stay each
 * point's own too.
 */
function plotsOf(
  charts: MetricLines,
  currency: RevenueCurrency | undefined,
  adsAndPremiumOnly: boolean,
  summaryCharts: boolean,
  netEveryFormat: boolean,
  mode: ChartMode,
  headingOptions: HeadingOptions,
): Plot[] {
  const { engagedViews, views, watchTime, revenue, rpm, impressions, ctr } = charts
  const labels = scaleLabelsOf(charts, currency)
  const { headings } = metricChartsText
  const plots: Plot[] = [
    {
      card: 'engagedViews',
      heading: headings.engagedViews,
      legend: true,
      topText: labels.engagedViews.top,
      bottomText: labels.engagedViews.bottom,
      series: stackedSeries.engagedViews,
      earlierSeries: engagedViewsEarlierSeries,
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
        heading: chartHeadingOf('rpm', mode, headingOptions),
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
        heading: chartHeadingOf('averageViewDuration', mode, headingOptions),
        legend: false,
        topText: labels.averageViewDuration.top,
        bottomText: labels.averageViewDuration.bottom,
        series: stackedSeries.averageViewDuration,
        domain: yDomainOf(charts.averageViewDuration.top),
        cardOf: averageViewDurationHoverOf,
      })
    }
    if (charts.averageViewPercentage && labels.averageViewPercentage) {
      plots.push({
        card: 'averageViewPercentage',
        heading: chartHeadingOf('averageViewPercentage', mode, headingOptions),
        legend: false,
        topText: labels.averageViewPercentage.top,
        bottomText: labels.averageViewPercentage.bottom,
        series: stackedSeries.averageViewPercentage,
        domain: yDomainOf(charts.averageViewPercentage.top),
        cardOf: averageViewedHoverOf,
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
        heading: chartHeadingOf('ctr', mode, headingOptions),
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
      ...(netEveryFormat ? { note: everyFormatText } : {}),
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

function MetricPlot({
  plot,
  showDots,
  points,
  earlierName,
  match,
  group,
  overlay,
  headingAction,
}: {
  plot: Plot
  showDots: boolean
  points: PairedPoint[]
  /** The earlier line's name, "Previous 28 days", while it draws (stillstats#281), else null. */
  earlierName: string | null
  /** How the earlier line's days match the chosen ones, none for equal days (stillstats#534). */
  match: EarlierMatch | undefined
  group: ChartCursorGroup
  /** Drawn in the plot's box under its chart: the upload days' lines, or nothing. */
  overlay?: ReactNode
  /**
   * On the heading's row after it: the phone's Chart options button on the first plot
   * (stillstats#572), or nothing.
   */
  headingAction?: ReactNode
}) {
  const { heading, series, earlierSeries } = plot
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
        showDots,
        points,
        series,
        earlierSeries,
        earlier,
        domain: [bottom, top],
        cursor,
      }),
    [points, series, earlierSeries, earlier, bottom, top, cursor, showDots],
  )
  const history = isHistoryColumn(plot.card)
  const cardAt = (point: PairedPoint) =>
    pairedHoverOf(point, plot.cardOf, earlierName, match, history)
  const sectionHeading = (
    <SectionHeading heading={heading} note={plot.note ? sectionNoteOf([plot.note]) : null} />
  )
  return (
    <div className="metric-chart">
      {headingAction ? (
        <div className="metric-chart-heading">
          {sectionHeading}
          {headingAction}
        </div>
      ) : (
        sectionHeading
      )}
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
 * as a running total under one toggle, and their numbers table under them, and the line on other sources under the table when the days carry revenue. The toggle
 * changes the charts only: the numbers table under them stays each point's own numbers in both
 * modes. With `grouped`, the channel summary's (stillstats#249), "Group by" beside the toggle
 * offers the groupings the range holds two periods of (`groupingsOfferedOf`), hidden when it offers
 * Day alone; the grouping in force is the address's, then the saved preference, then Day, or the
 * largest offered when the range cannot hold that one (`useChartGrouping`). The charts, their axis
 * and the numbers table then read the range's periods (`periodsOf`): a point per period, named
 * for it, the segment into a partial one dashed, its hover card and its table row saying how many
 * of its days it holds, and the upload markers and their day lines sit at the point of the period
 * that holds their publish day, uploads in one period sharing one tile (stillstats#280). The
 * charts in `shown` show, at every screen size (stillstats#290), stacked with aligned x axes in the
 * order of `shown`, the screen's cards' (stillstats#394), and one cursor shows a card on each; each
 * chart below the first plots at 6rem (app.css). With a `choice`, the charts part opens with the
 * charts card's heading toggles, one per chart drawn (`ChartToggles`, stillstats#291), and with
 * every chart turned off while the days draw one, it holds its empty state: the toggles and the
 * line "Choose a card to show its chart", with no modes, plot, axis, upload markers or running
 * total note. With
 * `summaryCharts`, the channel summary's (stillstats#293), the views chart draws
 * after RPM, while the engaged views chart keeps its views line (stillstats#481); the
 * subscribers gained chart after the views chart, and with `subscribersCard`, the net subscribers
 * chart last, from a line at zero, noting with `netSubscribersEveryFormat` that it counts every
 * format (stillstats#294) in its heading's toggletip, "About these numbers" (stillstats#482). With `summaryCharts` too, the average view duration chart after the
 * subscribers gained chart, each point's own figure in both modes, a period's its minutes watched
 * over its engaged views (stillstats#589), headed for the grouping in force in Running total mode,
 * such as "Average view duration by day" (stillstats#295). The RPM and CTR charts (stillstats#382) draw
 * each point's own rate in Running total mode, as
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
 * more than one chart shown a second, pointer-only row sits under the first plot, so the uploads
 * show at the top too; a screen that passes none, such as the video detail, draws no row and no
 * line.
 * With no day, it shows nothing. It shows only the charts
 * `chartsDrawnOf` draws in the saved metric set (`metricSetOf`, stillstats#124), and the upload
 * markers and upload day lines with any chart shown, the markers under the first chart shown and the
 * lines on every chart shown (stillstats#334). With no chart drawn and neither engaged views nor watch time in the
 * set, the two charts every day draws, it shows nothing at all. So Revenue only (stillstats#102)
 * shows the revenue chart, with its mode switch, its note and a numbers table of the date and the
 * revenue, and nothing with no revenue on the days.
 * With a `part`, it shows that part alone, each by the same rules, for the channel summary's grid,
 * where the charts and the numbers table are cards of their own (stillstats#127): `charts`, the
 * modes, the plots, the axis, the upload markers and the running total note; `table`, the numbers
 * table. Without one, as on the video detail, both in one section. The line on other sources is no
 * line under the table: the other sources heading reads "Other" and holds it in its toggletip, or,
 * with the revenue sources hidden, the "Estimated revenue" heading does (stillstats#383). With a
 * `chartOrder`, the numbers table's value columns follow the screen's cards, as the charts do
 * (stillstats#397). With `averages`, the channel summary's, the table holds those average columns
 * too, each at its chart's place (stillstats#636, stillstats#591). They never decide whether the
 * table shows, so the summary's placeholder, which holds the table's place by its other columns
 * alone, holds it with either of them, both or neither.
 */
export function MetricCharts({
  days,
  total,
  route,
  navigate,
  shown,
  uploads,
  part,
  grouped = false,
  summaryCharts = false,
  subscribersCard = false,
  netSubscribersEveryFormat = false,
  choice,
  earlier = null,
  chartOrder,
  phone = false,
  averages = [],
}: {
  days: ChartDay[]
  total: ViewsTotal
  route: Route
  navigate: Navigate
  /**
   * The charts that show (stillstats#290): the charts the cards toggled on, in the order they stack
   * in, the screen's cards' (stillstats#394).
   */
  shown: readonly ChartCard[]
  /** The window's uploads, which the upload markers show under the axis and the plots' lines mark. */
  uploads?: SummaryUpload[]
  /** The one part to show, the charts or the numbers table, or both without one. */
  part?: 'charts' | 'table'
  /**
   * Whether the charts group their days, as the channel summary's do (stillstats#249): off when
   * absent, as on the video detail, whose charts stay daily.
   */
  grouped?: boolean
  /**
   * Whether these are the channel summary's charts (stillstats#293):
   * the views chart draws after RPM, and the subscribers gained, average view duration and net
   * subscribers charts can draw. The engaged views chart keeps its views line and its heading
   * either way (stillstats#481). Off when absent, as on a video's detail screen.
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
   * The screen's chart choice (`useChartToggles`), whose toggles the charts part's heading repeats
   * (stillstats#291); absent where the cards toggle nothing.
   */
  choice?: ChartCardChoice | undefined
  /**
   * The earlier range's line (stillstats#281), which each chart drawn draws under its own where
   * the earlier days would draw that chart too, or null for none: the channel summary's with the
   * comparison on. Absent: none, as on a video's detail screen.
   */
  earlier?: EarlierLine | null | undefined
  /**
   * The screen's charts in the order of its cards (`chartOrderOf`, or a video's detail screen's
   * `detailCharts`), which the numbers table's value columns follow (stillstats#397). Absent, the
   * fixed column order.
   */
  chartOrder?: readonly ChartCard[] | undefined
  /**
   * Whether the charts take the phone's layout (`usePhoneLayout`, stillstats#572): below 40rem with
   * `release_phone_controls` on, the heading toggles, "Group by" and "Show numbers as" move into
   * the Chart options sheet, whose button sits on the first chart's heading. Off when absent.
   */
  phone?: boolean
  /**
   * The average columns the numbers table shows (`averageColumnsOf`, stillstats#636,
   * stillstats#591): none when absent, as on a video's detail screen.
   */
  averages?: readonly AverageColumn[]
}) {
  const { mode, changeMode } = useChartMode(route, navigate)
  const showChartsId = useId()
  const modesLabelId = useId()
  // Held here, not in the button, so a choice that moves the button keeps the sheet open.
  const optionsSheet = useOptionsSheet(phone && part !== 'table')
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
  const drawnAndShown = drawn.filter((card) => shown.includes(card))
  // A chart draws the earlier line only where the earlier days would draw that chart themselves,
  // so a refused earlier revenue read draws no revenue line at zero (stillstats#281).
  const earlierDrawn = earlier ? drawnOf(earlier.days) : []
  const activeEarlier =
    earlier && drawnAndShown.some((card) => earlierDrawn.includes(card)) ? earlier : null
  // While "Show numbers as" hides, the charts draw daily whatever mode is saved, so a saved Running
  // total heads no chart "by week" with no control left to leave it (stillstats#391).
  const modesShown = chartModesShownOf(drawnAndShown)
  const chartMode: ChartMode = modesShown ? mode : 'daily'
  // Kept across renders, so each plot's definition changes only with the days, the grouping, the
  // mode or the RPM switch.
  const periods = useMemo(() => periodsOf(days, grouping), [days, grouping])
  const pointDays = useMemo(() => periods.map(({ point }) => point), [periods])
  // The earlier line's periods, and the places of the shared x axis: one per chosen period, or with
  // an earlier range that matches by the calendar, both sides paired by date (stillstats#534).
  const earlierPeriods = useMemo(
    () =>
      activeEarlier
        ? earlierPeriodsOf(activeEarlier.days, days, grouping, activeEarlier.match)
        : [],
    [activeEarlier, days, grouping],
  )
  const slots = useMemo(
    () => pairedSlotsOf(periods, earlierPeriods, activeEarlier?.match),
    [periods, earlierPeriods, activeEarlier],
  )
  // Each side in the chart's mode over its own points, so a running total is each side's own.
  const earlierCharts = useMemo(
    () =>
      activeEarlier
        ? metricChartsOf(
            earlierPeriods.map(({ point }) => point),
            chartMode,
            { adsAndPremiumOnly },
          )
        : null,
    [activeEarlier, earlierPeriods, chartMode, adsAndPremiumOnly],
  )
  const charts = useMemo(() => {
    const own = metricChartsOf(pointDays, chartMode, { adsAndPremiumOnly })
    return own && withEarlierScalesOf(own, earlierCharts)
  }, [pointDays, chartMode, adsAndPremiumOnly, earlierCharts])
  const points = useMemo(
    () =>
      charts
        ? pairedPointsOf(slots, periods, charts.points, earlierPeriods, earlierCharts?.points)
        : [],
    [charts, slots, periods, earlierPeriods, earlierCharts],
  )
  const ratePoints = useMemo(
    () =>
      charts?.ratePoints
        ? pairedPointsOf(
            slots,
            periods,
            charts.ratePoints,
            earlierPeriods,
            earlierCharts?.ratePoints,
          )
        : points,
    [charts, slots, periods, earlierPeriods, earlierCharts, points],
  )
  // The places' periods for the axis, the chosen one's or, at a place only the earlier line has,
  // the earlier one's; and their days for the upload markers, the chosen range's alone.
  const slotPeriods = useMemo(
    () =>
      slots.map(
        ({ selected, earlier: before }) =>
          (selected === null ? earlierPeriods[before ?? -1] : periods[selected]) as Period,
      ),
    [slots, periods, earlierPeriods],
  )
  const markerPoints = useMemo(
    () =>
      slots.map(({ selected }) => ({
        days: selected === null ? [] : (periods[selected]?.days ?? []),
      })),
    [slots, periods],
  )
  const { widthRem, measure } = useAxisWidth()
  const showDots = grouping !== 'day' && periodDotsFit(slotPeriods.length, widthRem)
  const ticks = useMemo(
    () =>
      axisTicksOf(
        slotPeriods.length,
        widthRem,
        (i, previous) =>
          pairedAxisNameOf(
            slotPeriods[i] as Period,
            previous === undefined ? undefined : slotPeriods[previous],
            activeEarlier?.match,
          ),
        { minorTicks: showDots },
      ),
    [slotPeriods, widthRem, showDots, activeEarlier],
  )
  // Each point's x is its index, kept with the charts.
  const xs = useMemo(() => points.map((_, index) => index), [points])
  // One cursor for every chart, created here so a pointer, tap or key on any plot moves them all.
  const group = useChartCursor(xs)
  // The upload markers sit under the first chart shown, whatever chart that is, and their day lines
  // on every chart shown (stillstats#334).
  const shownUploads = drawnAndShown.length > 0 ? uploads : undefined
  const dayPlaces = useUploadDayPlaces(shownUploads, markerPoints)
  // The history start's place: the place of the chosen period it falls in.
  const historyPeriod = historyStartIndexOf(pointDays)
  const historyStart =
    historyPeriod === null ? null : slots.findIndex(({ selected }) => selected === historyPeriod)
  const first = days[0]
  const chartsShown = drawn.length > 0 || metrics.has('engagedViews') || metrics.has('watchTime')
  const tableShown =
    viewsTableOf(periods, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
  if (!(part !== 'table' && chartsShown) && !(part !== 'charts' && tableShown)) return null
  if (!charts || !first) return null

  const plots = plotsOf(
    charts,
    total.currency,
    adsAndPremiumOnly,
    summaryCharts,
    netSubscribersEveryFormat,
    chartMode,
    { grouping },
  ).filter(({ card }) => drawnAndShown.includes(card))
  // The charts stack in the order of `shown`, the screen's cards' order, so the first card with a
  // chart shown gets the first plot and the upload markers (stillstats#394).
  plots.sort((a, b) => shown.indexOf(a.card) - shown.indexOf(b.card))

  const modes = modesShown && <ChartModes mode={mode} onChange={changeMode} />
  // On a phone the same controls, in the same order as on the charts card, sit in the Chart options
  // sheet instead, each under its visible name, and the button that opens it names what is in force
  // (stillstats#572). With one grouping offered, as on one video, there is no "Group by".
  const groupingShown = offered.length > 1
  const button = chartOptionsButtonOf({ grouping, groupingShown, mode, modesShown })
  const sheet = phone && part !== 'table' && (
    <OptionsSheet
      sheet={optionsSheet}
      title={chartOptionsText.title}
      closeName={chartOptionsText.closeName}
      doneText={chartOptionsText.done}
      slot="chart-options-sheet"
    >
      {choice && (
        <div className="options-sheet-group">
          <span id={showChartsId} className="options-sheet-label">
            {chartOptionsText.showCharts}
          </span>
          <ChartToggles choice={choice} labelledBy={showChartsId} />
        </div>
      )}
      {groupingShown && (
        <ChartGroupings grouping={grouping} offered={offered} onChange={changeGrouping} />
      )}
      {modesShown && (
        <div className="options-sheet-group">
          <span id={modesLabelId} className="options-sheet-label">
            {metricChartsText.modesLabel}
          </span>
          <ChartModes mode={mode} onChange={changeMode} labelledBy={modesLabelId} />
        </div>
      )}
    </OptionsSheet>
  )
  // The button sits on the first chart's heading, or with no plot to head, as with every chart
  // turned off, on a row of its own, while the sheet itself stays in one place.
  const sheetButton = sheet && (
    <OptionsSheetButton sheet={optionsSheet} text={button.text} name={button.name} />
  )
  const sheetRow = sheetButton && <div className="metric-charts-options">{sheetButton}</div>
  const toolbar = phone ? null : (
    <>
      {choice && <ChartToggles choice={choice} />}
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
  // The note on the running total sits under the last chart that draws one, above any chart after it
  // that keeps its own line (`keepsOwnLine`), whose daily numbers nothing adds (stillstats#368).
  const totalNote = chartMode === 'aggregate' && <p className="note">{text.runningTotalNote}</p>
  const lastTotalled = plots.findLastIndex(({ card }) => !keepsOwnLine(card))
  // Every chart turned off, while the days draw one (stillstats#291): the empty state.
  const empty = drawn.length > 0 && shown.length === 0
  const chartsPart = empty ? (
    <>
      {toolbar}
      {sheetRow}
      <p className="charts-empty">{text.emptyCharts}</p>
    </>
  ) : (
    <>
      {toolbar}
      {plots.length === 0 && sheetRow}
      {plots.map((plot, index) => (
        <Fragment key={plot.card}>
          <MetricPlot
            plot={plot}
            showDots={showDots}
            points={isRateOfSumsChart(plot.card) ? ratePoints : points}
            earlierName={
              activeEarlier && earlierDrawn.includes(plot.card) ? activeEarlier.name : null
            }
            match={activeEarlier?.match}
            group={group}
            headingAction={index === 0 ? sheetButton : null}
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
          <ChartAxis ticks={ticks} measure={index === 0 ? measure : null} />
          {shownUploads && index === 0 && plots.length > 1 && (
            <UploadMarkers
              uploads={shownUploads}
              points={markerPoints}
              route={route}
              navigate={navigate}
              mirror
            />
          )}
          {index === lastTotalled && index < plots.length - 1 && totalNote}
        </Fragment>
      ))}
      {shownUploads && (
        <UploadMarkers
          uploads={shownUploads}
          points={markerPoints}
          route={route}
          navigate={navigate}
        />
      )}
      {lastTotalled === plots.length - 1 && totalNote}
    </>
  )
  // Where a revenue heading holds the note on other sources (stillstats#383).
  const otherSourcesNoted = metrics.has('revenue') && daysCarryRevenue(days)
  const tablePart = (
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
          otherSources: otherSourcesHeading.label,
          rpm: text.rpmColumn,
          impressions: text.impressionsColumn,
          ctr: text.ctrColumn,
          ...text.averageColumns,
        },
        otherSourcesNoteInHeading: otherSourcesNoted,
        total: text.totalRow,
      }}
      order={chartOrder}
      averages={averages}
    />
  )

  return (
    <section className="video-detail-section metric-charts">
      {part !== 'table' && chartsShown && sheet}
      {part !== 'table' && chartsShown && chartsPart}
      {part !== 'charts' && tableShown && tablePart}
    </section>
  )
}
