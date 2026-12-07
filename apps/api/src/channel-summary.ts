import type {
  ChannelRevenue,
  ChannelSummaryAnswer,
  RevenueCurrency,
  SummaryRequest,
  SummaryUpload,
  VideoFormat,
  VideoFormatFilter,
  Visibility,
} from '@creator-analytics/api-types'
import {
  type ChannelDayRevenue,
  type ChannelDayTotals,
  type ChannelUploads,
  type FilterContentType,
  type ReadRefusal,
  type ReadResult,
  type Revenue,
  reportingDayOf,
  type YouTubeGateway,
} from '@creator-analytics/youtube-gateway'
import { channelRangeScoped, rangeOf } from './calendar-range.ts'
import { withHistoryOf } from './channel-history.ts'
import { everyDayOf, withRevenueOf } from './daily-series.ts'
import { type ReadChannelMany, scopedFreshnessTracker, type UserScope } from './freshness.ts'
import { readCurrency } from './preferences.ts'
import { refusedRevenue } from './revenue-part.ts'
import { mergeUploadBatches, publishDayOf, publishTimeOf, uploadBatchesOf } from './uploads.ts'
import { formatOf, isOfFormat } from './video-format.ts'
import { newestFirst } from './video-list.ts'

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
}

type RevenuePart =
  | { ok: true; revenue: ChannelRevenue; days: ChannelDayRevenue[] }
  | ReturnType<typeof refusedRevenue>

const summaryRevenueProbe = new Set([
  'channelRevenue',
  'channelDailyRevenue',
  'channelRevenueByFormat',
] as const)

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
 * The uploads published on a day the daily series holds (`everyDayOf`), of the format and the
 * visibility asked for, newest first, and the lifetime format of every upload. A scheduled upload
 * is never among the first. Each upload's format is its lifetime one, read as the video list reads
 * it: the uploads read, then the content types of every upload over lifetime in the list's
 * batches (fetched concurrently in one batch), so the summary shares the list's cache entries.
 */
async function uploadsPartOf(
  readMany: ReadChannelMany,
  channel: ReadResult<ChannelUploads>,
  dailyDays: ReadonlySet<string>,
  today: string,
  processedThrough: string,
  { format, visibility }: { format: VideoFormatFilter; visibility: Visibility },
): Promise<
  | { ok: true; uploads: SummaryUpload[]; formatByVideo: Map<string, VideoFormat | null> }
  | { ok: false; refusal: ReadRefusal }
> {
  if (!channel.ok) return channel
  const { createdAt, uploads } = channel.value
  const lifetime = rangeOf('lifetime', today, createdAt, processedThrough)
  const batches = uploadBatchesOf(uploads)
  const contentTypeReads = await readMany(
    batches.map((videoIds) => ({
      name: 'videoContentTypes' as const,
      request: { ...lifetime, videoIds },
    })),
  )
  const contentTypes = mergeUploadBatches(contentTypeReads)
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
  }
}

/**
 * The whole channel, or one format of it, over a calendar window or lifetime: its totals, the
 * subscribers gained and the average view duration among them, read in one query, its daily series
 * and revenue, with a format chosen the whole channel's subscribers gained and lost by day
 * (`everyFormatSubscribers`, since YouTube ties almost no unsubscribes to a format), the uploads
 * published in it (`uploadsPartOf`) and, for a paid channel, its impressions and CTR history
 * (`withHistoryOf`). One format's history counts the videos of that
 * lifetime format; a video outside the uploads counts only in every format. A custom range outside
 * its bounds (`customRangeOf`) is refused with `invalid_range` before any metric read.
 */
export async function summariseChannel(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
  summary: SummaryRequest,
): Promise<
  | { ok: true; answer: ChannelSummaryAnswer }
  | { ok: false; refusal: ReadRefusal }
  | { ok: false; error: 'invalid_range' }
> {
  const { readMany, freshness } = scopedFreshnessTracker(gateway, runScope, channelId)
  const { window, format, visibility } = summary

  const { now, currency } = await runScope(async (tx) => ({
    now: tx.now,
    currency: await readCurrency(tx),
  }))
  const today = reportingDayOf(now)

  const channelRange = await channelRangeScoped(readMany, today, summary)
  if (!channelRange.ok) return channelRange
  const { range, processedThrough, creationDay, subscriberTotal } = channelRange

  const creatorContentType = contentTypeOfFormat[format]
  const request = creatorContentType ? { ...range, creatorContentType } : range
  const inCurrency = { ...request, currency }

  // Wave 2: read totals, daily series, all three revenue reads, and uploads in ONE batched cache
  // check. `gateMiss: 'channelTotals'` guarantees a failing Analytics API stops before spending any
  // Data API quota on `uploads` or extra Analytics calls; once `channelTotals` answers, the rest
  // run concurrently (and `uploads` joins any concurrent `/videos` load via singleflight).
  // With a format chosen, the series of every format joins the batch for the whole channel's
  // subscribers, sharing the cache entry of the every-format summary's own series.
  const everyFormatSeriesRead = creatorContentType
    ? [{ name: 'channelDailySeries', request: range } as const]
    : []
  const [
    totals,
    series,
    revenueTotals,
    revenueDays,
    revenueByFormat,
    channelUploads,
    everyFormatSeries,
  ] = await readMany(
    [
      { name: 'channelTotals', request },
      { name: 'channelDailySeries', request },
      { name: 'channelRevenue', request: inCurrency },
      { name: 'channelDailyRevenue', request: inCurrency },
      {
        name: 'channelRevenueByFormat',
        request: { startDate: range.startDate, endDate: range.endDate, currency },
      },
      { name: 'uploads', request: {} },
      ...everyFormatSeriesRead,
    ] as const,
    { gateMiss: 'channelTotals', probeMissGroup: summaryRevenueProbe },
  )
  if (!totals.ok) return totals
  if (!series.ok) return series
  if (everyFormatSeries && !everyFormatSeries.ok) return everyFormatSeries
  const revenue = revenuePartOf(revenueTotals, revenueDays, revenueByFormat, currency)
  if (!revenue.ok) return revenue

  const daily = everyDayOf(range, processedThrough, series.value, noChannelDay)
  const dailyDays = new Set(daily.map(({ day }) => day))
  const uploads = await uploadsPartOf(
    readMany,
    channelUploads,
    dailyDays,
    today,
    processedThrough,
    {
      format,
      visibility,
    },
  )
  if (!uploads.ok) return uploads

  const withRevenue = 'days' in revenue ? withRevenueOf(daily, revenue.days) : daily
  const history = await runScope((tx) =>
    withHistoryOf(tx, channelId, withRevenue, (videoId) => {
      const videoFormat = uploads.formatByVideo.get(videoId)
      return format === 'all' || (videoFormat !== undefined && isOfFormat(videoFormat, format))
    }),
  )

  return {
    ok: true,
    answer: {
      window,
      format,
      ...totals.value,
      revenue: revenue.revenue,
      daily: history.daily,
      ...(everyFormatSeries
        ? {
            everyFormatSubscribers: everyDayOf(
              range,
              processedThrough,
              everyFormatSeries.value,
              noChannelDay,
            ).map(({ day, subscribersGained, subscribersLost }) => ({
              day,
              subscribersGained,
              subscribersLost,
            })),
          }
        : {}),
      uploads: uploads.uploads,
      ...(history.history ? { history: history.history } : {}),
      ...(subscriberTotal === null ? {} : { subscriberTotal }),
      lastProcessedDay: processedThrough,
      creationDay,
      ...freshness(),
    },
  }
}
