import type { RevenueCurrency } from './currencies.ts'
import type { EarlierRange } from './earlier-range.ts'
import type { Freshness } from './freshness.ts'
import type { Visibility } from './preferences.ts'
import type { Refusal } from './refusals.ts'
import type {
  CustomRangeQuery,
  RangeBounds,
  VideoFormat,
  VideoFormatFilter,
  VideoWindow,
  WindowChoice,
} from './videos.ts'

/**
 * The windows that run from each video's own publish day, day 1: `first7` is the publish day and
 * the 6 days after it. `first1` is the publish day alone, the nearest answer YouTube's days give to
 * a first 24 hours. A channel has no publish day, so the channel summary refuses them with
 * `window_after_publish`.
 */
export const windowsAfterPublish = ['first1', 'first7', 'first28', 'first90', 'first365'] as const
export type WindowAfterPublish = (typeof windowsAfterPublish)[number]

/** The windows the channel summary covers: the calendar windows and lifetime. */
export type SummaryWindow = Exclude<VideoWindow, WindowAfterPublish>

/** The query of GET /api/channels/:channelId/summary, as text, the way a URL carries it. */
export interface ChannelSummaryQuery extends CustomRangeQuery {
  /** A calendar window or lifetime. Defaults to `defaultVideoWindow`, the last 28 days. */
  window?: SummaryWindow
  /**
   * Narrows the totals, the daily series and the revenue to one format, but not the revenue tied to
   * no format. Defaults to `all`, which reads every format.
   */
  format?: VideoFormatFilter
  /**
   * Which uploads `uploads` carries: `public` ones only, or `all`, unlisted and private ones too, as
   * the video list's visibility. The numbers are the channel's whatever it says. Defaults to
   * `public`.
   */
  visibility?: Visibility
  /**
   * `when-cached` takes the answer without its uploads, as `uploadsPending`, when the channel's
   * uploads list is not in the cache and every format is asked for, rather than wait for it
   * (stillstats#883). `only` takes the uploads alone (`SummaryUploadsAnswer`), as the page asks for
   * them after such an answer. Without it, the answer always waits and always carries `uploads`.
   */
  uploads?: SummaryUploadsChoice
}

/** The values of the summary's `uploads` parameter. */
export const summaryUploadsChoices = ['when-cached', 'only'] as const
export type SummaryUploadsChoice = (typeof summaryUploadsChoices)[number]

/**
 * What a summary covers, parsed from its query: a window with its custom range, a format, and the
 * visibility of its uploads.
 */
export type SummaryRequest = WindowChoice<Exclude<SummaryWindow, 'custom'>> & {
  format: VideoFormatFilter
  visibility: Visibility
}

/** An upload published on a day of the summary's daily series, which an upload marker shows. */
export interface SummaryUpload {
  /** The YouTube video id. */
  id: string
  title: string
  /** YYYY-MM-DD, the reporting day in Pacific Time the upload was published on. */
  publishDay: string
  /** Its lifetime format, or null when Google gives it none. */
  format: VideoFormat | null
}

/**
 * Revenue in the answer's currency, which Google converts at its daily exchange rate: the total from
 * every source, and its ad and YouTube Premium parts. The rest of the total, other sources, is
 * `otherSourcesOf`.
 */
export interface RevenueAmounts {
  estimatedRevenue: number
  estimatedAdRevenue: number
  /** YouTube Premium revenue, as Google names its metric. */
  estimatedRedPartnerRevenue: number
}

/**
 * Other sources: the estimated revenue less its ad and YouTube Premium parts, such as channel
 * memberships and Supers. Simple arithmetic under ADR 0013, which the web app shows and the video
 * list's sort orders by.
 */
export function otherSourcesOf({
  estimatedRevenue,
  estimatedAdRevenue,
  estimatedRedPartnerRevenue,
}: RevenueAmounts): number {
  return estimatedRevenue - estimatedAdRevenue - estimatedRedPartnerRevenue
}

/**
 * The revenue an RPM counts: the whole estimated revenue with the RPM switch off, or, with it on,
 * ads plus YouTube Premium, which is the estimated revenue less other sources. Simple arithmetic
 * under ADR 0013. The API's RPM sort and every RPM in the web app read it, so they agree.
 */
