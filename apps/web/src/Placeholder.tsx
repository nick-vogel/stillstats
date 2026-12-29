import {
  type ChartCard,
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
  chartModesShownOf,
  chartsExpectedOf,
  chartsShownOf,
  lastTotalledOf,
  metricChartsText,
} from './metric-charts.ts'
import { numbersTableRowsOf, tableExpectedIn, windowDaysOf } from './numbers-table.ts'
import {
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
  | 'first-rows-note'
  | 'launch-total-note'
  | 'not-processed'
  | 'total-note'
  | 'countries-note'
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
  | 'retention-subheader'
  | 'text'
  | 'audience-empty-text'
  | 'publish-day-empty-text'
  | 'bar'
  | 'avatar'
  | 'sidebar-row'
  | 'channel'
  | 'button'
  | 'options-button'
  | 'year-field'
  | 'year-processed'
  | 'year-heading'
  | 'year-compared'
  | 'year-card'

/**
 * A still block where an answer will show, so the page does not jump when it arrives. It never
 * animates (creator-analytics#71), and a screen reader skips it: `LoadingStatus` says what is
 * loading.
 */
export function Placeholder({
  shape,
  style,
}: {
  shape: PlaceholderShape
  style?: CSSProperties | undefined
}) {
  return <div className={`placeholder placeholder-${shape}`} style={style} aria-hidden="true" />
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

/**
 * The charts' and the numbers table's places, which must match what `MetricCharts` lands: the same
 * charts in the same order, mode, grouping, toolbar and toggles, taken from the route, the saved
 * preferences and the props, and nothing where the landed charts render nothing (stillstats#333),
 * so its cell in the summary grid drops out as the landed one does. The table stays daily, so its
 * place is the same in both modes.
 *
 * Where only the answer tells, it holds the place and the page moves up when the numbers land, the
 * cost creator-analytics#509 accepted for a still page on the other channels: the revenue charts
 * and the sources button on a channel with consent that reports no revenue, the upload marker rows
 * in a window with no upload, and the impressions and CTR charts on a paid channel whose history
 * holds no day of the window. A channel younger than its window, or a Lifetime shorter than a
 * grouping's threshold, lands under fewer groupings and rows than held, until `bounds` tells its
 * days (stillstats#336).
 */
export function MetricChartsPlaceholder({
  route,
  part,
  revenueExpected = true,
  charts,
  subscribersCard = false,
  historyExpected = true,
  grouped = false,
  bounds = null,
  phone = false,
}: {
  route: Route
  part?: 'charts' | 'table'
  /** Whether the page expects the channel to report revenue (`revenueExpectedFor`); it does when absent. */
  revenueExpected?: boolean
  /**
   * The screen's charts, in the order of its cards, which the places follow (stillstats#394);
   * every chart in the fixed chart order when absent.
   */
  charts?: readonly ChartCard[]
  /** Whether the layout holds the Subscribers card, whose net subscribers chart then lands. */
  subscribersCard?: boolean
  /** Whether the page expects the days to carry the stored history; it does when absent. */
  historyExpected?: boolean
  /**
   * Whether the charts group their days, as the channel summary's do (stillstats#357), and carry the
   * upload marker rows under the first and last charts, which only the summary draws: off when
   * absent, as on the video detail.
   */
  grouped?: boolean
  /**
   * The channel's days from its last answer, which cut the window the groupings are expected over
   * and the numbers table's place under one, or none yet (stillstats#336). Read only with
   * `grouped`.
   */
  bounds?: RangeBounds | null
  /**
   * Whether the charts land in the phone's layout (stillstats#572): no heading toggles and no
   * toolbar, and the Chart options button on the first chart's heading, or on a row of its own
   * over the empty line. Off when absent.
   */
  phone?: boolean
}) {
  const { saved } = usePreferences()
  const mode = chartModeOf(route, saved)
  const metrics = metricSetOf(saved)
  // With `grouped`, the groupings the page expects the charts to offer and the one in force,
  // worked out as the landed charts card works them out (stillstats#357); otherwise Day alone.
  const offered = grouped ? groupingsExpectedOf(windowDaysOf(route, bounds)) : ['day' as const]
  const grouping = groupingInForceOf(chartGroupingOf(route, saved), offered)
  const expected = chartsExpectedOf(
    metrics,
    revenueExpected,
    charts,
    subscribersCard,
    historyExpected,
  )
  const held = chartsShownOf(chartChoiceOf(route, saved), expected)
  // Where "Show numbers as" lands (stillstats#391): over the charts held.
  const modesHeld = chartModesShownOf(held)
  // The toolbar's place: under more than one grouping, the landed toolbar's markup with each name
  // hidden, so it wraps where the landed one does at every width (stillstats#357, stillstats#391);
  // otherwise the mode buttons' place, or none where the modes do not land.
  const toolbar =
    offered.length > 1 ? (
      <div className="metric-charts-toolbar placeholder-metric-charts-toolbar" aria-hidden="true">
        {modesHeld && (
          <span className="metric-charts-modes">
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
      modesHeld && <Placeholder shape="toolbar" />
    )
  // The Chart options button's place on a phone (stillstats#572): as tall as the landed button,
  // whose text never wraps, so the heading's row holds still whatever the button names.
  const buttonPlace = <Placeholder shape="options-button" />
  // A part holds a place only where the page expects it to draw, as the landed charts draw it
  // (stillstats#333).
  const chartsHeld = part !== 'table' && expected.length > 0
  const tableHeld = part !== 'charts' && tableExpectedIn(metrics, revenueExpected, historyExpected)
  if (!chartsHeld && !tableHeld) return null
  // The table's place is as many rows tall as the landed table.
  const tableRows = numbersTableRowsOf(route, revenueSourcesOf(saved), grouping, bounds)
  return (
    <div className="video-detail-section metric-charts">
      {chartsHeld && !phone && (
        // Each toggle's place holds its chart's name, hidden, in the landed toggle's classes, so the
        // row wraps where the landed one does at every width (stillstats#291).
        <div className="chart-toggles placeholder-chart-toggles" aria-hidden="true">
          {expected.map((card) => (
            <span key={card} className="button button-quiet chart-toggle placeholder-chart-toggle">
              {metricChartsText.headings[card]}
            </span>
          ))}
        </div>
      )}
      {chartsHeld && held.length === 0 && (
        <>
          {phone ? <div className="metric-charts-options">{buttonPlace}</div> : toolbar}
          <Placeholder shape="charts-empty" />
        </>
      )}
      {chartsHeld && held.length > 0 && (
        <>
          {!phone && toolbar}
          {held.map((card, index) => (
            <Fragment key={card}>
              <div className="metric-chart">
                {phone && index === 0 ? (
                  <div className="metric-chart-heading">
                    <Placeholder shape="heading" />
                    {buttonPlace}
                  </div>
                ) : (
                  <Placeholder shape="heading" />
                )}
                {card === 'engagedViews' && <Placeholder shape="legend" />}
                <Placeholder shape="chart" />
              </div>
              <Placeholder shape="axis" />
              {/* Any first chart can carry the upload row under its axis, including Revenue
                  (stillstats#334), and the last chart carries it always. */}
              {grouped && (index === 0 || index === held.length - 1) && (
                <Placeholder shape="upload-markers" />
              )}
              {mode === 'aggregate' && card === lastTotalledOf(held) && (
                <Placeholder shape="total-note" />
              )}
            </Fragment>
          ))}
        </>
      )}
      {tableHeld && (
        <>
          {revenueExpected && metrics.has('revenue') && <Placeholder shape="button" />}
          <Placeholder shape="table" style={{ '--rows': tableRows } as CSSProperties} />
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
 * The summary's place in a window after publish while the video list is read. The rows the list
 * last answered for the same read of `channel` tell the bars under "Publish day", and the note on
 * the first 10 rows under the launch chart; with no such answer, the most the top holds and the
 * page size (creator-analytics#325, creator-analytics#510). So only a page the list has not
 * answered on this page load, of 10 rows or fewer at a larger page size, holds the note's place,
 * which never fills (creator-analytics#314).
 */
export function AfterPublishPlaceholder({
  route,
  channel,
}: {
  route: Route
  channel: ListedChannel | null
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
    </div>
  )
}
