import {
  type ChartCard,
  chartCards,
  chartModes,
  type ListedChannel,
  type RangeBounds,
} from '@creator-analytics/api-types'
import { type CSSProperties, Fragment, useEffect, useState } from 'react'
import {
  chartGroupingText,
  groupingInForceOf,
  groupingOptionsOf,
  groupingsExpectedOf,
} from './chart-grouping.ts'
import { launchChartRows } from './launch-chart.ts'
import {
  chartHeadingsOf,
  chartModesShownOf,
  chartsExpectedOf,
  chartsHeldOf,
  metricChartsText,
  stackModesHeldOf,
} from './metric-charts.ts'
import { numbersTableRowsOf, tableExpectedIn, windowDaysOf } from './numbers-table.ts'
import {
  chartCardOf,
  chartChoiceOf,
  chartGroupingOf,
  chartModeOf,
  metricSetOf,
  revenueSourcesOf,
  usePreferences,
} from './preferences.ts'
import type { Route } from './route.ts'
import { SegmentedControlPlace } from './SegmentedControl.tsx'
import { listRowsExpectedFor, publishDayTopRowsExpectedFor } from './video-list.ts'

/** The shapes a placeholder takes, each about the size of what it stands in for. */
export type PlaceholderShape =
  | 'card'
  | 'short-card'
  | 'figure'
  | 'heading'
  | 'toolbar'
  | 'legend'
  | 'chart'
  | 'upload-markers'
  | 'axis'
  | 'charts-empty'
  | 'table'
  | 'since-publish-table'
  | 'thumbnail'
  | 'line'
  | 'note'
  | 'first-rows-note'
  | 'launch-total-note'
  | 'other-sources-note'
  | 'not-processed'
  | 'total-note'
  | 'countries-note'
  | 'us-states-note'
  | 'cities-note'
  | 'every-format-note'
  | 'net-every-format-note'
  | 'gender-note'
  | 'countries-heading'
  | 'us-states-heading'
  | 'cities-heading'
  | 'age-heading'
  | 'gender-heading'
  | 'devices-heading'
  | 'operating-systems-heading'
  | 'subscribers-heading'
  | 'video-subscribers-heading'
  | 'text'
  | 'audience-empty-text'
  | 'publish-day-empty-text'
  | 'bar'
  | 'avatar'
  | 'sidebar-row'
  | 'channel'
  | 'button'

/**
 * A still block where an answer will show, so the page does not jump when it arrives. It never
 * animates (creator-analytics#71), and a screen reader skips it: `LoadingStatus` says what is
 * loading. With `stackedOnly`, it shows only on a screen large enough to stack the charts.
 */
export function Placeholder({
  shape,
  style,
  stackedOnly,
}: {
  shape: PlaceholderShape
  style?: CSSProperties | undefined
  stackedOnly?: boolean
}) {
  const className = `placeholder placeholder-${shape}${stackedOnly ? ' placeholder-stacked-only' : ''}`
  return <div className={className} style={style} aria-hidden="true" />
}

function placeholdersOf(count: number, shape: PlaceholderShape) {
  return Array.from({ length: count }, (_, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the placeholders are alike and never reorder.
    <Placeholder key={index} shape={shape} />
  ))
}

/** `rows` bars' places, three unless told, each a name's line above its bar. */
export function PlaceholderBarRows({ rows = 3 }: { rows?: number }) {
  return Array.from({ length: rows }, (_, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the places are alike and never reorder.
    <div className="placeholder-bar-row" key={index}>
      <Placeholder shape="line" />
      <Placeholder shape="bar" />
    </div>
  ))
}

/** A row of card placeholders, as `Cards` lays out its cards. */
export function CardsPlaceholder({ count }: { count: number }) {
  return <div className="cards">{placeholdersOf(count, 'card')}</div>
}

/** A row of figure placeholders, as `Figures` lays out its figures. */
export function FiguresPlaceholder({ count, smaller }: { count: number; smaller?: boolean }) {
  return (
    <div className={smaller ? 'figures figures-smaller' : 'figures'}>
      {placeholdersOf(count, 'figure')}
    </div>
  )
}

/** A table's place, as many rows tall as `rows`. */
export function TablePlaceholder({ rows }: { rows: number }) {
  return <Placeholder shape="table" style={{ '--rows': rows } as CSSProperties} />
}