export function rpmRevenueOf(amounts: RevenueAmounts, adsAndPremiumOnly: boolean): number {
  if (!adsAndPremiumOnly) return amounts.estimatedRevenue
  return amounts.estimatedAdRevenue + amounts.estimatedRedPartnerRevenue
}

/** The channel's revenue over the window, YouTube's own totals, never a sum of `daily`. */
export interface ChannelRevenue extends RevenueAmounts {
  /**
   * The creator's saved currency, which every amount here and every day's revenue in `daily` is in.
   */
  currency: RevenueCurrency
  /**
   * The channel's revenue YouTube ties to no video or format over the window, whatever the format
   * filter, since no format holds it. 0 when YouTube ties none.
   */
  noFormatRevenue: number
  /**
   * The channel's revenue over the window in every format, the revenue tied to no format included,
   * whatever the format filter: the rows of one report by format added up. 0 when YouTube reports
   * none, as for a channel outside the YouTube Partner Program, so one format's summary can say so.
   */
  everyFormatRevenue: number
  /**
   * Never present, so `refusal` tells this from a `RevenueRefusal`: a plain union lets an answer
   * carry a refusal and a currency together, as TypeScript checks a literal's extra properties
   * against every member of a union with no discriminant.
   */
  refusal?: never
}

/**
 * Why the summary carries no revenue: the channel has no revenue consent, or it is outside the
 * YouTube Partner Program, for which Google reports no revenue.
 */
export interface RevenueRefusal {
  refusal: 'consent_missing' | 'not_monetized'
}

/**
 * The channel's numbers on one day. The revenue fields are on every day exactly when the summary's
 * `revenue` answered, a zero on a day YouTube reports no revenue for. The history fields are on
 * exactly the days a paid channel's stored history holds.
 */
export interface ChannelDay extends Partial<RevenueAmounts> {
  /** YYYY-MM-DD, a reporting day in Pacific Time. */
  day: string
  engagedViews: number
  views: number
  estimatedMinutesWatched: number
  /**
   * YouTube's own subscribers gained on the day, of the format asked for. Optional so a day of an
   * answer from before the field still reads.
   */
  subscribersGained?: number
  /**
   * YouTube's own subscribers lost on the day, of the format asked for. Optional so a day of an
   * answer from before the field still reads.
   */
  subscribersLost?: number
  /**
   * YouTube's own average view duration on the day, in seconds, never worked out from the watch
   * time and the views (ADR 0013). Optional so a day of an answer from before the field still
   * reads.
   */
  averageViewDuration?: number
  /**
   * YouTube's own average view percentage on the day, a percent: 22.5 is 22.5%, never a share from
   * 0 to 1, and it can pass 100, as on a Short that loops. 0 on a day YouTube reports no numbers
   * for, as every figure of such a day is (stillstats#634). The charts weight a period's days by
   * their engaged views (ADR 0013, stillstats#635). Optional so a day of an answer from before the
   * field still reads.
   */
  averageViewPercentage?: number
  /** Thumbnail impressions on the day, from the stored history. */
  impressions?: number
  /** The day's impressions click-through rate, from 0 to 1; null on a day with no impressions. */
  ctr?: number | null
}

/**
 * A paid or an ended channel's impressions and click-through rate history over the summary's days,
 * of the format asked for: the history holds only the days since its first report.
 */
export interface ChannelHistory {
  /** The impressions of every day the history holds in the range. */
  impressions: number
  /**
   * The channel CTR over those days, from 0 to 1: every video's impressions times its CTR, over
   * the impressions (ADR 0013). Null with no impressions.
   */
  ctr: number | null
  /** YYYY-MM-DD, the first day the history holds, in the range or before it. */
  firstDay: string
  /** YYYY-MM-DD, the newest day the history holds (ADR 0017). */
  newestDay: string
  /**
   * YYYY-MM-DD, the UTC day the history is deleted on, present only for an ended channel: its
   * subscription has ended, and its history stays readable until then.
   */
  purgeDate?: string
}

