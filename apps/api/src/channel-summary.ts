import {
  addDays,
  type ChannelDay,
  type ChannelRevenue,
  type ChannelSummaryAnswer,
  type ChannelSummaryEarlier,
  type ComparisonBounds,
  type CustomRange,
  comparisonOf,
  currencyOf,
  type EarlierHistory,
  type EarlierHistoryRefusal,
  type EarlierRange,
  type RevenueCurrency,
  type SummaryRequest,
  type SummaryUpload,
  type VideoFormat,
  type VideoFormatFilter,
  type Visibility,
} from '@creator-analytics/api-types'
import type { Reporter } from '@creator-analytics/reporter'
import {
  type ChannelDayRevenue,
  type ChannelDayTotals,
  type ChannelTotals,
  type ChannelUploads,
  type ContentTypeByVideo,
  type DateRange,
  type FilterContentType,
  type ReadRefusal,
  type ReadResult,
  type Revenue,
  reportingDayOf,
  type YouTubeGateway,
} from '@creator-analytics/youtube-gateway'
import { channelRangeScoped, dateRangeOf, rangeOf } from './calendar-range.ts'
import {
  type CountedVideos,
  earlierHistoryDaysOf,
  earlierHistoryOf,
  withHistoryOf,
} from './channel-history.ts'
import { everyDayOf, withRevenueOf } from './daily-series.ts'
import { type ReadChannelMany, scopedFreshnessTracker, type UserScope } from './freshness.ts'
import { readPreferences } from './preferences.ts'
import { isRevenueRefusal, refusedRevenue } from './revenue-part.ts'
import {
  mergeUploadBatches,
  newestFirst,
  publishDayOf,
  publishTimeOf,
  uploadBatchesOf,
} from './uploads.ts'
import { formatOf, isOfFormat } from './video-format.ts'

/** The content type Google filters a format by. `all` reads every format, with no filter. */
export const contentTypeOfFormat: Record<VideoFormatFilter, FilterContentType | undefined> = {
  all: undefined,
  video: 'videoOnDemand',
  short: 'shorts',
  live: 'liveStream',
}

/** The numbers of a day YouTube reports none for: zeros, as the answer promises. */
const noChannelDay: Omit<ChannelDayTotals, 'day'> = {
  engagedViews: 0,
  views: 0,
  estimatedMinutesWatched: 0,
  subscribersGained: 0,
  subscribersLost: 0,
  averageViewDuration: 0,
  averageViewPercentage: 0,
}

/**
 * The whole channel's subscribers gained and lost on each day of `daily`, in the same order: every
 * format's row for the day, or zeros when its series holds none, as a revenue row is laid on the
 * days (`withRevenueOf`). The two series are cached apart, so on Lifetime, which runs to Google's
 * latest row, either can run a day past the other; `daily` sets the days.
 */
function everyFormatSubscribersOf(
  daily: { day: string }[],
  everyFormat: ChannelDayTotals[],
): NonNullable<ChannelSummaryAnswer['everyFormatSubscribers']> {
  const rowOf = new Map(everyFormat.map((row) => [row.day, row]))
  return daily.map(({ day }) => {
    const { subscribersGained, subscribersLost } = rowOf.get(day) ?? noChannelDay
    return { day, subscribersGained, subscribersLost }
  })
}

type RevenuePart =
  | { ok: true; revenue: ChannelRevenue; days: ChannelDayRevenue[] }
  | ReturnType<typeof refusedRevenue>

const summaryRevenueProbe = new Set([
  'channelRevenue',
  'channelDailyRevenue',
  'channelRevenueByFormat',
  'earlierChannelRevenue',
  'earlierChannelDailyRevenue',
] as const)

/**
 * The summary's earlier reads, which call Google only after its own reads have, its uploads'
 * content types among them, so they spend only the quota those leave: a refusal of an earlier read
 * never refuses the summary (stillstats#248, stillstats#281). In the batch's order, the cards'
 * totals and revenue come before the charts' days.
 */
