import {
  type BuiltInLayoutKey,
  type CardType,
  type ChannelSummaryAnswer,
  currencyOf,
  type ErrorAnswer,
  type ListedChannel,
  type Preferences,
  type RangeBounds,
  type RefusalAnswer,
  type SummaryRequest,
} from '@creator-analytics/api-types'
import { type ComponentType, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { readAnswer } from './api.ts'
import { MetricCard, ShortCard, ShortCardPlace } from './Cards.tsx'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import { useCanUpgrade } from './can-upgrade.ts'
import { changeShownOf } from './card-change.ts'
import { cardNoteOf } from './card-notes.ts'
import type { Card } from './cards.ts'
import {
  type SummaryView,
  summaryPlaceOf,
  summaryQueryOf,
  summaryRequestOf,
  summaryShownFor,
  summaryViewOf,
} from './channel-summary.ts'
import { useChartToggles } from './chart-choice.ts'
import { daysCarryHistory, endedText } from './history.ts'
import { EmptyGrid, LayoutChoice } from './LayoutChoice.tsx'
import { loadingText } from './loading.ts'
import { chartOrderOf, chartsExpectedOf, chartsHeldOf } from './metric-charts.ts'
import type { MetricSet } from './metric-set.ts'
import { averageColumnsOf, tableExpectedIn } from './numbers-table.ts'
import {
  AfterPublishPlaceholder,
  LoadingStatus,
  MetricChartsPlaceholder,
  Placeholder,
} from './Placeholder.tsx'
import { PublishDayTop } from './PublishDayTop.tsx'
import {
  chartChoiceOf,
  compareToEarlierRangeOf,
  layoutOf,
  metricSetOf,
  rpmAdsAndPremiumOnlyOf,
  studioLinkViewOf,
  subscribersCardIn,
  usePreferences,
  useViewInSavedCurrency,
  visibilityOf,
} from './preferences.ts'
import { RouteLink } from './RouteLink.tsx'
import { rememberRevenueOf, revenueMessageFor } from './reported-revenue.ts'
import { type Navigate, type Route, routeToSettings, useRangeFallback } from './route.ts'
import { type GridEdit, SummaryGrid } from './SummaryGrid.tsx'
import { historyExpectedIn, rememberHistoryOf } from './stored-history.ts'
import {
  addChartHeading,
  chartFirstOrderOf,
  summaryGridOf,
  summaryPlacesOf,
} from './summary-grid.ts'
import type { ListMark, SummaryPlaceList } from './video-list.ts'
import { daysCarryRevenue } from './views-chart.ts'
import { usePhoneLayout } from './wide-viewport.ts'

let LoadedMetricCharts: typeof import('./MetricCharts.tsx').MetricCharts | null = null
const loadMetricCharts = () =>
  import('./MetricCharts.tsx').then((m) => {
    LoadedMetricCharts = m.MetricCharts
    return { default: m.MetricCharts }
  })
const LazyMetricCharts = lazy(loadMetricCharts)

/**
 * The component a mount draws a lazy chart with, chosen once for the mount's life: the loaded
 * module's when its chunk was in before the mount, so a server render or a remount draws at once,
 * and the lazy one when it was not, which renders at once too after its chunk lands. A later render
 * never swaps one for the other, since a new element type would mount a new chart and drop the
 * point the creator had selected on the old one (stillstats#209).
 */
function useChartOfMount<Props extends object>(
  loaded: ComponentType<Props> | null,
  lazyChart: ComponentType<Props>,
): ComponentType<Props> {
  const [chart] = useState(() => loaded ?? lazyChart)
  return chart
}

let LoadedLaunchChart: typeof import('./LaunchChart.tsx').LaunchChart | null = null
const loadLaunchChart = () =>
  import('./LaunchChart.tsx').then((m) => {
    LoadedLaunchChart = m.LaunchChart
    return { default: m.LaunchChart }
  })
const LazyLaunchChart = lazy(loadLaunchChart)

/** Preloads the lazy launch chart module (used by synchronous server-markup tests). */
export async function preloadLaunchChart(): Promise<void> {
  await loadLaunchChart()
}

/**
 * The summary's answer, or the API's refusal, which the view is built from at render, and the
 * change switch on the server when its read was sent (stillstats#279).
 */
type SummaryRead = {
  kind: 'read'
  body: ChannelSummaryAnswer | RefusalAnswer | ErrorAnswer
  /** The channel, query and currency read, so a refresh of the change fills only its own window. */
  key: string
} & SentWith

/**
 * The change switch on the server when a summary read is sent: whether it was on, so the answer
 * carries the earlier part, and how many turns off had landed, so an off since makes it stale.
 */
type SentWith = { compareOn: boolean; offsLanded: number }

/** Whether the server holds the change switch on this moment, as `confirmedNow` gives it. */
function serverCompareOn(confirmedNow: (() => Preferences) | undefined): boolean {
  return compareToEarlierRangeOf(confirmedNow?.() ?? {})
}

/**
 * Reads the summary's answer, with the change switch on the server as `sentWith` gives it as the
 * read is sent: a caller calls it once the saves before the read have settled (`settled()`), so the
 * server holds what `sentWith` finds. The view is built from it at render
 * (`summaryViewOf`), not here, so a change of the metric set, the RPM switch or the view reads
 * nothing again (stillstats#129): an add or a remove in edit mode keeps the grid drawn, and focus
 * where it is.
 */
async function readSummary(
  channelId: string,
  query: SummaryRequest,
  key: string,
  sentWith: () => SentWith,
): Promise<SummaryRead> {
  const sent = sentWith()
  return {
    kind: 'read',
    body: await readAnswer<ChannelSummaryAnswer>(
      `/api/channels/${channelId}/summary?${summaryQueryOf(query)}`,
    ),
    key,
    ...sent,
  }
}

/** Edit mode's part of the grid (`GridEdit`) and the draft's keys, one per layout card. */
export type SummaryEdit = GridEdit & { keys: readonly string[] }

/**
 * What the summary needs for the first run and the empty grid (stillstats#132): whether the
 * first-run choice shows, whether edit mode is offered at this width, whether it is on, and the
 * handlers of a pick, of "Start blank" and of the empty grid's "Add card".
 */
export interface SummaryStart {
  firstRun: boolean
  editOffered: boolean
  editing: boolean
  onChoose: (key: BuiltInLayoutKey) => void
  onStartBlank: () => void
  onAdd: (type: CardType) => void
}

/**
 * The summary's grid of the current layout's cards (`summaryGridOf`, stillstats#127), in its order
 * and at its widths: the cards of the saved metric set (`metricSetOf`), "Get more views", the
 * charts and the numbers table. The processed note is the controls bar's (stillstats#385), so none
 * sits under the charts. Each card's note, the note on the currency when revenue shows, the note on
 * the revenue tied to no format when there is any and the note on a paid channel's stored history,
 * is in its toggletip (`cardNoteOf`, stillstats#255), the line on other sources is in a revenue
 * heading's (`otherSourcesNoteOf`, stillstats#383), and an ended channel's note on its purge date,
 * with the subscribe-again link to Settings for its owner, follows the grid, so the screen's gap
 * puts it 1.5rem under the grid's last card. Each metric card and the Subscribers card is as tall
 * as the lines its type can show, a row as its tallest card (stillstats#257). At every screen size,
 * the cards toggle the charts that show while the layout holds the charts card (`useChartToggles`,
 * stillstats#290), the views card among them, whose views chart draws
 * beside the engaged views chart's views line (`summaryCharts`, stillstats#293, stillstats#481),
 * and the subscribers
 * gained card and the Subscribers card, whose net subscribers chart draws while the layout holds it
 * (stillstats#294), and the average view duration card (stillstats#295). The charts stack, and
 * the charts card's heading lists their toggles, in the order of the layout's cards
 * (`chartOrderOf`, stillstats#394), edit mode's draft included, so a card moved there moves its
 * chart at once, and the numbers table's value columns follow the same order (stillstats#397).
 * In edit mode the cards are no toggles, so a click on one focuses it for
 * moving and resizing and nothing saves until "Done", while the charts card's heading keeps its
 * toggles (stillstats#411).
 * The charts and the numbers table group their days by the grouping in force (stillstats#249), the
 * average view duration chart among them (stillstats#391), and the charts draw the earlier range's
 * line under their own while the cards show their change (stillstats#281), in Running total mode the
 * RPM and CTR charts keep each point's own rate (stillstats#382), and "Show numbers as" shows only
 * beside a chart it changes (stillstats#391).
 * Below 40rem with `phoneControls` on, outside edit mode, the grid takes the phone's chart-first
 * order (`chartFirstOrderOf`, stillstats#571) over the charts shown, so a press on a card under "Add
 * a chart" moves the card up beside its chart, and a second press moves it back.
 */
function SummaryFiguresView({
  view,
  route,
  navigate,
  onGiveRevenueConsent,
  edit,
  compare,
  phoneControls,
}: {
  view: Extract<SummaryView, { kind: 'figures' }>
  route: Route
  navigate: Navigate
  onGiveRevenueConsent: () => void
  edit: SummaryEdit | undefined
  /** Whether the cards hold the **Change** line's place (`changeShownOf`, stillstats#277). */
  compare: boolean
  /** Whether `release_phone_controls` is on (stillstats#568), which App reads. */
  phoneControls: boolean
}) {
  const { saved } = usePreferences()
  const phone = usePhoneLayout(phoneControls)
  const { cards } = layoutOf(saved)
  const chartsCard = cards.some(({ type }) => type === 'charts')
  // The charts and their toggles follow the layout's cards (stillstats#394).
  const chartOrder = chartOrderOf(cards)
  // The net subscribers chart draws only while the layout holds the Subscribers card (stillstats#294).
  const subscribersCard = subscribersCardIn(saved)
  const { choice, shown } = useChartToggles(
    route,
    navigate,
    view.daily,
    chartsCard,
    chartOrder,
    subscribersCard,
  )
  const Charts = useChartOfMount(LoadedMetricCharts, LazyMetricCharts)
  const canUpgrade = useCanUpgrade()
  const revenueDrawn = daysCarryRevenue(view.daily)
  const historyDrawn = daysCarryHistory(view.daily)
  // Each part is a card of its own in the grid, so each waits for the lazy chart chunk behind its
  // own boundary, holding its own placeholder's place (stillstats#146).
  const charts = (part: 'charts' | 'table') => {
    const props = {
      days: view.daily,
      total: view.total,
      route,
      navigate,
      shown,
      uploads: view.uploads,
      part,
      grouped: true,
      // The views chart (stillstats#293), and the subscriber charts (stillstats#294).
      summaryCharts: true,
      subscribersCard,
      netSubscribersEveryFormat: view.netSubscribersEveryFormat,
      // The charts card's heading toggles (stillstats#291).
      choice,
      // The view's earlier line is already null while the cards show no change, so one switch
      // takes both (stillstats#281).
      earlier: view.earlier,
      // The numbers table's columns follow the same order, whether or not the layout holds the
      // charts card (stillstats#397).
      chartOrder,
      // The average columns, each while its chart shows, which needs the charts card
      // (stillstats#636, stillstats#591).
      averages: chartsCard ? averageColumnsOf(shown) : [],
      // Below 40rem with the flag on, the charts' controls open in the Chart options sheet
      // (stillstats#572).
      phone,
    }
    return (
      <ChunkErrorBoundary resetKey={`${route.window}:${route.format}`}>
        <Suspense
          fallback={
            <MetricChartsPlaceholder
              route={route}
              part={part}
              revenueExpected={revenueDrawn}
              charts={chartOrder}
              subscribersCard={subscribersCard}
              historyExpected={historyDrawn}
              grouped
              bounds={view.bounds}
              phone={phone}
            />
          }
        >
          <Charts {...props} />
        </Suspense>
      </ChunkErrorBoundary>
    )
  }
  const purgeNote = view.purgeNote && (
    <p className="note">
      {view.purgeNote}
      {/* Only an owner who can subscribe sees the link: Settings' plan buttons are where they put
          the channel back on Pro. */}
      {canUpgrade && (
        <>
          {' '}
          <RouteLink route={routeToSettings(route)} navigate={navigate}>
            {endedText.openSettings}
          </RouteLink>
        </>
      )}
    </p>
  )
  const placed = summaryGridOf(
    layoutOf(saved),
    view,
    edit,
    edit
      ? undefined
      : {
          charts: !!choice?.charts.length,
          numbersTable: tableExpectedIn(metricSetOf(saved), revenueDrawn, historyDrawn),
        },
  )
  const chartFirst = phone && !edit ? chartFirstOrderOf(placed, shown, choice?.charts ?? []) : null
  const grid = (
    <SummaryGrid
      chartFirst={chartFirst !== null}
      items={chartFirst?.items ?? placed}
      edit={edit}
      compare={compare}
      addChart={
        chartFirst?.addChartKey != null
          ? { before: chartFirst.addChartKey, heading: addChartHeading }
          : undefined
      }
    >
      {({ type, card, width }) => {
        if (card) {
          return (
            <MetricCard
              card={card}
              columns={width}
              // In edit mode a click on a card focuses it for moving and resizing (stillstats#411).
              choice={edit ? undefined : choice}
              note={cardNoteOf(view, type)}
              onGiveRevenueConsent={onGiveRevenueConsent}
            />
          )
        }
        if (type === 'getMoreViews') return <ShortCard link={view.uploadLink} />
        if (type === 'charts') return charts('charts')
        if (type === 'numbersTable') return charts('table')
        return null
      }}
    </SummaryGrid>
  )
  // The purge note is the summary's last child, after the grid, in the signed-in screen's grid.
  return (
    <>
      {grid}
      {purgeNote}
    </>
  )
}

/**
 * The summary's place while its read is in flight: the grid of the current layout's places
 * (`summaryPlacesOf`), at the landed grid's places, so the page holds still when the cards land
 * (creator-analytics#509): a card's place for a metric card, the short card's for "Get more views",
 * and the charts' and the numbers table's each for its own. The history cards hold theirs too, as
 * they land with or without a stored history (stillstats#133). It holds the landed grid's section
 * gaps (stillstats#256), and each card's place is its type's height, as the landed
 * card is (stillstats#257), with the **Change** line's place where the landed cards hold it
 * (`compare`, stillstats#277). The charts' place holds the charts the saved choice shows
 * (stillstats#290), the revenue and RPM charts only with no `revenueMessage`, the sentence the page
 * expects the revenue card to land with in place of a number, whose card then holds the sentence's
 * own place (stillstats#309), the impressions and CTR charts only with `historyExpected`, as they land on no
 * free channel (stillstats#364) and in no window the stored history does not reach (stillstats#623),
 * and the net subscribers chart only with the Subscribers card in the layout,
 * in the order of the layout's cards, as they land (`chartOrderOf`, stillstats#394).
 * It holds the places of the grouping it expects to be in force (stillstats#357), and the
 * toolbar's with its "Group by" control. The numbers table's place holds the rows of that
 * grouping over the window that `bounds`, the channel's days from its last answer, start and end, when there is one (stillstats#336). The
 * charts' place holds no place for the processed note, the controls bar's (stillstats#385), and the
 * numbers table's none for the line on other sources, which a revenue heading holds instead
 * (stillstats#383).
 * Below 40rem with `phoneControls` on it holds the phone's chart-first order (stillstats#571) over
 * the charts it holds the places of (`chartsHeldOf`), with "Add a chart"'s place while a card under
 * it has a chart it expects to draw (`chartsExpectedOf`), so the cards land where their places were
 * whenever the charts it expects are the ones that draw.
 */
function ChannelSummaryPlaceholder({
  route,
  bounds,
  revenueMessage,
  historyExpected,
  compare,
  phoneControls,
}: {
  route: Route
  /** The sentence the revenue card is expected to show, or null for a number (`revenueMessageFor`). */
  revenueMessage: Card | null
  historyExpected: boolean
  compare: boolean
  bounds: RangeBounds | null
  phoneControls: boolean
}) {
  const { saved } = usePreferences()
  const phone = usePhoneLayout(phoneControls)
  const subscribersCard = subscribersCardIn(saved)
  // The charts' and their toggles' places follow the layout's cards, as they land (stillstats#394).
  const chartOrder = chartOrderOf(layoutOf(saved).cards)
  const revenueExpected = revenueMessage === null
  const metrics = metricSetOf(saved)
  const expected = chartsExpectedOf(
    metrics,
    revenueExpected,
    chartOrder,
    subscribersCard,
    historyExpected,
  )
  const places = summaryPlacesOf(layoutOf(saved), {
    charts: expected.length > 0,
    numbersTable: tableExpectedIn(metrics, revenueExpected, historyExpected),
  })
  const chartFirst = phone
    ? chartFirstOrderOf(
        places,
        chartsHeldOf(
          chartChoiceOf(route, saved),
          metrics,
          revenueExpected,
          chartOrder,
          subscribersCard,
          historyExpected,
        ),
        expected,
      )
    : null
  return (
    <div className="placeholders" aria-busy="true">
      <SummaryGrid
        chartFirst={chartFirst !== null}
        items={chartFirst?.items ?? places}
        compare={compare}
        addChart={
          chartFirst?.addChartKey != null
            ? { before: chartFirst.addChartKey, heading: addChartHeading, held: true }
            : undefined
        }
      >
        {({ type }) =>
          type === 'getMoreViews' ? (
            <ShortCardPlace />
          ) : type === 'charts' || type === 'numbersTable' ? (
            <MetricChartsPlaceholder
              route={route}
              part={type === 'charts' ? 'charts' : 'table'}
              revenueExpected={revenueExpected}
              charts={chartOrder}
              subscribersCard={subscribersCard}
              historyExpected={historyExpected}
              grouped
              bounds={bounds}
              phone={phone}
            />
          ) : type === 'revenue' && revenueMessage ? (
            <dl className="placeholder-message" inert>
              <MetricCard
                card={compare ? { ...revenueMessage, change: null } : revenueMessage}
                onGiveRevenueConsent={() => {}}
              />
            </dl>
          ) : (
            <Placeholder shape="card" />
          )
        }
      </SummaryGrid>
    </div>
  )
}

/**
 * The summary's place in a window after publish, drawn from the video list's answer, never a
 * summary: under "Publish day" the top by publish day engaged views, and under the other windows
 * the launch chart of the list's page. While the list is read, their placeholder; for a refused or
 * empty list, nothing, as the list says so itself. An answer of another channel or window than the
 * one on view is one the list is about to replace, so it holds the placeholder too. It hands the
 * launch chart the list's marked row (`markedVideoId`), which made the mark (`markedBy`), and
 * `onMark`, so the chart and its legend, the list, name one video. Without engaged views in the
 * metric set (`metrics`), as in Revenue only, it holds nothing, since both show engaged views
 * (`summaryPlaceOf`, stillstats#102). The processed note is the controls bar's (stillstats#385), so
 * neither it nor its placeholder holds the note.
 */
function AfterPublishPlace({
  channel,
  route,
  navigate,
  list,
  markedVideoId,
  markedBy,
  onMark,
  metrics,
}: {
  channel: ListedChannel | null
  route: Route
  navigate: Navigate
  list: SummaryPlaceList
  markedVideoId: string | null
  markedBy: ListMark['by'] | null
  onMark: (videoId: string | null) => void
  metrics: MetricSet
}) {
  const Chart = useChartOfMount(LoadedLaunchChart, LazyLaunchChart)
  const { window } = route
  const channelId = channel === null ? null : channel.id
  if (list.kind === 'none' || summaryShownFor(window)) return null
  if (summaryPlaceOf(window, metrics) === 'empty') return null
  if (list.kind === 'reading' || list.channelId !== channelId || list.answer.window !== window) {
    return <AfterPublishPlaceholder route={route} channel={channel} />
  }
  if (window === 'first1') {
    return (
      <PublishDayTop videos={list.answer.publishDayTop ?? []} route={route} navigate={navigate} />
    )
  }
  return (
    <ChunkErrorBoundary resetKey={`${route.window}:${route.format}`}>
      <Suspense fallback={<AfterPublishPlaceholder route={route} channel={channel} />}>
        <Chart
          videos={list.answer.videos}
          window={window}
          route={route}
          navigate={navigate}
          markedVideoId={markedVideoId}
          markedBy={markedBy}
          onMark={onMark}
        />
      </Suspense>
    </ChunkErrorBoundary>
  )
}

/**
 * YouTube's own totals for the channel over the route's window and format as cards, each with its
 * notes in its toggletip, and its charts; the purge note ends the summary (stillstats#255), and the
 * processed note is the controls bar's (stillstats#385). In a window after publish it asks the API
 * for nothing, and in its place shows the launch chart or, under "Publish day", the top by publish
 * day engaged views, both from the video list's answer (`list`). The list's row marked (`markedVideoId`) accents its
 * line, and a line selected on the chart marks its row (`onMark`); the chart shows its own
 * selection only while the mark is the chart's (`markedBy`). It reads again when the saved currency
 * changes, and only once every save made so far has settled, so revenue never comes back in the
 * currency before the change. With no channel yet, while the channels are read, it holds the
 * summary's place and reads nothing. In edit mode (`edit`, stillstats#129) the grid's cards are
 * focusable, each with its remove control; the placeholder and a refusal carry no edit controls.
 * Where the summary shows, App's `start` (stillstats#132) puts "Choose a layout" in its whole place
 * on a first run, while the summary is still read behind it, so a pick draws its cards at once; and
 * when the layout on view, edit mode's draft included, holds no cards, the empty grid's "Add card"
 * and "Choose default layout" above the grid, kept mounted while the summary is read, so focus in
 * them is not lost when it lands. Without `start`, as outside App, neither shows. While the layout is
 * not known (`layoutKnown`), its place is an empty space a window tall, in every window: a guessed
 * layout's places would be taken away again for a creator with another layout, or with none, whose
 * summary is the first-run choice (stillstats#107, stillstats#183).
 */
export function ChannelSummaryFigures({
  channel,
  route,
  navigate,
  onGiveRevenueConsent,
  list,
  markedVideoId,
  markedBy,
  onMark,
  edit,
  start,
  bounds = null,
  onBounds,
  historyReadable = null,
  phoneControls = false,
}: {
  channel: ListedChannel | null
  route: Route
  navigate: Navigate
  /**
   * Whether `release_phone_controls` is on (stillstats#568), which App reads: off when absent.
   * Below 40rem with it on, the summary takes the phone's chart-first order (stillstats#571).
   */
  phoneControls?: boolean | undefined
  /** Edit mode's handlers and the draft's keys, while the creator edits the layout. */
  edit?: SummaryEdit | undefined
  /** The first-run choice and the empty grid's state and handlers, which App gives. */
  start?: SummaryStart | undefined
  /**
   * The channel's days from its last answer on this page load, the summary's or the video list's,
   * which App keeps for the channel on view (`useChannelBounds`), or none yet: where the numbers
   * table's place starts and ends a window under a grouping (stillstats#336). None when absent, as
   * outside App.
   */
  bounds?: RangeBounds | null | undefined
  /** Takes the channel's days from each summary that lands for the window on view. */
  onBounds?: ((bounds: RangeBounds) => void) | undefined
  /**
   * Whether the channel's stored history may be read (`historyReadableOf`), or null while the page
   * does not know, as outside App: the placeholder then holds the history charts' places.
   */
  historyReadable?: boolean | null | undefined
  /** Opens the revenue consent screen for the channel on view. */
  onGiveRevenueConsent: () => void
  /** What the video list shows, which the summary's place draws in a window after publish. */
  list: SummaryPlaceList
  /** The video whose list row is hovered or whose line is selected, or null. */
  markedVideoId: string | null
  /** Which made the mark, a row hover or a line selected on the chart, or null with no mark. */
  markedBy: ListMark['by'] | null
  onMark: (videoId: string | null) => void
}) {
  const channelId = channel === null ? null : channel.id
  const { window, range, format } = route
  const { saved, layoutKnown = true, confirmed, confirmedNow, settled } = usePreferences()
  // The uploads follow the video list's visibility switch, so a change of it reads again.
  const visibility = visibilityOf(route, saved)
  const summary = summaryRequestOf(route, visibility)
  const compare = changeShownOf(window, saved)
  // The cards' place follows `compare`, the creator's choice as it shows; the change follows the
  // server's. Each answer carries the switch on the server as its read was sent (`SentWith`). Its
  // change shows while the creator has the switch on, the server has it on now and had it on when
  // the read was sent, no turn off is out, and no off has landed since. A turn off's save may land,
  // so the change shows nothing until it has settled; one that fails shows the change it kept
  // (stillstats#279).
  const confirmedCompare = changeShownOf(window, confirmed ?? saved)
  const [compareOffs, setCompareOffs] = useState({
    compare,
    offs: 0,
    offsSettled: 0,
    offsLanded: 0,
  })
  if (compare !== compareOffs.compare) {
    setCompareOffs({
      ...compareOffs,
      compare,
      offs: compareOffs.offs + (compare ? 0 : 1),
    })
  }
  // The offs landed so far, as a read sent once the saves before it have settled finds them, which
  // can be before the render that shows the last one.
  const offsLandedNow = useRef(0)
  useEffect(() => {
    const offs = compareOffs.offs
    if (offs === 0) return
    void settled().then(() => {
      if (!serverCompareOn(confirmedNow)) offsLandedNow.current += 1
      setCompareOffs((now) => ({
        ...now,
        offsSettled: Math.max(now.offsSettled, offs),
        offsLanded: offsLandedNow.current,
      }))
    })
  }, [compareOffs.offs, settled, confirmedNow])
  const offPending = compareOffs.offsSettled < compareOffs.offs
  const [sentWith] = useState(
    () => (): SentWith => ({
      compareOn: serverCompareOn(confirmedNow),
      offsLanded: offsLandedNow.current,
    }),
  )
  // The cards are built from the answer at render, so a change of the RPM switch, the metric set or
  // the view builds them again and reads nothing. The metric set is a shared set (`metricSetOf`),
  // the same object while it holds the same metrics, so the view is built again only when it changes.
  const adsAndPremiumOnly = rpmAdsAndPremiumOnlyOf(saved)
  const metrics = metricSetOf(saved)
  // The view the "Get more views" event reports, for that event alone (`studio_link_opened`).
  const studioLinkView = studioLinkViewOf(saved)
  const readKey =
    summary && channelId !== null
      ? `${channelId}?${summaryQueryOf(summary)}&currency=${currencyOf(saved)}`
      : ''
  const [read, setRead] = useViewInSavedCurrency<SummaryRead>(
    summary && channelId !== null ? () => readSummary(channelId, summary, readKey, sentWith) : null,
    [channelId, window, range?.from, range?.to, format, visibility],
  )
  const compareShown = compare && confirmedCompare && !offPending
  const answerCarriesChange =
    read?.kind === 'read' && read.compareOn && read.offsLanded === compareOffs.offsLanded
  // The switch never cancels or repeats the window's read above, which waits only for the saves out
  // when the window changed, as every read does (`useViewInSavedCurrency`). A turn on
  // the server has confirmed reads the summary again for its earlier part, with the cards kept,
  // once the window's answer has landed: the refresh is owed while that answer cannot show the
  // change, held back while the switch shows off, and started again when it shows on, as a failed
  // off puts it. A refresh that fails keeps the cards, with no change line (stillstats#279).
  const refreshOwed =
    compareShown && read?.kind === 'read' && read.key === readKey && !answerCarriesChange
  // The refresh out, by the window and the offs landed it was owed for, and whether one is still
  // owed and for which window, as the refresh finds them once the saves before it have settled. Each
  // holds the setter of its read, which tells a window from the same one left and returned to.
  const refreshing = useRef<{
    key: string
    offsLanded: number
    setRead: typeof setRead
  } | null>(null)
  const refreshNow = useRef({ owed: refreshOwed, key: readKey, setRead })
  useEffect(() => {
    refreshNow.current = { owed: refreshOwed, key: readKey, setRead }
  })
  // An off does not cancel a refresh already sent, so an off that fails shows that refresh's change
  // rather than reading again; one not sent yet is not sent while the switch shows off.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `readKey` names the channel and query the refresh reads
  useEffect(() => {
    if (!refreshOwed || !summary || channelId === null) return
    const refresh = { key: readKey, offsLanded: compareOffs.offsLanded, setRead }
    const out = refreshing.current
    if (
      out?.key === refresh.key &&
      out.offsLanded === refresh.offsLanded &&
      out.setRead === refresh.setRead
    ) {
      return
    }
    refreshing.current = refresh
    void settled().then(async () => {
      if (
        !refreshNow.current.owed ||
        refreshNow.current.key !== readKey ||
        refreshNow.current.setRead !== setRead
      ) {
        if (refreshing.current === refresh) refreshing.current = null
        return
      }
      const refreshed = await readSummary(channelId, summary, readKey, sentWith)
      if (refreshing.current === refresh) refreshing.current = null
      // A refusal or an error arrives as the answer (`readAnswer`), so only a summary replaces the
      // one on view, only for the window still on view and not left since, and only if no off has
      // landed since it was sent: such an answer cannot show the change, and a later refresh's may
      // already be on view.
      if (
        refreshed.key === refreshNow.current.key &&
        refreshNow.current.setRead === setRead &&
        refreshed.offsLanded === offsLandedNow.current &&
        !('refusal' in refreshed.body) &&
        !('error' in refreshed.body)
      ) {
        setRead(refreshed)
      }
    })
  }, [refreshOwed, readKey, compareOffs.offsLanded, settled, setRead])
  const view = useMemo<SummaryView | null>(
    () =>
      read?.kind === 'read'
        ? summaryViewOf(read.body, undefined, {
            adsAndPremiumOnly,
            metrics,
            view: studioLinkView,
            // An answer that cannot show the change keeps its place held (`compare` below) until
            // one that can lands.
            compare: compareShown && answerCarriesChange,
          })
        : read,
    [read, adsAndPremiumOnly, metrics, studioLinkView, compareShown, answerCarriesChange],
  )

  const landed = useRangeFallback(view, route, navigate)
  // What the next placeholder reads of the channel: its days, its stored history
  // (`historyExpectedIn`), and the revenue card as it landed (`revenueMessageFor`).
  useEffect(() => {
    if (landed?.kind !== 'figures' || read?.kind !== 'read' || read.key !== readKey) return
    if (channelId === null) return
    onBounds?.(landed.bounds)
    // Figures land from a summary alone.
    rememberHistoryOf(channelId, (read.body as ChannelSummaryAnswer).history)
    const revenueCard = landed.cards.find(({ type }) => type === 'revenue')
    if (revenueCard) rememberRevenueOf(channelId, revenueCard)
  }, [landed, read, readKey, onBounds, channelId])
  const shown = summary !== null
  // Preload the chart library chunk in the background once the screen mounts so it lands alongside
  // the summary response without delaying first paint or the video list.
  useEffect(() => {
    if (shown) void loadMetricCharts().catch(() => {})
  }, [shown])
  const layout = layoutOf(saved)
  if (shown && start?.firstRun) {
    return (
      <LayoutChoice
        blankOffered={start.editOffered}
        onChoose={start.onChoose}
        onStartBlank={start.onStartBlank}
      />
    )
  }
  return (
    <>
      <LoadingStatus text={shown && !landed ? loadingText.channel : null} />
      {shown && start && layout.cards.length === 0 && (
        <EmptyGrid
          layout={layout}
          addOffered={start.editOffered}
          editing={start.editing}
          onAdd={start.onAdd}
          onChoose={start.onChoose}
          onStartBlank={start.onStartBlank}
        />
      )}
      {!layoutKnown ? (
        <div className="summary-layout-unknown" aria-busy="true" />
      ) : !shown ? (
        <AfterPublishPlace
          channel={channel}
          route={route}
          navigate={navigate}
          list={list}
          markedVideoId={markedVideoId}
          markedBy={markedBy}
          onMark={onMark}
          metrics={metrics}
        />
      ) : !landed ? (
        <ChannelSummaryPlaceholder
          route={route}
          bounds={bounds}
          revenueMessage={revenueMessageFor(channel)}
          historyExpected={historyExpectedIn(route, channelId, historyReadable, bounds)}
          compare={compare}
          phoneControls={phoneControls}
        />
      ) : landed.kind === 'refused' ? (
        <p role="alert">{landed.message}</p>
      ) : (
        <SummaryFiguresView
          view={landed}
          route={route}
          navigate={navigate}
          onGiveRevenueConsent={onGiveRevenueConsent}
          edit={edit}
          compare={compare}
          phoneControls={phoneControls}
        />
      )}
    </>
  )
}