/**
 * The charts' place, as `MetricCharts` lays out its section: the mode buttons, the engaged views
 * chart, and on a screen large enough to stack them, the watch hours chart, 6rem tall as its chart
 * is below engaged views' 10rem (app.css), then the axis, the running total note in that mode, the
 * note on how current the numbers are, and the numbers table, whose place is the same in both modes
 * since the table stays daily. On a smaller screen the one chart is the chosen card's, so the
 * engaged views legend's place holds only for that card. It holds no place for the revenue chart,
 * which shows only once the answer carries revenue, but holds the revenue sources button's, and the
 * other sources note's under the table, once the user has saved a choice of the sources, unless
 * `otherNoteInHeading` puts the note in a revenue heading's toggletip (stillstats#383).
 * They made it on a channel with revenue, and the choice is theirs on every channel, a channel
 * without revenue included: there the page moves up the button's and the note's height when the
 * numbers land, a cost accepted for a still page on a channel with revenue (creator-analytics#509).
 * The mode and the card are the ones `MetricCharts` takes from the route and the saved preference.
 * The legend and the second stacked chart hold their places only when the saved metric set
 * (`metricSetOf`, stillstats#124) holds engaged views; without it, as in Revenue only
 * (stillstats#102), it holds one chart's place, with no legend and no second chart. With a `part`,
 * as `MetricCharts` takes it on the channel summary's grid (stillstats#127), it holds that part's
 * places alone: `charts`, up to the note on how current the numbers are; `table`, the revenue
 * sources button, the table and the other sources note.
 * With `toggles` (`release_chart_toggles`, stillstats#290), at every screen size, it holds a place
 * for each chart the saved choice shows (`chartsHeldOf`), the first at 10rem and each after it at
 * 6rem (app.css). The channel summary's engaged views chart lands with no legend, as it draws
 * engaged views alone (stillstats#293), so its place holds none; a video's detail screen's keeps
 * its views line, so its place holds the legend. With a chart place, whatever chart it holds and
 * whatever the metric set, Revenue only included (stillstats#334), it holds the upload marker rows'
 * places too, under every grouping, as the charts draw
 * them at a period's point (stillstats#280): the row under the axis, and the mirror row under the
 * first chart's place when it holds more than one, since it cannot know before the answer whether
 * the window holds an upload. A window with none moves up by the rows when the numbers land, the
 * cost creator-analytics#509 accepted for the revenue sources button.
 * Without `revenueConsented`, the channel on view's revenue consent, it holds no revenue or RPM
 * chart's place, as none lands; a channel with consent but no revenue, or without the stored
 * history, moves up by the places of those charts when the numbers land, since only the answer
 * tells. Only the screen's own `charts` hold a place, every chart by default; a video's detail
 * screen passes its `detailCharts` (stillstats#292). The toggles' and the charts' places follow
 * `charts`' order, the screen's cards', as they land (stillstats#394): the channel summary passes
 * its layout's (`chartOrderOf`). The net subscribers chart holds a place only
 * with `subscribersCard`, the layout holding the Subscribers card, and with a format chosen, the
 * place of its note that it counts every format too (stillstats#294), unless
 * `everyFormatNoteInHeading` puts that note in its heading's toggletip (stillstats#482). Without `uploadMarkers`, as on the detail,
 * which draws no upload marker, it holds neither marker row.
 * With `toggles` and a chart the page expects to draw (`chartsExpectedOf`), it first holds the
 * place of the charts card's heading toggles, one per expected chart (stillstats#291); for the
 * saved empty set, the toggles', the toolbar's, the empty state's line's and the note's alone.
 * With `toggles`, a part holds no place where nothing can draw for the layout and the channel's
 * revenue consent, as the landed charts then render nothing (stillstats#333): the charts part none
 * where no chart is expected, and the table part none where no numbers table column beside the day
 * is (`tableExpectedIn`). Where neither part holds a place it renders nothing, so its cell in the
 * summary grid is empty and drops out as the landed one does, as in Revenue only on a channel
 * without revenue consent.
 * With `grouped` (`release_chart_grouping`, stillstats#357), it works out the groupings the
 * charts are expected to offer over the window's day count (`windowDaysOf`,
 * `groupingsExpectedOf`), cut by `bounds` when an answer has told them, and the grouping in
 * force among them from the address and the saved
 * preference, as the landed charts card does. With `toggles` too, where more than Day is expected,
 * it holds the landed toolbar's place, the modes and the "Group by" control in their own classes
 * with each name hidden, in place of the mode buttons'. Either flag off holds Day's places and the
 * mode buttons' place.
 * With `ownRates` (`release_chart_grouping`), it holds the modes' place, and the running total
 * note's in that mode, only where "Show numbers as" lands (stillstats#391): with `toggles`, where a
 * chart held draws differently in Running total mode (`chartModesShownOf`); without them, where the
 * stack's charts do, and on a screen too small to stack them, where the chart the card chose does,
 * so a place one screen size holds alone is stacked-only (`stackModesHeldOf`). Without the modes
 * and with Day alone expected, it holds no toolbar place at all.
 * With `grouped`, whatever the toggles, the numbers table's place is as many
 * rows tall as the grouping in force is expected to give the window (`numbersTableRowsOf`,
 * stillstats#336), over the window `bounds` start and end when an answer has told them, as the
 * landed table holds a row per period. Before an answer, the window's day count is the expected
 * one, so a channel younger than its window, or a Lifetime shorter than a grouping's threshold,
 * lands under fewer groupings than held: its toolbar lands shorter, the cost the table's place
 * under Day accepts for a young channel too.
 * Without `notePlace`, as with `release_summary_rhythm` on, where the note on how current the
 * numbers are is the controls bar's (stillstats#385), it holds no place for that note.
 */