const summaryEarlierReads = new Set([
  'earlierChannelTotals',
  'earlierChannelRevenue',
  'earlierChannelDailySeries',
  'earlierChannelDailyRevenue',
] as const)

/**
 * The read the summary answers without when it is asked for its uploads only when cached: the
 * uploads list, which with every format on view only draws the upload markers (stillstats#883).
 */
const summaryDeferredReads = new Set(['uploads'] as const)

/**
 * What the batch of the earlier reads holds that the summary stands without: the earlier reads, and
 * with a format chosen the whole channel's day by day series, which leads them (stillstats#418).
 */
const summaryOptionalReads = new Set([...summaryEarlierReads, 'channelDailySeries'] as const)

/**
 * The channel's revenue part from the three revenue reads fetched together in Wave 2 (with
 * `probeMissGroup` ensuring a non-monetized channel stops after one revenue call).
 */
function revenuePartOf(
  totals: ReadResult<Revenue>,
  days: ReadResult<ChannelDayRevenue[]>,
  byFormat: ReadResult<{ noFormat: number; everyFormat: number }>,
  currency: RevenueCurrency,
): RevenuePart {
  if (!totals.ok) return refusedRevenue(totals.refusal)
  if (!days.ok) return refusedRevenue(days.refusal)
  if (!byFormat.ok) return refusedRevenue(byFormat.refusal)
  return {
    ok: true,
    revenue: {
      ...totals.value,
      noFormatRevenue: byFormat.value.noFormat,
      everyFormatRevenue: byFormat.value.everyFormat,
      currency,
    },
    days: days.value,
  }
}

/**
 * The summary's earlier part (stillstats#248): the earlier range's days and how they match
 * (`earlierRangeOf`), and its totals, with its revenue or the revenue's own refusal, as
 * `revenuePartOf` leaves the summary standing on one. Any other refusal of either read refuses the
 * earlier part alone, never the summary.
 */
function earlierPartOf(
  days: EarlierRange,
  totals: ReadResult<ChannelTotals>,
  revenue: ReadResult<Revenue>,
  currency: RevenueCurrency,
): ChannelSummaryEarlier {
  if (!totals.ok) return { ...days, refusal: totals.refusal }
  const revenuePart = revenue.ok
    ? { ok: true as const, revenue: { estimatedRevenue: revenue.value.estimatedRevenue, currency } }
    : refusedRevenue(revenue.refusal)
  if (!revenuePart.ok) return { ...days, refusal: revenuePart.refusal }
  return { ...days, totals: { ...totals.value, revenue: revenuePart.revenue } }
}

/**
 * What the summary reads of its earlier range (stillstats#248): nothing with `compare` off, which
 * the user's stored preference sets, or on lifetime; otherwise the one rule's
 * comparison (`comparisonOf`, stillstats#533): none for a channel awaiting its first processed day;
 * for an earlier range that starts before the channel's creation day, its days and `too_new`, with
 * no read, as a range is whole or nothing; otherwise the earlier range, to read.
 */
function earlierPlanOf(
  window: SummaryRequest['window'],
  range: DateRange,
  bounds: ComparisonBounds,
  compare: boolean,
): { read: EarlierRange } | { tooNew: ChannelSummaryEarlier } | null {
  if (!compare || window === 'lifetime') return null
  const selected = { from: range.startDate, to: range.endDate }
  const comparison = comparisonOf(window, selected, bounds)
  if (!comparison) return null
  const { earlier, tooNew } = comparison
  return tooNew ? { tooNew: { ...earlier, refusal: 'too_new' } } : { read: earlier }
}