/**
 * The earlier range's estimated revenue, YouTube's own total, in the currency of the summary's
 * revenue.
 */
export interface EarlierRevenue {
  estimatedRevenue: number
  currency: RevenueCurrency
  /** Never present, as on `ChannelRevenue`, so `refusal` tells this from a `RevenueRefusal`. */
  refusal?: never
}

/**
 * The earlier range's impressions and CTR from the stored history, counted as the summary's
 * `history` counts its own, of the format asked for (stillstats#278).
 */
export interface EarlierHistory {
  impressions: number
  /** The channel CTR over the earlier range, from 0 to 1 (ADR 0013). Null with no impressions. */
  ctr: number | null
  /** Never present, as on `EarlierRevenue`, so `refusal` tells this from `EarlierHistoryRefusal`. */
  refusal?: never
}

/**
 * Why the earlier totals carry no impressions or CTR: `history_not_held` when the stored history
 * does not hold every day of the earlier range, as a range is whole or nothing, such as one that
 * starts before the **History start** or holds the days of a **Free period**, or is no longer
 * readable, as an ended channel's past its purge date; `history_failed` when
 * the read of it failed, which refuses this figure alone and never the summary.
 */
export interface EarlierHistoryRefusal {
  refusal: 'history_not_held' | 'history_failed'
}

/**
 * The earlier range's totals, YouTube's own for the channel or the summary's format, each read as
 * the summary reads its own.
 */
export interface EarlierTotals {
  engagedViews: number
  views: number
  estimatedMinutesWatched: number
  subscribersGained: number
  /** In seconds, YouTube's own (ADR 0013). */
  averageViewDuration: number
  /**
   * YouTube's own average view percentage, a percent, as the summary's `averageViewPercentage` is
   * (stillstats#634). Optional so the earlier totals of an answer from before the field still read.
   */
  averageViewPercentage?: number
  /** Its estimated revenue, or why it carries none, as the summary's `revenue` says. */
  revenue: EarlierRevenue | RevenueRefusal
  /**
   * Its impressions and CTR from the stored history, which costs no YouTube read, or why it
   * carries none. Present exactly when the summary carries its own `history`.
   */
  history?: EarlierHistory | EarlierHistoryRefusal
}

/**
 * Why the summary carries no earlier totals: `too_new` when the earlier range starts before the
 * channel's creation day, as a range is whole or nothing, or the refusal of the earlier read alone,
 * such as `google_failed` or `quota_reserved`, or `read_failed` when the earlier reads failed on
 * Stillstats' own side, as on a lost database connection (stillstats#281). A revenue refusal of the
 * earlier revenue read alone is the totals' `revenue`, not this.
 */
export type EarlierRefusal =
  | 'too_new'
  | 'read_failed'
  | Extract<
      Refusal,
      | 'not_connected'
      | 'connection_revoked'
      | 'consent_missing'
      | 'quota_reserved'
      | 'google_failed'
      | 'not_monetized'
    >

/**
 * The **Earlier range** of a calendar window or a custom range (`earlierRangeOf`): the earlier
 * period that matches it, with how its days match (`match`, stillstats#533), or the same number of
 * days just before it for other spans (stillstats#248). Its days, either its totals or why there
 * are none, and its every day for the charts' earlier line (stillstats#281) or why those are
 * missing.
 */
export type ChannelSummaryEarlier = EarlierRange & {
  /**
   * Every day of the earlier range, oldest first, as the summary's `daily` carries its own: a day
   * YouTube reports no numbers for has zeros, the revenue fields are on every day exactly when its
   * daily revenue answered, and the history fields on exactly the days a paid channel's stored
   * history holds, when the summary carries its own `history`. The charts' earlier line draws them.
   * Present only when its reads answered: a revenue refusal of its daily revenue leaves the days
   * without revenue, and any other refusal of either read leaves them out for `dailyRefusal`.
   * Neither refuses the summary or the earlier totals.
   */
  daily?: ChannelDay[]
  /** Why `daily` is missing when a read of the earlier days refused. */
  dailyRefusal?: Exclude<EarlierRefusal, 'too_new'>
} & ({ totals: EarlierTotals; refusal?: never } | { refusal: EarlierRefusal; totals?: never })