export function MetricChartsPlaceholder({
  route,
  part,
  toggles = false,
  revenueConsented = true,
  charts,
  uploadMarkers = true,
  subscribersCard = false,
  grouped = false,
  ownRates = false,
  bounds = null,
  otherNoteInHeading = false,
  everyFormatNoteInHeading = false,
  notePlace = true,
}: {
  route: Route
  part?: 'charts' | 'table'
  toggles?: boolean
  revenueConsented?: boolean
  /**
   * The screen's charts, in the order of its cards, which the places follow (stillstats#394);
   * every chart in the fixed chart order when absent.
   */
  charts?: readonly ChartCard[]
  uploadMarkers?: boolean
  /** Whether the layout holds the Subscribers card, whose net subscribers chart then lands. */
  subscribersCard?: boolean
  /** Whether the charts group their days (`release_chart_grouping`, stillstats#357). */
  grouped?: boolean
  /**
   * Whether the rates keep their own line in Running total mode (`release_chart_grouping`,
   * stillstats#382), so "Show numbers as" lands only beside a chart that adds its days up
   * (stillstats#391): off when absent.
   */
  ownRates?: boolean
  /**
   * The channel's days from its last answer, which cut the window the groupings are expected over
   * and the numbers table's place under one, or none yet (stillstats#336). Read only with
   * `grouped`.
   */
  bounds?: RangeBounds | null
  /**
   * Whether a revenue heading of the numbers table holds the note on other sources in its
   * toggletip (`release_summary_rhythm`, stillstats#383), so no line under the table lands.
   */
  otherNoteInHeading?: boolean
  /**
   * Whether the net subscribers chart's heading holds its note that it counts every format in its
   * toggletip (`release_summary_rhythm`, stillstats#482), so no line under the heading lands.
   */
  everyFormatNoteInHeading?: boolean
  /** Whether it holds the place of the note on how current the numbers are: on when absent. */
  notePlace?: boolean
}) {
  const { saved } = usePreferences()
  const mode = chartModeOf(route, saved)
  const metrics = metricSetOf(saved)
  const engagedViewsShown = metrics.has('engagedViews')
  // With the grouping on, the groupings the page expects the charts to offer and the one in force,
  // worked out as the landed charts card works them out (stillstats#357); otherwise Day alone.
  const offered = grouped ? groupingsExpectedOf(windowDaysOf(route, bounds)) : ['day' as const]
  const grouping = groupingInForceOf(chartGroupingOf(route, saved), offered)
  const expected = toggles
    ? chartsExpectedOf(metrics, revenueConsented, charts, subscribersCard)
    : []
  // The summary's charts, where the views chart draws and engaged views draws alone, are the ones
  // that hold the views chart; a video's detail screen's `detailCharts` do not (stillstats#293).
  const summaryCharts = (charts ?? chartCards).includes('views')
  const headings = chartHeadingsOf(summaryCharts)
  const held = toggles
    ? chartsHeldOf(chartChoiceOf(route, saved), metrics, revenueConsented, charts, subscribersCard)
    : []
  // Where "Show numbers as" lands (stillstats#391): over the charts held with the toggles, and
  // with them off over the stack, or on a smaller screen the one chart a card chose.
  const modesHeld = toggles
    ? chartModesShownOf(held, ownRates)
    : stackModesHeldOf(
        chartCardOf(route, saved),
        metrics,
        revenueConsented,
        charts ?? chartCards,
        ownRates,
      )
  const modesStackedOnly = modesHeld === 'stacked'
  // The toolbar's place: under more than one grouping, the landed toolbar's markup with each name
  // hidden, so it wraps where the landed one does at every width (stillstats#357), with the toggles
  // on or off (stillstats#391); otherwise the mode buttons' place, or none where the modes do not
  // land.
  const toolbar =
    offered.length > 1 ? (
      <div className="metric-charts-toolbar placeholder-metric-charts-toolbar" aria-hidden="true">
        {modesHeld && (
          <span
            className={`metric-charts-modes${modesStackedOnly ? ' placeholder-stacked-only' : ''}`}
          >
            {chartModes.map((each) => (
              <span key={each} className="button button-quiet">
                {metricChartsText.modes[each]}
              </span>
            ))}
          </span>
        )}
        <SegmentedControlPlace
          label={chartGroupingText.label}
          options={groupingOptionsOf(offered)}
        />
      </div>
    ) : (
      modesHeld && <Placeholder shape="toolbar" stackedOnly={modesStackedOnly} />
    )
  // The running total note lands only beside the modes, as the charts draw daily without them.
  const totalNoteHeld = mode === 'aggregate' && modesHeld
  // With the toggles on, a part holds a place only where the page expects it to draw, as the landed
  // charts draw it (stillstats#333); with the flag off, every part holds its places.
  const chartsHeld = part !== 'table' && (!toggles || expected.length > 0)
  const tableHeld = part !== 'charts' && (!toggles || tableExpectedIn(metrics, revenueConsented))
  // With the toggles on, the marker rows sit under the first chart place, whatever chart it holds,
  // so they are held wherever a chart place is (stillstats#334); the flag off holds none.
  const markersShown = uploadMarkers && chartsHeld && toggles && held.length > 0
  if (!chartsHeld && !tableHeld) return null
  return (
    <div className={`video-detail-section metric-charts${toggles ? ' metric-charts-toggled' : ''}`}>
      {chartsHeld && toggles && (
        // Each toggle's place holds its chart's name, hidden, in the landed toggle's classes, so the
        // row wraps where the landed one does at every width (stillstats#291).
        <div className="chart-toggles placeholder-chart-toggles" aria-hidden="true">
          {expected.map((card) => (
            <span key={card} className="button button-quiet chart-toggle placeholder-chart-toggle">
              {headings[card]}
            </span>
          ))}
        </div>
      )}
      {chartsHeld && toggles && held.length === 0 && (
        <>
          {toolbar}
          <Placeholder shape="charts-empty" />
          {notePlace && <Placeholder shape="note" />}
        </>
      )}
      {chartsHeld && toggles && held.length > 0 && (
        <>
          {toolbar}
          {held.map((card, index) => (
            <Fragment key={card}>
              <div className="metric-chart">
                <Placeholder shape="heading" />
                {card === 'engagedViews' && !summaryCharts && <Placeholder shape="legend" />}
                {/* The net subscribers chart's note that it counts every format (stillstats#294), in
                    the one line that note takes at every width (stillstats#350). */}
                {card === 'subscribers' && route.format !== 'all' && !everyFormatNoteInHeading && (
                  <Placeholder shape="net-every-format-note" />
                )}
                <Placeholder shape="chart" />
              </div>
              {markersShown && index === 0 && held.length > 1 && (
                <Placeholder shape="upload-markers" />
              )}
            </Fragment>
          ))}
          <Placeholder shape="axis" />
          {markersShown && <Placeholder shape="upload-markers" />}
          {totalNoteHeld && <Placeholder shape="total-note" />}
          {notePlace && <Placeholder shape="note" />}
        </>
      )}
      {chartsHeld && !toggles && (
        <>
          {toolbar}
          <div className="metric-chart">
            <Placeholder shape="heading" />
            {engagedViewsShown && (
              <Placeholder
                shape="legend"
                stackedOnly={chartCardOf(route, saved) !== 'engagedViews'}
              />
            )}
            <Placeholder shape="chart" />
          </div>
          {engagedViewsShown && (
            <div className="metric-chart placeholder-stacked-only">
              <Placeholder shape="heading" />
              <Placeholder shape="chart" />
            </div>
          )}
          <Placeholder shape="axis" />
          {totalNoteHeld && <Placeholder shape="total-note" stackedOnly={modesStackedOnly} />}
          {notePlace && <Placeholder shape="note" />}
        </>
      )}
      {tableHeld && (
        <>
          {saved.revenueSources !== undefined && <Placeholder shape="button" />}
          <TablePlaceholder
            rows={numbersTableRowsOf(route, revenueSourcesOf(saved), grouping, bounds)}
          />
          {saved.revenueSources !== undefined && !otherNoteInHeading && (
            <Placeholder shape="other-sources-note" />
          )}
        </>
      )}
    </div>
  )
}