/**
 * The earlier range's impressions and CTR from the stored history (`earlierHistoryOf`), in a scope
 * of its own, after the summary's own history read has committed. A failure of this read alone
 * answers `history_failed`, which the summary carries, and goes to the reporter: a refusal of the
 * earlier read never refuses the summary (stillstats#248). A scope of its own and not a savepoint
 * in the summary's: a failed statement aborts the transaction it runs in.
 */
async function earlierHistoryOrRefusal(
  runScope: UserScope,
  channelId: string,
  days: CustomRange,
  countedVideos: CountedVideos,
  reporter: Reporter,
): Promise<EarlierHistory | EarlierHistoryRefusal> {
  try {
    return await runScope((tx) => earlierHistoryOf(tx, channelId, days, countedVideos))
  } catch (error) {
    reporter.report({ message: "The earlier range's stored history could not be read", error })
    return { refusal: 'history_failed' }
  }
}

function earlierReadsOf(request: DateRange, currency: RevenueCurrency) {
  const revenueRequest = { ...request, currency }
  return [
    { name: 'earlierChannelTotals', request },
    { name: 'earlierChannelRevenue', request: revenueRequest },
    { name: 'earlierChannelDailySeries', request },
    { name: 'earlierChannelDailyRevenue', request: revenueRequest },
  ] as const
}

/**
 * The earlier range's every day (stillstats#281), which the charts' earlier line draws: the days of
 * its daily series, zeros for a day YouTube reports none for, with its daily revenue laid on them,
 * or the days alone on a revenue refusal, as the summary's own days are (`revenuePartOf`). Any
 * other refusal of either read leaves the days out for that refusal, as `earlierPartOf` carries
 * the earlier totals' own, and never refuses the summary or the earlier totals. An
 * earlier range ends before the range starts, so Google has processed every day of it.
 */
function earlierDailyOf(
  range: DateRange,
  series: ReadResult<ChannelDayTotals[]>,
  revenue: ReadResult<ChannelDayRevenue[]>,
): { ok: true; daily: ChannelDay[] } | { ok: false; dailyRefusal: ReadRefusal } {
  if (!series.ok) return { ok: false, dailyRefusal: series.refusal }
  const days = everyDayOf(range, range.endDate, series.value, noChannelDay)
  if (revenue.ok) return { ok: true, daily: withRevenueOf(days, revenue.value) }
  return isRevenueRefusal(revenue.refusal)
    ? { ok: true, daily: days }
    : { ok: false, dailyRefusal: revenue.refusal }
}

/**
 * The earlier range's days with the stored history's impressions and CTR laid on each day it holds
 * (`withHistoryOf`) of the days its totals count (`counted`, `earlierHistoryDaysOf`), in a scope of
 * its own, as `earlierHistoryOrRefusal` reads the earlier totals'. A day past them, such as 29 to
 * 31 October while November's history lags at the 28th, carries neither, so the earlier line counts
 * the days the card does (stillstats#534). A failure of this read alone leaves the days without
 * them, as days the history does not hold, and goes to the reporter: it never refuses the summary
 * or the earlier part.
 */
async function earlierDailyWithHistory(
  runScope: UserScope,
  channelId: string,
  days: ChannelDay[],
  counted: CustomRange,
  countedVideos: CountedVideos,
  reporter: Reporter,
): Promise<ChannelDay[]> {
  try {
    const countedDays = days.filter(({ day }) => day >= counted.from && day <= counted.to)
    const read = await runScope((tx) => withHistoryOf(tx, channelId, countedDays, countedVideos))
    const held = new Map(read.daily.map((day) => [day.day, day]))
    return days.map((day) => held.get(day.day) ?? day)
  } catch (error) {
    reporter.report({
      message: "The earlier range's stored history by day could not be read",
      error,
    })
    return days
  }
}

