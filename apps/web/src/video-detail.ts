import {
  type ChartCard,
  type ErrorAnswer,
  pacificDayOf,
  type RefusalAnswer,
  type VideoDay,
  type VideoDetailAnswer,
  type VideoHistory,
  type VideoRevenue,
  type WindowChoice,
} from '@creator-analytics/api-types'
import {
  type Card,
  type CardOptions,
  ctrCardOf,
  engagedViewsCardOf,
  impressionsCardOf,
  noRevenueCardOf,
  revenueCardOf,
  revenueReportedIn,
  watchHoursCardOf,
  withoutRevenue,
} from './cards.ts'
import type { Figure } from './Figures.tsx'
import { everyMetric, type MetricSet } from './metric-set.ts'
import type { ViewsTotal } from './numbers-table.ts'
import { partialLabelOf } from './processing.ts'
import { isRangeRefusal, type RefusedRangeView, refusalMessageOf } from './refusals.ts'
import { revenueText } from './revenue.ts'
import type { SincePublishKnown } from './since-publish.ts'
import { averageViewedColumn, subscribersGainedColumn } from './video-list.ts'

export type VideoDetailView =
  | { kind: 'detail'; answer: VideoDetailAnswer }
  | { kind: 'refused'; message: string }
  | RefusedRangeView

/**
 * The charts a video's detail screen draws (stillstats#292), in the
 * order of the screen's own cards (`headlineOf`, stillstats#394), which is also the fixed chart
 * order: engaged views, watch hours, revenue and RPM, which rides on the revenue card. A video's days carry no stored
 * history, so the impressions and CTR charts never draw there, and no other chart joins them (the
 * epic stillstats#246 leaves per-video charts out). A chosen chart outside these is skipped there.
 */
export const detailCharts: readonly ChartCard[] = ['engagedViews', 'watchTime', 'revenue', 'rpm']

/** The query the detail is read with: the window, and a custom range's start and end after it. */
export function videoDetailQueryOf({ window, range }: WindowChoice) {
  return new URLSearchParams({ window, ...range })
}

/**
 * What the detail screen shows for the API's answer: the video, or a refusal's text, or for a
 * custom range refused for its bounds, the fall back to the last 28 days.
 */
export function videoDetailViewOf(
  body: VideoDetailAnswer | RefusalAnswer | ErrorAnswer,
): VideoDetailView {
  if ('video' in body) return { kind: 'detail', answer: body }
  if (isRangeRefusal(body)) return { kind: 'invalid-range' }
  return {
    kind: 'refused',
    // Approved word for word in creator-analytics#55. Change it only with Nick.
    message: refusalMessageOf(body, 'the video', {
      video_not_found: 'This video is not on this channel.',
    }),
  }
}

/**
 * The view the screen shows for `video`: none while the view held is another video's detail, as it
 * is on the first render after a step, before the read for the new video clears it. Otherwise the
 * previous video's head and sections would show, and take the title's focus, under the new address.
 */
export function viewOfVideo(view: VideoDetailView | null, video: string): VideoDetailView | null {
  return view?.kind === 'detail' && view.answer.video.id !== video ? null : view
}

export const watchOnYouTubeText = 'Watch on YouTube'

export function youtubeWatchUrlOf(videoId: string): string {
  return `https://www.youtube.com/watch?${new URLSearchParams({ v: videoId })}`
}

/**
 * The sections of a video's detail screen that show only with their metric in the metric set. The
 * head's thumbnail, title, "Watch on YouTube", "Edit in YouTube Studio" and the previous and next
 * stepper show whatever the set; the cards and the charts follow it on their own (`headlineOf`,
 * `MetricCharts`).
 */
export interface DetailSections {
  /** The head's "Sponsor report" link. Its screen still opens from its address. */
  sponsorReport: boolean
  /** The "Since publish" table. */
  sincePublish: boolean
  /** Audience retention, with the video player beside it, which loads nothing from YouTube without it. */
  audienceRetention: boolean
  /** Traffic sources, the subscriber split, and traffic source reach. */
  breakdowns: boolean
}

/**
 * Which of those sections show for the metric set (stillstats#125): the "Sponsor report" link, the
 * "Since publish" table and the breakdowns, which report views, with engaged views in the set, and
 * audience retention with the average view duration in it. Every one in Everything, and none in
 * Revenue only, where the screen shows what the one video earned and nothing else (stillstats#104).
 */
export function detailSectionsOf(metrics: MetricSet): DetailSections {
  const views = metrics.has('engagedViews')
  return {
    sponsorReport: views,
    sincePublish: views,
    audienceRetention: metrics.has('averageViewDuration'),
    breakdowns: views,
  }
}

/**
 * The detail screen's headline numbers: two or three cards, and the impressions and CTR cards with a
 * paid channel's history, then two smaller figures, each with its metric in the metric set. In
 * Revenue only, the revenue card alone and no smaller figures.
 */
export interface Headline {
  cards: Card[]
  figures: Figure[]
}

const smallerColumns = [averageViewedColumn, subscribersGainedColumn]

/**
 * The video's engaged views card, with its views and how many times engaged views they are, and
 * its watch hours card, then, when the answer carries revenue, the channel summary's revenue card
 * for the video, with its RPM, or why there is no revenue; then, with a paid channel's history and
 * a traffic source to show it beside, the video's impressions and CTR cards, each with the partial
 * label on a range the history holds only some days of (creator-analytics#1048). Those two draw no
 * chart on this screen, so they never choose one. Then average viewed and subscribers gained as
 * smaller figures. The RPM follows the RPM switch (`options`), off by default. Each card and smaller
 * figure shows only with its metric in the metric set (`options.metrics`, stillstats#125), and the
 * RPM line only with RPM in it (`revenueCardOf`). With revenue in the set and no other card, as in
 * Revenue only (stillstats#104), the revenue card shows alone, or its message, and with no revenue
 * in the answer at all, the message that YouTube reports none. Every metric is the default.
 */