/**
 * What a screen reader hears while a region waits: the text, or nothing once the answer is in.
 * It sits beside the busy region, not inside it, since `aria-busy` holds back what changes inside.
 * It mounts empty and takes its text after the commit, since a screen reader announces only a
 * change to a live region it already knows, and most screens mount already waiting.
 */
export function LoadingStatus({ text }: { text: string | null }) {
  const [said, setSaid] = useState<string | null>(null)
  useEffect(() => setSaid(text), [text])
  return (
    <p role="status" className="visually-hidden">
      {said}
    </p>
  )
}

/**
 * The summary's place in a window after publish while the video list is read: under "Publish day",
 * the top's heading and as many bars as the same read of `channel` last answered on this page load,
 * else the most the top holds, 10 (creator-analytics#510), or with none answered the empty text's
 * place; under the other windows, the launch chart's mode buttons,
 * heading, plot and axis, then the note on its first 10 rows when the page is expected to hold more,
 * and the running total sentence in that mode, the mode `LaunchChart` takes from the route and the
 * saved preference. The rows the list last answered for the same read of `channel`, the read the
 * list sends (creator-analytics#376), predict the note before the answer, and with no such answer
 * the page size, as the list takes it from the route and the saved preference
 * (creator-analytics#325). So only a page the list has not answered on this page load, of 10 rows
 * or fewer at a larger page size, holds the note's place, which never fills
 * (creator-analytics#314). Both end with the delay note's place, as the note sits last under either,
 * but without `notePlace`, as with `release_summary_rhythm` on, where that note is the controls
 * bar's (stillstats#385).
 */
