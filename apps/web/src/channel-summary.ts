import type {
  ChannelDay,
  ChannelRevenue,
  ChannelSummaryAnswer,
  EarlierMatch,
  ErrorAnswer,
  MetricCardType,
  RangeBounds,
  RefusalAnswer,
  RevenueAmounts,
  SummaryRequest,
  SummaryUpload,
  SummaryWindow,
  VideoWindow,
  ViewPreference,
  Visibility,
} from '@creator-analytics/api-types'
import {
  averageViewDurationChangeOf,
  averageViewedChangeOf,
  type ChangeFigure,
  changeLineOf,
  countChangeOf,
  ctrChangeOf,
  earlierWordsOf,
  impressionsChangeOf,
  revenueChangeOf,
  watchHoursChangeOf,
} from './card-change.ts'
import {
  averageViewDurationCardOf,
  averageViewedCardOf,
  type Card,
  type CardOptions,
  ctrCardOf,
  engagedViewsCardOf,
  impressionsCardOf,
  revenueCardOf,
  revenueReportedIn,
  subscribersCardOf,
  subscribersGainedCardOf,
  unheldHistoryCardsOf,
  viewsCardOf,
  watchHoursCardOf,
  withoutRevenue,
} from './cards.ts'
import { boundsOf } from './custom-range.ts'
import {
  daysCarryHistory,
  historyNoteOf,
  historyPartialOf,
  historyPendingText,
  impressionsOf,
  purgeNoteOf,
} from './history.ts'
import { withNetSubscribersOf } from './metric-charts.ts'
import { everyMetric, historyShownIn, type MetricSet } from './metric-set.ts'
import type { ViewsTotal } from './numbers-table.ts'
import { heldDaysLabelOf } from './processing.ts'
import { isRangeRefusal, type RefusedRangeView, refusalMessageOf } from './refusals.ts'
import { noFormatNoteOf, revenueText } from './revenue.ts'
import { isWindowAfterPublish, type Route } from './route.ts'
import { type StudioLink, uploadLinkOf } from './studio-links.ts'
import type { SummaryDay } from './views-chart.ts'

/**
 * A window after publish runs from each video's own publish day, and a channel has none, so the
 * summary shows in lifetime and the calendar windows only. In a window after publish, the launch
 * chart, or under "Publish day" the top by publish day engaged views, takes its place, from the
 * video list's answer.
 */
export function summaryShownFor(window: VideoWindow): window is SummaryWindow {
  return !isWindowAfterPublish(window)
}

/**
 * What the summary's place holds in a window and the metric set (stillstats#124): the summary in
 * lifetime, the calendar windows and a custom range; in a window after publish, the launch chart or
 * "Publish day" (`summaryShownFor`) when the set holds engaged views, which both show, and nothing
 * without them, as in Revenue only (stillstats#102).
 */
export function summaryPlaceOf(
  window: VideoWindow,
  metrics: MetricSet,
): 'summary' | 'after-publish' | 'empty' {
  if (summaryShownFor(window)) return 'summary'
  return metrics.has('engagedViews') ? 'after-publish' : 'empty'
}

/**
 * The summary a route reads, with the visibility in force (`visibilityOf`), which its uploads
 * follow as the video list does, or none in a window after publish (`summaryShownFor`).
 */
export function summaryRequestOf(route: Route, visibility: Visibility): SummaryRequest | null {
  const { format } = route
  if (route.window === 'custom') {
    return { window: route.window, range: route.range, format, visibility }
  }
  return summaryShownFor(route.window) ? { window: route.window, format, visibility } : null
}

/**
 * One of the summary's metric cards, under the card type that draws it, so the grid finds it by its
 * type whatever the layout's order and widths (stillstats#127).
 */
export type SummaryCard = Card & { type: MetricCardType }

