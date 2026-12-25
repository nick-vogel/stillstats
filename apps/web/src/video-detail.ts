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
import { isWindowAfterPublish } from './route.ts'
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

/** The detail screen's cards, each named by the metric it shows, in their order on the screen. */
const detailCards = ['engagedViews', 'watchTime', 'revenue', 'impressions', 'ctr'] as const
type DetailCard = (typeof detailCards)[number]

/**
 * Which cards the detail screen draws, for what lands (`headlineOf`) and for its placeholder
 * (`detailCardCountOf`) alike (stillstats#158): each with its metric in the metric set, the revenue
 * card only where the answer carries revenue or why it has none (`revenue`), and the impressions and
 * CTR cards only where the history shows (`history`). With revenue in the set and no other card, as
 * in Revenue only (stillstats#104), the revenue card always shows alone, with its message.
 */
function detailCardsOf(
  metrics: MetricSet,
  { revenue, history }: { revenue: boolean; history: boolean },
): DetailCard[] {
  const carried = {
    engagedViews: true,
    watchTime: true,
    revenue,
    impressions: history,
    ctr: history,
  }
  const cards = detailCards.filter((card) => metrics.has(card) && carried[card])
  return cards.length === 0 && metrics.has('revenue') ? ['revenue'] : cards
}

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
  const reach = historyShownOf(answer)
  const partial = reach ? partialLabelOf(reach) : null
  const cardOf = (card: DetailCard): Card[] => {
    if (card === 'engagedViews') return [engagedViewsCardOf(totals, locale)]
    if (card === 'watchTime') return [watchHoursCardOf(totals.estimatedMinutesWatched, locale)]
    if (card === 'revenue') {
      if (!revenue) return [noRevenueCardOf()]
      const reported = revenueReportedIn(days)
      return [revenueCardOf(revenue, totals.engagedViews, reported, locale, options)]
    }
    if (!reach) return []
    const { chart: _chart, ...reachCard } =
      card === 'impressions'
        ? impressionsCardOf(reach, partial, locale)
        : ctrCardOf(reach, partial, locale)
    return [reachCard]
  }
  return {
    cards: detailCardsOf(metrics, {
      revenue: revenue !== undefined,
      history: reach !== null,
    }).flatMap(cardOf),
    figures: smallerColumns
      .filter(({ shownIn }) => shownIn === undefined || shownIn(metrics))
      .map(({ label, textOf }) => ({ label, text: textOf(totals, locale) })),
  }
}

/**
 * How many cards the detail's placeholder holds places for: those `detailCardsOf` gives for what the
 * page expects of the answer. Revenue, a refusal included, where the page expects the answer to carry
 * it (`revenueCarriedIn`), and the history where the page expects the channel's stored one
 * (`historyExpected`, stillstats#366) and the window holds a day of the video's, as the history shows only
 * beside a traffic source (`historyShownOf`, stillstats#158). A video awaiting processing has its own
 * placeholder.
 */
export function detailCardCountOf(
  known: SincePublishKnown | undefined,
  choice: WindowChoice,
  metrics: MetricSet,
  historyExpected = false,
): number {
  return detailCardsOf(metrics, {
    revenue: revenueCarriedIn(known, choice),
    history: historyExpected && daysExpectedIn(known, choice),
  }).length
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
  return metrics.has('revenue') && revenueExpected && revenueCarriedIn(known, choice)
}

/**
 * Whether the page expects the answer to carry the video's revenue, or why it carries none: the API
 * reads it only for a video with a publish day, in a window that holds a day of the video's
 * (`needWindowRevenue` in apps/api/src/video-detail.ts).
 */
function revenueCarriedIn(known: SincePublishKnown | undefined, choice: WindowChoice): boolean {
  return known?.publishedAt !== null && daysExpectedIn(known, choice)
}

/**
 * Whether the window holds a day of the video's, as far as the page knows the video, one it knows
 * nothing of included; a window without such a day has no traffic source. A video with no publish
 * day, such as a draft, has days in every window but one after publish, and one Google has processed
 * lacks them only in a custom range that ends before its publish day.
 */
function daysExpectedIn(
  known: SincePublishKnown | undefined,
  { window, range }: WindowChoice,
): boolean {
  if (known === undefined) return true
  if (known.publishedAt === null) return !isWindowAfterPublish(window)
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