export function AfterPublishPlaceholder({
  route,
  channel,
  notePlace = true,
}: {
  route: Route
  channel: ListedChannel | null
  /** Whether it holds the place of the note on how current the numbers are: on when absent. */
  notePlace?: boolean
}) {
  const { saved } = usePreferences()
  if (route.window === 'first1') {
    const rows = publishDayTopRowsExpectedFor(channel, route, saved)
    return (
      <div className="video-detail-section" aria-busy="true">
        <Placeholder shape="heading" />
        {rows === 0 ? (
          <Placeholder shape="publish-day-empty-text" />
        ) : (
          <PlaceholderBarRows rows={rows} />
        )}
        {notePlace && <Placeholder shape="note" />}
      </div>
    )
  }
  return (
    <div className="video-detail-section metric-charts" aria-busy="true">
      <Placeholder shape="toolbar" />
      <div className="metric-chart">
        <Placeholder shape="heading" />
        <Placeholder shape="chart" />
      </div>
      <Placeholder shape="axis" />
      {listRowsExpectedFor(channel, route, saved) > launchChartRows && (
        <Placeholder shape="first-rows-note" />
      )}
      {chartModeOf(route, saved) === 'aggregate' && <Placeholder shape="launch-total-note" />}
      {notePlace && <Placeholder shape="note" />}
    </div>
  )
}