export function headlineOf(
  answer: VideoDetailAnswer,
  locale?: string,
  options: CardOptions = {},
): Headline {
  const { totals, revenue, days } = answer
  const { metrics = everyMetric } = options
  const revenueCard =
    metrics.has('revenue') &&
    revenue &&
    revenueCardOf(revenue, totals.engagedViews, revenueReportedIn(days), locale, options)
  const reach = historyShownOf(answer)
  const partial = reach ? partialLabelOf(reach) : null
  const others = [
    ...(metrics.has('engagedViews') ? [engagedViewsCardOf(totals, locale)] : []),
    ...(metrics.has('watchTime') ? [watchHoursCardOf(totals.estimatedMinutesWatched, locale)] : []),
  ]
  const reachCards = reach
    ? [
        ...(metrics.has('impressions') ? [impressionsCardOf(reach, partial, locale)] : []),
        ...(metrics.has('ctr') ? [ctrCardOf(reach, partial, locale)] : []),
      ].map(({ chart: _chart, ...card }) => card)
    : []
  const alone = others.length === 0 && reachCards.length === 0
  const revenueCards = revenueCard
    ? [revenueCard]
    : metrics.has('revenue') && alone
      ? [noRevenueCardOf()]
      : []
  return {
    cards: [...others, ...revenueCards, ...reachCards],
    figures: smallerColumns
      .filter(({ shownIn }) => shownIn === undefined || shownIn(metrics))
      .map(({ label, textOf }) => ({ label, text: textOf(totals, locale) })),
  }
}

/**
 * How many cards the detail's placeholder holds places for, as far as the page knows the video:
 * the engaged views and watch hours cards, the impressions and CTR cards where the page expects the
 * channel's stored history (`historyExpected`, stillstats#366), and the revenue card's place when
 * the answer will carry revenue (`revenueCarriedFor`). A revenue refusal still makes a card
 * (`headlineOf`), so it keeps its place. A video awaiting processing has its own placeholder. Each
 * place counts only with its metric in the metric set (stillstats#125). With revenue the only card
 * metric in the set, as in Revenue only, one: the revenue card, or its message, always shows alone
 * (`headlineOf`, stillstats#104).
 */
export function detailCardCountOf(
  known: SincePublishKnown | undefined,
  choice: WindowChoice,
  metrics: MetricSet,
  historyExpected = false,
): number {
  const others = [
    metrics.has('engagedViews'),
    metrics.has('watchTime'),
    historyExpected && metrics.has('impressions'),
    historyExpected && metrics.has('ctr'),
  ].filter(Boolean).length
  if (!metrics.has('revenue')) return others
  return others === 0 || revenueCarriedFor(known, choice) ? others + 1 : others
}

/**
 * Whether the placeholder holds the place of the note on how YouTube converts revenue
 * (`detailCurrencyNoteOf`), which lands between the cards and the smaller figures (stillstats#366):
 * with revenue in the metric set, where the page expects the channel to report revenue
 * (`revenueExpected`) and the answer to carry the video's.
 */
export function detailCurrencyNoteExpectedOf(
  known: SincePublishKnown | undefined,
  choice: WindowChoice,
  metrics: MetricSet,
  revenueExpected: boolean,
): boolean {
  return metrics.has('revenue') && revenueExpected && revenueCarriedFor(known, choice)
}

/**
 * Whether the detail's answer will carry the video's revenue on a channel with revenue consent, as
 * far as the page knows the video, one it knows nothing of included. It mirrors the API's rule for leaving revenue out (apps/api/src/video-detail.ts, where
 * `revenue` is read): no revenue for a video with no publish day, in any window, nor for a window
 * with no day of the video's, which for a video Google has processed is only a custom range that
 * ends before its publish day.
 */
function revenueCarriedFor(
  known: SincePublishKnown | undefined,
  { window, range }: WindowChoice,
): boolean {
  if (known === undefined) return true
  if (known.publishedAt === null) return false
  return window !== 'custom' || range.to >= pacificDayOf(known.publishedAt)
}

/**
 * The video's impressions and CTR history when the screen shows it: a paid channel's history, with
 * a traffic source to show it beside. The headline's two cards and the impressions table show
 * exactly then.
 */
export function historyShownOf({
  history,
  trafficSources,
}: Pick<VideoDetailAnswer, 'history' | 'trafficSources'>): VideoHistory | null {
  return history && trafficSources.length > 0 ? history : null
}

function revenueShownOf({ revenue, days }: VideoDetailAnswer): VideoRevenue | null {
  return revenue && !revenue.refusal && revenueReportedIn(days) ? revenue : null
}

/**
 * The note under the cards on how YouTube converts revenue, when the metric set holds revenue and the
 * video's revenue shows.
 */
export function detailCurrencyNoteOf(answer: VideoDetailAnswer, metrics: MetricSet): string | null {
  return metrics.has('revenue') && revenueShownOf(answer) ? revenueText.currencyNote : null
}

/**
 * The total the numbers table under the charts ends on: YouTube's own totals for the video, with
 * its revenue and the currency it is in when the video's revenue shows.
 */
export function detailTotalOf(answer: VideoDetailAnswer): ViewsTotal {
  const revenue = revenueShownOf(answer)
  return revenue ? { ...answer.totals, ...revenue } : answer.totals
}

export function detailDaysOf(answer: VideoDetailAnswer): VideoDay[] {
  return revenueShownOf(answer) ? answer.days : answer.days.map(withoutRevenue)
}