export type SummaryView =
  | {
      kind: 'figures'
      /**
       * The cards of the metric set, each under its card type. They depend only on the metric set,
       * the RPM switch and the answer, never on the layout's order or widths, so a card moved or
       * resized reads nothing again.
       */
      cards: SummaryCard[]
      /**
       * The Subscribers card, the channel's subscriber total (stillstats#152), whatever the metric
       * set: it shows no metric, so it is built for any layout that holds it.
       */
      subscribersCard: Card
      /**
       * "Get more views", a short card of its own under the cards in every state of the revenue
       * card (stillstats#100, stillstats#123).
       */
      uploadLink: StudioLink
      /** The note under the cards on the revenue tied to no video or format, when there is any. */
      noFormatNote: string | null
      /**
       * The note under the cards on how YouTube converts revenue into the creator's currency, when
       * the summary shows revenue.
       */
      currencyNote: string | null
      /**
       * The note on a paid channel's stored history: its newest day, and its start when the range
       * starts before it. Null without the history.
       */
      historyNote: string | null
      /**
       * The note on an ended channel's history: the channel is no longer on Pro, and the day
       * the history is deleted on. Null for any other channel.
       */
      purgeNote: string | null
      /**
       * The note on a Pro channel whose history holds no day yet, that it is on its way, whatever
       * the metric set (stillstats#835). Null for any other channel.
       */
      historyPendingNote: string | null
      /**
       * The days the charts draw, each with its net subscribers when it carries subscribers
       * (`withNetSubscribersOf`, stillstats#294): with a format chosen, the whole channel's.
       */
      daily: SummaryDay[]
      /**
       * Whether the net subscribers count every format while a format is chosen, so the net
       * subscribers chart notes it (stillstats#294).
       */
      netSubscribersEveryFormat: boolean
      /**
       * The earlier range's days the charts' earlier line draws, laid as `daily` is, and the
       * line's name, "Previous 28 days" (stillstats#281): with the comparison on (`compare`) and
       * the answer carrying the earlier days, else null.
       */
      earlier: EarlierLine | null
      total: ViewsTotal
      bounds: RangeBounds
      /**
       * The uploads of the window, newest first, which the upload markers show, or null while the
       * API is still reading the channel's list (stillstats#883).
       */
      uploads: SummaryUpload[] | null
    }
  | { kind: 'refused'; message: string }
  | RefusedRangeView

/**
 * The charts' earlier line (stillstats#281): the earlier range's days, oldest first, its name, and
 * how its days match the range's, by which the charts pair them (stillstats#534): none for the same
 * number of days just before, day k on day k.
 */
export interface EarlierLine {
  days: SummaryDay[]
  name: string
  match?: EarlierMatch
}

/**
 * The summary's query: a custom range's start and end after the window. Every format leaves the
 * format out, which the API reads as `all`, and public uploads leave the visibility out, which the
 * API reads as `public`. The API answers this query with its uploads, however long they take.
 */
export function summaryQueryOf({
  window,
  range,
  format,
  visibility,
}: SummaryRequest): URLSearchParams {
  const query = new URLSearchParams({ window, ...range })
  if (format !== 'all') query.set('format', format)
  if (visibility !== 'public') query.set('visibility', visibility)
  return query
}

/**
 * The query the page first reads a summary with (stillstats#883): `summaryQueryOf`, with the
 * uploads only when the API has their list in its cache. Without it, every format's summary answers
 * its numbers at once and `uploadsPending`, and `markersQueryOf` then reads the uploads. The API's
 * preload of the page's first read (`preloadUrlsFor`) writes the same query.
 */
export function numbersFirstQueryOf(summary: SummaryRequest): URLSearchParams {
  const query = summaryQueryOf(summary)
  query.set('uploads', 'when-cached')
  return query
}

/**
 * The query for the uploads alone of a summary that answered `uploadsPending` (stillstats#883), or
 * null with no day to mark. It names the days answered, since a calendar window moves on when
 * Google processes a day or Pacific midnight passes between the two requests. Lifetime keeps its
 * window, and so does a new channel's whose last day is past the last processed one, which the API
 * takes no custom range to: both start on the creation day, which never moves, and an upload past
 * the charts' days draws no marker.
 */
export function markersQueryOf(
  { window, format, visibility }: SummaryRequest,
  {
    daily,
    lastProcessedDay,
  }: Pick<ChannelSummaryAnswer, 'lastProcessedDay'> & { daily: readonly { day: string }[] },
): URLSearchParams | null {
  const [from, to] = [daily.at(0)?.day, daily.at(-1)?.day]
  if (from === undefined || to === undefined) return null
  const query = summaryQueryOf(
    window !== 'custom' && (window === 'lifetime' || to > lastProcessedDay)
      ? { window, format, visibility }
      : { window: 'custom', range: { from, to }, format, visibility },
  )
  query.set('uploads', 'only')
  return query
}

/**
 * The revenue the numbers table's total row ends on, all of it but the no-format and every-format
 * amounts, and the currency it is in.
 */
function sourcesOf({
  noFormatRevenue: _,
  everyFormatRevenue: __,
  ...sources
}: ChannelRevenue): RevenueAmounts & Pick<ChannelRevenue, 'currency'> {
  return sources
}

/**
 * The summary's options: the card's options, the RPM switch and the metric set (stillstats#124),
 * the view the "Get more views" event reports (stillstats#101), for that event alone: nothing the
 * summary shows reads it (stillstats#125), and `compare`, whether the cards hold their **Change**
 * line (`changeShownOf`, stillstats#277), which they show only then, whatever the answer holds.
 * Off by default.
 */