/**
 * The uploads published on a day the daily series holds (`everyDayOf`), of the format and the
 * visibility asked for, newest first, and the lifetime format of every upload. A scheduled upload
 * is never among the first. Each upload's format is its lifetime one, read as the video list reads
 * it: the uploads read, then the content types of every upload over lifetime in the list's
 * batches (fetched concurrently in one batch), so the summary shares the list's cache entries.
 * `everyFormatRequest`, given for a format's summary with no earlier range to read, is the whole
 * channel's day by day series, read last in the same batch: a tight quota refuses it before any
 * content type, and its refusal never refuses the uploads (stillstats#418).
 */
async function uploadsPartOf(
  readMany: ReadChannelMany,
  channel: ReadResult<ChannelUploads>,
  dailyDays: ReadonlySet<string>,
  today: string,
  processedThrough: string,
  { format, visibility }: { format: VideoFormatFilter; visibility: Visibility },
  everyFormatRequest: DateRange | null,
): Promise<
  | {
      ok: true
      uploads: SummaryUpload[]
      formatByVideo: Map<string, VideoFormat | null>
      everyFormat: ReadResult<ChannelDayTotals[]> | undefined
    }
  | { ok: false; refusal: ReadRefusal }
> {
  if (!channel.ok) return channel
  const { createdAt, uploads } = channel.value
  const lifetime = rangeOf('lifetime', today, createdAt, processedThrough)
  const batches = uploadBatchesOf(uploads)
  const reads = await readMany([
    ...batches.map((videoIds) => ({
      name: 'videoContentTypes' as const,
      request: { ...lifetime, videoIds },
    })),
    ...(everyFormatRequest
      ? [{ name: 'channelDailySeries' as const, request: everyFormatRequest }]
      : []),
  ])
  // The batch answers in its own order: the content types, then the series when it was asked for.
  const contentTypes = mergeUploadBatches(
    reads.slice(0, batches.length) as ReadResult<ContentTypeByVideo>[],
  )
  const [everyFormat] = reads.slice(batches.length) as ReadResult<ChannelDayTotals[]>[]
  if (!contentTypes.ok) return contentTypes
  const formatByVideo = new Map(
    uploads.map(({ videoId }) => [videoId, formatOf(contentTypes.byVideo.get(videoId))]),
  )
  const shown = uploads.flatMap((upload) => {
    const publishDay = publishDayOf(upload)
    const uploadFormat = formatByVideo.get(upload.videoId) ?? null
    const isShown =
      upload.scheduledFor === null &&
      publishDay !== null &&
      dailyDays.has(publishDay) &&
      (visibility === 'all' || upload.privacy === 'public') &&
      isOfFormat(uploadFormat, format)
    if (!isShown) return []
    const summaryUpload: SummaryUpload = {
      id: upload.videoId,
      title: upload.title,
      publishDay,
      format: uploadFormat,
    }
    return [{ id: upload.videoId, publishedAt: publishTimeOf(upload), summaryUpload }]
  })
  return {
    ok: true,
    uploads: shown.toSorted(newestFirst).map(({ summaryUpload }) => summaryUpload),
    formatByVideo,
    everyFormat,
  }
}

/**
 * The uploads of a summary that answered `uploadsPending`, alone, for the page's markers
 * (stillstats#883), or null with no list cached and none being read (`joinScoped`): the page's load
 * owns one read of the list, and after a failed one the next load tries again. It checks the
 * window or the custom range as the summary does, against the bounds that answer left in the cache,
 * and reads the uploads' content types, which that answer left to it.
 */
export async function summaryUploadsOf(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
  summary: SummaryRequest,
): Promise<
  | { ok: true; uploads: SummaryUpload[] | null }
  | { ok: false; refusal: ReadRefusal }
  | { ok: false; error: 'invalid_range' }