/**
 * GET /api/channels/:channelId/summary: the whole channel over the window. Freshness is that of
 * the oldest read.
 */
export interface ChannelSummaryAnswer extends Freshness, RangeBounds {
  window: SummaryWindow
  format: VideoFormatFilter
  /** YouTube's own total for the channel over the window, never a sum of `daily`. */
  engagedViews: number
  /** YouTube's own total for the channel over the window, never a sum of `daily`. */
  views: number
  /** YouTube's own total for the channel over the window, never a sum of `daily`. */
  estimatedMinutesWatched: number
  /**
   * YouTube's own total for the channel over the window, never a sum of `daily` or of the videos'
   * own, and one format's is never a share of every format's.
   */
  subscribersGained: number
  /**
   * YouTube's own average view duration for the channel over the window, in seconds, never worked
   * out from the watch time and the views (ADR 0013).
   */
  averageViewDuration: number
  /**
   * YouTube's own average view percentage for the channel over the window, a percent: 22.5 is
   * 22.5%, never a share from 0 to 1, and it can pass 100, as on a Short that loops. Never worked
   * out from other figures, and never added, averaged or divided (ADR 0013). Optional so an answer
   * from before the field, as from the previous API image during a deploy, still reads.
   */
  averageViewPercentage?: number
  /** The channel's revenue, or why it carries none. */
  revenue: ChannelRevenue | RevenueRefusal
  /**
   * Every day from the window's first day to the last processed day, oldest first. A day YouTube
   * reports no numbers for has zeros.
   */
  daily: ChannelDay[]
  /**
   * With a format chosen, the whole channel's subscribers gained and lost on each day of `daily`, in
   * the same order, YouTube's own figures for every format: YouTube ties almost no unsubscribes to a
   * format, so net subscribers counts every format (epic #246). Absent with no format, which reads
   * them in `daily` and costs no extra query, and when its read was refused, which never refuses the
   * summary. A day every format's series holds no row for answers 0 gained and 0 lost.
   */
  everyFormatSubscribers?: { day: string; subscribersGained: number; subscribersLost: number }[]
  /**
   * Each upload published on a day of `daily`, of the format and the visibility asked for, newest
   * first by publish time, ties by id, as the video list's newest first. A scheduled upload is
   * never among them. Absent exactly when `uploadsPending` is present, which never means that the
   * window has no uploads: that is an empty list.
   */
  uploads?: SummaryUpload[]
  /**
   * Present in place of `uploads` when the request took `uploads=when-cached` and the channel's
   * uploads list is still being read (stillstats#883). A request with `uploads=only` joins that read
   * and answers them.
   */
  uploadsPending?: true
  /**
   * The channel's impressions and CTR history, present only for a paid or an ended channel whose
   * history holds at least one day.
   */
  history?: ChannelHistory
  /**
   * Present only for a paid channel whose history holds no day yet, as right after a subscription:
   * its first report is still on its way (stillstats#835). Never beside `history`.
   */
  historyPending?: true
  /**
   * The channel's subscriber total, YouTube's own figure, rounded down by YouTube to three
   * significant figures above 1,000, and passed through as given. Absent when Google answers no
   * statistics, never 0 in its place. Nothing stores it: it lives only in the read cache.
   */
  subscriberTotal?: number
  /**
   * The earlier range's days and totals, which the cards' **Change** reads (stillstats#248).
   * Present only with the user's `compareToEarlierRange` preference on, on a calendar window or a
   * custom range: never on lifetime. Its refusal never refuses the summary.
   */
  earlier?: ChannelSummaryEarlier
}

/**
 * The answer of GET /api/channels/:channelId/summary with `uploads=only` (stillstats#883): the
 * summary's `uploads` alone, over the days its window or custom range covers. Null when the API
 * process holds no uploads list and is reading none, as after a failed read: this request never
 * starts one.
 */
export interface SummaryUploadsAnswer {
  uploads: SummaryUpload[] | null
}