export type SummaryOptions = CardOptions & { view?: ViewPreference; compare?: boolean }

/**
 * What the summary shows for the API's answer (`SummaryView`). The metric set (`metrics`,
 * stillstats#124) decides which cards it holds, in one fixed order the layout then places, and the
 * RPM line needs engaged views in the set too.
 */
export function summaryViewOf(
  body: ChannelSummaryAnswer | RefusalAnswer | ErrorAnswer,
  locale?: string,
  options: SummaryOptions = {},
): SummaryView {
  if (isRangeRefusal(body)) return { kind: 'invalid-range' }
  if ('refusal' in body || 'error' in body) {
    return { kind: 'refused', message: refusalMessageOf(body, 'the channel summary') }
  }
  const { revenue } = body
  // A monetized channel's format can earn nothing, such as Live on a channel that never streams, so
  // one format's days cannot say whether YouTube reports revenue for the channel; its revenue in
  // every format over the window can.
  const revenueShown =
    !revenue.refusal &&
    (body.format === 'all' ? revenueReportedIn(body.daily) : revenue.everyFormatRevenue !== 0)
  const { adsAndPremiumOnly = false, metrics = everyMetric, compare = false } = options
  // The change line of a comparing card, with the comparison on and an earlier range answered.
  const earlier = compare ? body.earlier : undefined
  const changeOf = (figure: ChangeFigure) =>
    earlier ? { change: changeLineOf(earlier, figure, locale) } : {}
  const cards: SummaryCard[] = []
  if (metrics.has('engagedViews')) {
    cards.push({
      type: 'engagedViews',
      ...engagedViewsCardOf(body, locale),
      ...changeOf(countChangeOf('engagedViews', body.engagedViews)),
    })
  }
  if (metrics.has('watchTime')) {
    cards.push({
      type: 'watchTime',
      ...watchHoursCardOf(body.estimatedMinutesWatched, locale),
      ...changeOf(watchHoursChangeOf(body.estimatedMinutesWatched)),
    })
  }
  if (metrics.has('revenue')) {
    const card = revenueCardOf(revenue, body.engagedViews, revenueShown, locale, {
      adsAndPremiumOnly,
      metrics,
    })
    // A card with no figure of its own, a sentence in its place, keeps its change line empty.
    const change =
      card.message || revenue.refusal
        ? earlier && { change: null }
        : changeOf(revenueChangeOf(revenue.estimatedRevenue, revenue.currency))
    cards.push({ type: 'revenue', ...card, ...change })
  }
  if (metrics.has('views')) {
    cards.push({
      type: 'views',
      ...viewsCardOf(body.views, locale),
      ...changeOf(countChangeOf('views', body.views)),
    })
  }
  if (metrics.has('subscribersGained')) {
    cards.push({
      type: 'subscribersGained',
      ...subscribersGainedCardOf(body.subscribersGained, locale),
      ...changeOf(countChangeOf('subscribersGained', body.subscribersGained)),
    })
  }
  if (metrics.has('averageViewDuration')) {
    cards.push({
      type: 'averageViewDuration',
      ...averageViewDurationCardOf(body.averageViewDuration, locale),
      ...(body.views === 0
        ? earlier && { change: null }
        : changeOf(averageViewDurationChangeOf(body.averageViewDuration))),
    })
  }
  // YouTube's own average view percentage (stillstats#634), which an answer from the previous API
  // image leaves out, and so the card, rather than show a number YouTube never gave. With no views
  // in the range it keeps its change line empty, as the average view duration card does.
  if (metrics.has('averageViewPercentage') && typeof body.averageViewPercentage === 'number') {
    cards.push({
      type: 'averageViewPercentage',
      ...averageViewedCardOf(body.averageViewPercentage, locale),
      ...(body.views === 0
        ? earlier && { change: null }
        : changeOf(averageViewedChangeOf(body.averageViewPercentage))),
    })
  }
  const { history } = body
  const historyShown = historyShownIn(metrics)
  if (historyShown) {
    // With no stored history, as on a free channel, the cards say none is stored (stillstats#133).
    const partial = history ? historyPartialOf(body.daily, history) : null
    const held = history && daysCarryHistory(body.daily)
    // A history card with no figure of its own, a sentence in its place, keeps its change line
    // empty, as does one whose range the history lacks a day of against an earlier range it holds:
    // no change is worked out from part of a range (stillstats#245). Days at the range's end it
    // lacks are the one exception, while they are its lag: the API then counts the earlier range
    // through the date matching the newest day held, day 1 to day 1 for equal days and by date for
    // a calendar match (Nick, 2026-12-09, stillstats#278; stillstats#533). They are no lag while
    // the history holds a later day, a gap as of a Free period, or for an ended channel, whose
    // history delivers no more days.
    const earlierHeld = earlier?.totals?.history && !earlier.totals.history.refusal
    const newestHeld = body.daily.findLast((day) => impressionsOf(day) !== null)?.day
    const lastDay = body.daily.at(-1)?.day
    const endNotLag =
      history !== undefined &&
      newestHeld !== undefined &&
      lastDay !== undefined &&
      newestHeld < lastDay &&
      (history.newestDay > newestHeld || history.purgeDate !== undefined)
    const heldDays = body.daily.filter((day) => impressionsOf(day) !== null).length
    const lagCompared =
      earlierHeld && partial === null && !endNotLag && heldDays < body.daily.length
    const counted = lagCompared ? heldDaysLabelOf(heldDays, body.daily.length) : partial
    const [impressionsCard, ctrCard] = held
      ? [impressionsCardOf(history, counted, locale), ctrCardOf(history, counted, locale)]
      : unheldHistoryCardsOf()
    const historyChangeOf = (card: Card, figure: ChangeFigure | null) =>
      card.message || !figure || ((partial !== null || endNotLag) && earlierHeld)
        ? earlier && { change: null }
        : changeOf(figure)
    if (impressionsCard && metrics.has('impressions')) {
      cards.push({
        type: 'impressions',
        ...impressionsCard,
        ...historyChangeOf(impressionsCard, held ? impressionsChangeOf(history.impressions) : null),
      })
    }
    if (ctrCard && metrics.has('ctr')) {
      const ctr = held && history.ctr !== null ? ctrChangeOf(history.ctr) : null
      cards.push({ type: 'ctr', ...ctrCard, ...historyChangeOf(ctrCard, ctr) })
    }
  }
  // The earlier days are laid as the range's own are: revenue only where the revenue card shows it,
  // and net subscribers from their own days. With a format chosen, their whole channel's
  // subscribers are no read of theirs, so they carry none, and the net subscribers chart draws no
  // earlier line.
  const chartDaysOf = (
    days: ChannelDay[],
    everyFormatSubscribers?: ChannelSummaryAnswer['everyFormatSubscribers'],
  ) =>
    withNetSubscribersOf(
      revenueShown ? days : days.map(withoutRevenue),
      everyFormatSubscribers,
      body.format,
    )
  // The earlier line draws every earlier range the cards compare, its days paired with the range's
  // by matching date where it matches by the calendar (stillstats#534), so the line's days are the
  // card's days.
  const earlierLine: EarlierLine | null = earlier?.daily
    ? {
        days: chartDaysOf(earlier.daily),
        name: earlierWordsOf(earlier, locale).title,
        ...(earlier.match ? { match: earlier.match } : {}),
      }
    : null
  return {
    kind: 'figures',
    cards,
    subscribersCard: subscribersCardOf(body.subscriberTotal, locale),
    uploadLink: uploadLinkOf('summary_card', options.view ?? 'everything'),
    noFormatNote:
      revenueShown && metrics.has('revenue')
        ? noFormatNoteOf(revenue.noFormatRevenue, revenue.currency, locale)
        : null,
    currencyNote: revenueShown && metrics.has('revenue') ? revenueText.currencyNote : null,
    historyNote: history && historyShown ? historyNoteOf(body.daily, history, locale) : null,
    purgeNote: history ? purgeNoteOf(history, locale) : null,
    historyPendingNote: body.historyPending ? historyPendingText : null,
    daily: chartDaysOf(body.daily, body.everyFormatSubscribers),
    netSubscribersEveryFormat: body.format !== 'all' && body.everyFormatSubscribers !== undefined,
    earlier: earlierLine,
    total: {
      engagedViews: body.engagedViews,
      views: body.views,
      estimatedMinutesWatched: body.estimatedMinutesWatched,
      // YouTube's own figures for the range, as the cards show them, for the average columns' total
      // row (stillstats#636, stillstats#591); an answer from before the field carries no percentage.
      averageViewDuration: body.averageViewDuration,
      ...(typeof body.averageViewPercentage === 'number'
        ? { averageViewPercentage: body.averageViewPercentage }
        : {}),
      ...(revenueShown ? sourcesOf(revenue) : {}),
      ...(history
        ? { impressions: history.impressions, ctr: history.ctr, firstDay: history.firstDay }
        : {}),
    },
    bounds: boundsOf(body),
    uploads: body.uploads ?? null,
  }
}