> {
  const { readMany } = scopedFreshnessTracker(gateway, runScope, channelId)
  const today = reportingDayOf(await runScope(async (tx) => tx.now))
  const channelRange = await channelRangeScoped(readMany, today, summary)
  if (!channelRange.ok) return channelRange
  const { range, processedThrough } = channelRange
  const list = await gateway.joinScoped(runScope, channelId, 'uploads', {})
  if (!list) return { ok: true, uploads: null }
  const days = new Set<string>()
  for (let day = range.startDate; day <= range.endDate; day = addDays(day, 1)) days.add(day)
  return uploadsPartOf(readMany, list, days, today, processedThrough, summary, null)
}

/**
 * The whole channel, or one format of it, over a calendar window or lifetime: its totals, the
 * subscribers gained and the average view duration among them, read in one query, its daily series
 * and revenue, with a format chosen the whole channel's subscribers gained and lost by day
 * (`everyFormatSubscribers`, since YouTube ties almost no unsubscribes to a format, laid on the days
 * of the daily series, and left out when its read is refused, which never refuses the summary), the uploads
 * published in it (`uploadsPartOf`) and, for a paid channel, its impressions and CTR history
 * (`withHistoryOf`). One format's history counts the videos of that
 * lifetime format; a video outside the uploads counts only in every format. A custom range outside
 * its bounds (`customRangeOf`) is refused with `invalid_range` before any metric read. With the
 * user's stored `compareToEarlierRange` on (stillstats#248), its earlier part too (`earlierPlanOf`), read after the summary's own
 * reads (`summaryEarlierReads`), in the same format and currency, with its impressions and CTR
 * from the stored history when the summary carries its own (`earlierHistoryOf`), over the same
 * days as the summary's own (`earlierHistoryDaysOf`), and the earlier range's every day, for the
 * charts' earlier line (stillstats#281), read with the earlier totals and laid with its stored
 * history as the summary's own days are (`earlierDailyOf`, `earlierDailyWithHistory`).
 *
 * With `uploadsWhenCached`, every format and no uploads list in the cache, the answer says
 * `uploadsPending` in place of `uploads` and the list is read in the background, for the page's
 * next request to join (`summaryUploadsOf`, stillstats#883). No number changes by it. One format's
 * summary always waits, since the list decides which videos its impressions and CTR count.
 */
export async function summariseChannel(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
  summary: SummaryRequest,
  { reporter, uploadsWhenCached = false }: { reporter: Reporter; uploadsWhenCached?: boolean },
): Promise<
  | { ok: true; answer: ChannelSummaryAnswer }
  | { ok: false; refusal: ReadRefusal }
  | { ok: false; error: 'invalid_range' }
> {
  const { readMany, freshness } = scopedFreshnessTracker(gateway, runScope, channelId)
  const { window, format, visibility } = summary

  const { now, preferences } = await runScope(async (tx) => ({
    now: tx.now,
    preferences: await readPreferences(tx),
  }))
  const currency = currencyOf(preferences)
  const today = reportingDayOf(now)

  const channelRange = await channelRangeScoped(readMany, today, summary)
  if (!channelRange.ok) return channelRange
  const { range, processedThrough, creationDay, subscriberTotal, lastProcessedDayFromCache } =
    channelRange

  const creatorContentType = contentTypeOfFormat[format]
  const request = creatorContentType ? { ...range, creatorContentType } : range
  const inCurrency = { ...request, currency }
  const byFormatRequest = { startDate: range.startDate, endDate: range.endDate, currency }
  const earlierPlan = earlierPlanOf(
    window,
    range,
    { lastProcessedDay: processedThrough, creationDay },
    preferences.compareToEarlierRange !== false,
  )
  const earlierDays = earlierPlan && 'read' in earlierPlan ? earlierPlan.read : null
  const earlierRequest = earlierDays
    ? { ...dateRangeOf(earlierDays), ...(creatorContentType ? { creatorContentType } : {}) }
    : null

  // Wave 2: read totals, daily series, all three revenue reads and uploads in ONE batched cache
  // check.
  // `gateMiss: 'channelTotals'` guarantees a failing Analytics API stops before spending any Data
  // API quota on `uploads` or extra Analytics calls; once `channelTotals` answers, the rest run
  // concurrently (and `uploads` joins any concurrent `/videos` load via singleflight). When Google
  // has just answered `lastProcessedDay` in this request, that answer is the gate and every read
  // runs at once (stillstats#871); a cached day says nothing of Google now, so the gate stays.
  // An uploads list deferred (`deferMisses`) starts at that same point, and nothing waits on it.
  const [totals, series, revenueTotals, revenueDays, revenueByFormat, channelUploads] =
    await readMany(
      [
        { name: 'channelTotals', request },
        { name: 'channelDailySeries', request },
        { name: 'channelRevenue', request: inCurrency },
        { name: 'channelDailyRevenue', request: inCurrency },
        { name: 'channelRevenueByFormat', request: byFormatRequest },
        { name: 'uploads', request: {} },
      ] as const,
      {
        ...(lastProcessedDayFromCache ? { gateMiss: 'channelTotals' as const } : {}),
        probeMissGroup: summaryRevenueProbe,
        ...(uploadsWhenCached && format === 'all' ? { deferMisses: summaryDeferredReads } : {}),
      },
    )
  if (!totals.ok) return totals
  if (!series.ok) return series
  const revenue = revenuePartOf(revenueTotals, revenueDays, revenueByFormat, currency)
  if (!revenue.ok) return revenue

  const daily = everyDayOf(range, processedThrough, series.value, noChannelDay)
  const dailyDays = new Set(daily.map(({ day }) => day))
  // With a format chosen, the whole channel's subscribers gained and lost by day. A refusal of that
  // read leaves the summary standing without them, as only the net subscribers chart reads them, so
  // it spends only the quota the summary's required reads leave, the uploads' content types among
  // them (stillstats#418). It leads the earlier reads, in their wave. With no earlier range to read
  // it comes last in the content types' batch, which is a wave of its own only when they are cached.
  const everyFormatRequest = creatorContentType ? range : null
  const uploads =
    'pending' in channelUploads
      ? null
      : await uploadsPartOf(
          readMany,
          channelUploads,
          dailyDays,
          today,
          processedThrough,
          {
            format,
            visibility,
          },
          earlierRequest ? null : everyFormatRequest,
        )
  if (uploads && !uploads.ok) return uploads

  // The earlier reads come after the uploads' content types, which spend the same Analytics quota,
  // and are `optionalMisses` (`summaryOptionalReads`), so they spend only what the summary's own
  // reads leave: a tight quota refuses them and not the summary. With the uploads pending, the
  // content types are read by the request for the markers, after these: a tight quota then costs
  // the markers alone, never a number. The summary's own revenue reads lead the batch, cache hits
  // or cached refusals by now. With its revenue refused they are its probe group, so their refusal
  // answers the earlier revenue reads and a non-monetized channel makes one revenue call; with its
  // revenue answered the channel is monetized, and the earlier revenue reads run with no probe, so
  // a failure of one never answers the other. A failure of the batch itself, such as its cache
  // lookup's, refuses the earlier part alone with `read_failed` and goes to the reporter, as
  // `earlierHistoryOrRefusal` does: the summary's own reads have all answered by now, and the
  // leads' answers are not used from this batch.
  const revenueLeads = [
    { name: 'channelRevenue', request: inCurrency },
    { name: 'channelDailyRevenue', request: inCurrency },
    { name: 'channelRevenueByFormat', request: byFormatRequest },
  ] as const
  const earlierOptions = {
    optionalMisses: summaryOptionalReads,
    ...('refusal' in revenue.revenue ? { probeMissGroup: summaryRevenueProbe } : {}),
  }
  const earlierBatch = earlierRequest
    ? await (everyFormatRequest
        ? readMany(
            [
              ...revenueLeads,
              { name: 'channelDailySeries', request: everyFormatRequest },
              ...earlierReadsOf(earlierRequest, currency),
            ] as const,
            earlierOptions,
          ).then(([, , , everyFormat, ...earlier]) => ({ everyFormat, earlier }))
        : readMany(
            [...revenueLeads, ...earlierReadsOf(earlierRequest, currency)] as const,
            earlierOptions,
          ).then(([, , , ...earlier]) => ({ everyFormat: undefined, earlier }))
      ).catch((error: unknown) => {
        reporter.report({ message: "The summary's earlier reads failed", error })
        return 'read_failed' as const
      })
    : undefined
  const earlierReadFailed = earlierBatch === 'read_failed'
  const [earlierTotals, earlierRevenue, earlierSeries, earlierDailyRevenue] =
    earlierBatch && !earlierReadFailed ? earlierBatch.earlier : []
  const everyFormatRead =
    earlierBatch && !earlierReadFailed ? earlierBatch.everyFormat : uploads?.everyFormat

  const withRevenue = 'days' in revenue ? withRevenueOf(daily, revenue.days) : daily
  const earlierPart =
    earlierPlan && 'tooNew' in earlierPlan
      ? earlierPlan.tooNew
      : earlierDays && earlierReadFailed
        ? { ...earlierDays, refusal: 'read_failed' as const }
        : earlierDays && earlierTotals && earlierRevenue
          ? earlierPartOf(earlierDays, earlierTotals, earlierRevenue, currency)
          : undefined
  const countedVideos =
    format === 'all'
      ? format
      : [...(uploads?.formatByVideo ?? [])].flatMap(([videoId, videoFormat]) =>
          isOfFormat(videoFormat, format) ? [videoId] : [],
        )
  const history = await runScope((tx) => withHistoryOf(tx, channelId, withRevenue, countedVideos))
  // The earlier days whose impressions and CTR count, for the earlier totals and the earlier line.
  const earlierCounted =
    history.history && earlierDays
      ? earlierHistoryDaysOf(earlierDays, history.daily, history.history)
      : null
  const earlierTotalsPart =
    earlierCounted && earlierPart?.totals
      ? {
          ...earlierPart,
          totals: {
            ...earlierPart.totals,
            history: await earlierHistoryOrRefusal(
              runScope,
              channelId,
              earlierCounted,
              countedVideos,
              reporter,
            ),
          },
        }
      : earlierPart
  const earlierEveryDay = earlierReadFailed
    ? { ok: false as const, dailyRefusal: 'read_failed' as const }
    : earlierRequest && earlierSeries && earlierDailyRevenue
      ? earlierDailyOf(earlierRequest, earlierSeries, earlierDailyRevenue)
      : undefined
  const earlierDaily = !earlierEveryDay
    ? {}
    : !earlierEveryDay.ok
      ? { dailyRefusal: earlierEveryDay.dailyRefusal }
      : {
          daily: earlierCounted
            ? await earlierDailyWithHistory(
                runScope,
                channelId,
                earlierEveryDay.daily,
                earlierCounted,
                countedVideos,
                reporter,
              )
            : earlierEveryDay.daily,
        }
  const earlier = earlierTotalsPart && { ...earlierTotalsPart, ...earlierDaily }

  return {
    ok: true,
    answer: {
      window,
      format,
      ...totals.value,
      revenue: revenue.revenue,
      daily: history.daily,
      ...(everyFormatRead?.ok
        ? { everyFormatSubscribers: everyFormatSubscribersOf(daily, everyFormatRead.value) }
        : {}),
      ...(uploads ? { uploads: uploads.uploads } : { uploadsPending: true as const }),
      ...(history.history ? { history: history.history } : {}),
      ...(history.pending ? { historyPending: true as const } : {}),
      ...(subscriberTotal === null ? {} : { subscriberTotal }),
      lastProcessedDay: processedThrough,
      creationDay,
      ...(earlier ? { earlier } : {}),
      ...freshness(),
    },
  }
}
