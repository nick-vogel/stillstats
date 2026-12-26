import {
  addDays,
  type RevenueCurrency,
  type TrafficSource,
  type VideoDetailAnswer,
  type VideoFormat,
  type VideoFormatFilter,
  type VideoHistory,
  type VideoRevenue,
  type WindowAfterPublish,
  type WindowChoice,
} from '@creator-analytics/api-types'
import {
  type DateRange,
  type OneVideoRequest,
  type ReadRefusal,
  type ReadResult,
  type Revenue,
  reportingDayOf,
  type Upload,
  type VideoDayRevenue,
  type YouTubeGateway,
} from '@creator-analytics/youtube-gateway'
import {
  creationDayOf,
  isAwaitingProcessing,
  lastProcessedDaySearch,
  processedThroughOf,
  rangeOf,
  spanOf,
} from './calendar-range.ts'
import { everyDayOf, withRevenueOf } from './daily-series.ts'
import {
  type ReadChannel,
  type ReadChannelMany,
  scopedFreshnessTracker,
  startBackground,
  type UserScope,
} from './freshness.ts'
import { readCurrency } from './preferences.ts'
import { isRevenueRefusal, refusedRevenue } from './revenue-part.ts'
import { readSincePublish } from './since-publish.ts'
import { mergeUploadBatches, noMetrics, publishDayOf, uploadBatchesOf, videoOf } from './uploads.ts'
import { formatOf } from './video-format.ts'
import {
  countedDaysOf,
  newestHistoryAverageOf,
  readVideoHistory,
  type VideoHistoryRead,
  videoReachOf,
  wholeWindowOf,
  withSourceReach,
} from './video-history.ts'
import { dayAfterPublishOf, partialOf, rangeAfterPublish } from './window-after-publish.ts'

/** Why a detail read is refused: the gateway's refusals, or a video the channel does not hold. */
export type VideoDetailRefusal = ReadRefusal | 'video_not_found'

/**
 * The days of the window the video can have numbers for: from the later of the window's first day
 * and the video's publish day. A video not yet published has none, so the range runs backwards.
 */
function videoRangeOf(range: DateRange, publishDay: string | null): DateRange {
  const startDate = publishDay && publishDay > range.startDate ? publishDay : range.startDate
  return { startDate, endDate: range.endDate }
}

type VideoDetailNumbers = Pick<
  VideoDetailAnswer,
  'totals' | 'days' | 'audienceRetention' | 'trafficSources' | 'subscriberSplit'
>

/** The numbers of a video with no day to count in the window, or one awaiting processing. */
const noNumbers: VideoDetailNumbers = {
  totals: noMetrics,
  days: [],
  audienceRetention: [],
  trafficSources: [],
  subscriberSplit: {
    subscribed: { engagedViews: 0, views: 0 },
    unsubscribed: { engagedViews: 0, views: 0 },
  },
}

type RevenuePart =
  | { ok: true; revenue: VideoRevenue; days: VideoDayRevenue[] }
  | ReturnType<typeof refusedRevenue>

/**
 * Finishes the video's revenue part after `videoWindowRevenue` has been read: ends after that one
 * call on `consent_missing` or `not_monetized`, otherwise reads `videoDailyRevenue`.
 */
async function finishRevenuePart(
  readChannel: ReadChannel,
  totals: ReadResult<Revenue>,
  request: OneVideoRequest,
  currency: RevenueCurrency,
): Promise<RevenuePart> {
  if (!totals.ok) return refusedRevenue(totals.refusal)
  const days = await readChannel('videoDailyRevenue', { ...request, currency })
  if (!days.ok) return refusedRevenue(days.refusal)
  return { ok: true, revenue: { ...totals.value, currency }, days: days.value }
}

/**
 * A paid or ended channel's history for the video: its traffic sources with their impressions and
 * CTR, and its totals, its "N of M days" and, in a window after publish, the newest uploads'
 * average of its own format (`all` with none), overall and per traffic source type. The average is
 * left out when a format it needs is refused: the video's own (`format` undefined), or another
 * upload's (stillstats#738).
 */
async function videoHistoryPartOf(
  readMany: ReadChannelMany,
  history: VideoHistoryRead | undefined,
  uploads: Upload[],
  {
    upload,
    format,
    span,
  }: {
    upload: Upload
    format: VideoFormat | null | undefined
    span: { afterPublish: WindowAfterPublish } | { calendar: DateRange }
  },
  sources: TrafficSource[],
  lifetime: DateRange,
): Promise<{ trafficSources: TrafficSource[]; history?: VideoHistory }> {
  const counted = countedDaysOf(span, publishDayOf(upload))
  const afterPublish = 'afterPublish' in span ? span.afterPublish : null
  if (!history) return { trafficSources: sources }

  let newestAverage: VideoHistory['newestAverage']
  if (afterPublish && format !== undefined) {
    const formatFilter: VideoFormatFilter = format ?? 'all'
    const batches = formatFilter === 'all' ? [] : uploadBatchesOf(uploads)
    const contentTypes =
      formatFilter === 'all'
        ? null
        : mergeUploadBatches(
            await readMany(
              batches.map((videoIds) => ({
                name: 'videoContentTypes' as const,
                request: { ...lifetime, videoIds },
              })),
            ),
          )
    if (!contentTypes || contentTypes.ok) {
      newestAverage = newestHistoryAverageOf(
        uploads.map((each) => ({
          video: {
            ...videoOf(each),
            privacy: each.privacy,
            format: contentTypes ? formatOf(contentTypes.byVideo.get(each.videoId)) : null,
          },
          publishDay: publishDayOf(each),
          sources: history.sourcesByVideo.get(each.videoId) ?? [],
        })),
        formatFilter,
        afterPublish,
        history.held,
      )
    }
  }
  const reach = videoReachOf(history, upload.videoId, counted)
  return {
    trafficSources: withSourceReach(sources, history.sourcesByVideo.get(upload.videoId)),
    history: {
      impressions: reach.impressions,
      ctr: reach.ctr,
      firstDay: history.firstDay,
      newestDay: history.newestDay,
      ...(reach.historyPartial ? { partial: reach.historyPartial } : {}),
      ...(newestAverage ? { newestAverage } : {}),
    },
  }
}

/**
 * One video's detail over a window, its revenue with revenue consent. The uploads read comes first,
 * so a video the channel does not hold is refused before any Analytics query. A custom range outside
 * its bounds (`customRangeOf`) is refused with `invalid_range` before any metric read.
 */
export async function videoDetail(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
  videoId: string,
  choice: WindowChoice,
): Promise<
  | { ok: true; answer: VideoDetailAnswer }
  | { ok: false; refusal: VideoDetailRefusal }
  | { ok: false; error: 'invalid_range' }
> {
  const { read, readMany, freshness } = scopedFreshnessTracker(gateway, runScope, channelId)

  // Step 1: uploads (Data API only) + clock/currency in parallel, so an unknown videoId is refused
  // with `video_not_found` before any Analytics query runs.
  const [channel, meta] = await Promise.all([
    read('uploads', {}),
    runScope(async (tx) => ({ now: tx.now, currency: await readCurrency(tx) })),
  ])
  if (!channel.ok) return channel
  const upload = channel.value.uploads.find((candidate) => candidate.videoId === videoId)
  if (!upload) return { ok: false, refusal: 'video_not_found' }

  const { now, currency } = meta
  const today = reportingDayOf(now)
  const publishDay = publishDayOf(upload)
  const lastProcessed = await read('lastProcessedDay', lastProcessedDaySearch(today))
  if (!lastProcessed.ok) return lastProcessed
  const processedThrough = processedThroughOf(lastProcessed.value, today)
  const awaiting = isAwaitingProcessing(publishDay, processedThrough)
  const unprocessed = !publishDay || awaiting
  const { createdAt } = channel.value
  const fullLifetime = rangeOf('lifetime', today, createdAt, processedThrough)
  const lifetimeRange = videoRangeOf(fullLifetime, publishDay)
  const span = spanOf(choice, today, createdAt, processedThrough)
  if (!span) return { ok: false, error: 'invalid_range' }

  const afterPublish = 'afterPublish' in span ? span.afterPublish : null
  const range =
    'afterPublish' in span
      ? rangeAfterPublish(span.afterPublish, publishDay ?? addDays(today, 1), today)
      : videoRangeOf(span.calendar, publishDay)
  const request: OneVideoRequest = { ...range, videoId }

  // Kick off DB history read immediately in parallel with Analytics reads, with a rejection
  // handler attached so a DB error can never become an unhandled rejection or be swallowed behind
  // a Google refusal.
  const counted = countedDaysOf(span, publishDay)
  const historyWindows = new Map<string, DateRange>(
    afterPublish
      ? channel.value.uploads.flatMap((each): [string, DateRange][] => {
          const day = publishDayOf(each)
          return day && day <= today ? [[each.videoId, wholeWindowOf(afterPublish, day)]] : []
        })
      : [],
  )
  if (counted) historyWindows.set(upload.videoId, counted)
  const historyRead = startBackground(
    runScope((tx) => readVideoHistory(tx, channelId, historyWindows)),
  )
  const checkBackground = async () => {
    const outcome = await historyRead
    if (!outcome.ok) throw outcome.error
    return outcome.value
  }

  const needNumbers = !awaiting && request.startDate <= request.endDate
  const formatBatch = awaiting
    ? undefined
    : uploadBatchesOf(channel.value.uploads).find((batch) => batch.includes(videoId))
  const needWindowRevenue = !(range.startDate > range.endDate || unprocessed)
  const needLifetimeRevenueProbe = !needWindowRevenue && !unprocessed

  // Wave 2: batch all primary per-video Analytics reads and the single revenue probe together in
  // ONE `readMany` call (1 SQL query warm; on cold misses `gateMiss` stops after 1 Analytics call
  // on an outage, then runs the rest concurrently).
  const wave2Items = [
    ...(needNumbers
      ? ([
          { name: 'videoWindowSummary', request },
          { name: 'videoDailySeries', request },
          { name: 'audienceRetention', request },
          { name: 'trafficSources', request },
          { name: 'subscriberSplit', request },
        ] as const)
      : []),
    ...(needWindowRevenue
      ? ([{ name: 'videoWindowRevenue', request: { ...request, currency } }] as const)
      : needLifetimeRevenueProbe
        ? ([
            { name: 'videoWindowRevenue', request: { ...lifetimeRange, videoId, currency } },
          ] as const)
        : []),
  ]
  const wave2Results = await readMany(
    wave2Items,
    needNumbers ? { gateMiss: 'videoWindowSummary' } : undefined,
  )
  let cursor = 0

  let numbers: VideoDetailNumbers = noNumbers
  if (needNumbers) {
    const summary = wave2Results[cursor++] as ReadResult<
      Awaited<ReturnType<typeof read<'videoWindowSummary'>>> extends ReadResult<infer V> ? V : never
    >
    const daily = wave2Results[cursor++] as ReadResult<
      Awaited<ReturnType<typeof read<'videoDailySeries'>>> extends ReadResult<infer V> ? V : never
    >
    const retention = wave2Results[cursor++] as ReadResult<
      Awaited<ReturnType<typeof read<'audienceRetention'>>> extends ReadResult<infer V> ? V : never
    >
    const traffic = wave2Results[cursor++] as ReadResult<
      Awaited<ReturnType<typeof read<'trafficSources'>>> extends ReadResult<infer V> ? V : never
    >
    const subscribers = wave2Results[cursor++] as ReadResult<
      Awaited<ReturnType<typeof read<'subscriberSplit'>>> extends ReadResult<infer V> ? V : never
    >
    for (const r of [summary, daily, retention, traffic, subscribers]) {
      if (!r.ok) {
        await checkBackground()
        return r
      }
    }
    if (!summary.ok || !daily.ok || !retention.ok || !traffic.ok || !subscribers.ok) {
      throw new Error('unreachable')
    }
    numbers = {
      totals: summary.value ?? noMetrics,
      days: everyDayOf(request, processedThrough, daily.value, {
        engagedViews: 0,
        views: 0,
        estimatedMinutesWatched: 0,
      }),
      audienceRetention: retention.value.toSorted(
        (a, b) => a.elapsedVideoTimeRatio - b.elapsedVideoTimeRatio,
      ),
      trafficSources: Object.entries(traffic.value)
        .map(([type, values]): TrafficSource => ({ type, ...values }))
        .sort(
          (a, b) =>
            b.engagedViews - a.engagedViews || b.views - a.views || a.type.localeCompare(b.type),
        ),
      subscriberSplit: {
        subscribed: subscribers.value.SUBSCRIBED ?? noNumbers.subscriberSplit.subscribed,
        unsubscribed: subscribers.value.UNSUBSCRIBED ?? noNumbers.subscriberSplit.unsubscribed,
      },
    }
  }

  let revenueTotals: ReadResult<Revenue> | null = null
  let sincePublishCurrency: RevenueCurrency | null = null
  if (needWindowRevenue) {
    revenueTotals = wave2Results[cursor++] as ReadResult<Revenue>
    if (!revenueTotals.ok && !isRevenueRefusal(revenueTotals.refusal)) {
      await checkBackground()
      return revenueTotals
    }
    sincePublishCurrency = revenueTotals.ok ? currency : null
  } else if (needLifetimeRevenueProbe) {
    const probe = wave2Results[cursor++] as ReadResult<Revenue>
    if (!probe.ok && !isRevenueRefusal(probe.refusal)) {
      await checkBackground()
      return probe
    }
    sincePublishCurrency = probe.ok ? currency : null
  }

  // Wave 3: run daily revenue and since-publish in parallel.
  const [revenue, sincePublish] = await Promise.all([
    revenueTotals
      ? finishRevenuePart(read, revenueTotals, request, currency)
      : Promise.resolve(null),
    readSincePublish(
      read,
      readMany,
      videoId,
      publishDay,
      lifetimeRange,
      processedThrough,
      today,
      sincePublishCurrency,
    ),
  ])
  const history = await checkBackground()
  if (revenue && !revenue.ok) return revenue
  if (!sincePublish.ok) return sincePublish

  // The detail stands without the format, which only the newest uploads' average and the player's
  // shape need. So its reads come last, spend only the quota the reads above leave, and a refusal
  // of them never refuses the detail (stillstats#738). `undefined` is a refused format, and null
  // the answer that the video has none.
  const contentTypes = formatBatch
    ? await read('videoContentTypes', { ...fullLifetime, videoIds: formatBatch })
    : undefined
  const videoFormat = !contentTypes
    ? null
    : contentTypes.ok
      ? formatOf(contentTypes.value[videoId])
      : undefined
  const historyPart = await videoHistoryPartOf(
    readMany,
    history,
    channel.value.uploads,
    { upload, format: videoFormat, span },
    numbers.trafficSources,
    fullLifetime,
  )

  const counts =
    revenue && 'days' in revenue ? withRevenueOf(numbers.days, revenue.days) : numbers.days
  const days = afterPublish
    ? counts.map((day) => ({
        ...day,
        dayAfterPublish: dayAfterPublishOf(range.startDate, day.day),
      }))
    : counts

  return {
    ok: true,
    answer: {
      video: {
        ...videoOf(upload),
        privacy: upload.privacy,
        embeddable: upload.embeddable,
        madeForKids: upload.madeForKids,
        format: videoFormat ?? null,
      },
      window: choice.window,
      ...numbers,
      trafficSources: historyPart.trafficSources,
      ...(historyPart.history ? { history: historyPart.history } : {}),
      days,
      ...(revenue ? { revenue: revenue.revenue } : {}),
      sincePublish: sincePublish.value,
      ...(afterPublish ? partialOf(afterPublish, publishDay, processedThrough) : {}),
      awaitingProcessing: awaiting,
      lastProcessedDay: processedThrough,
      creationDay: creationDayOf(createdAt),
      ...freshness(),
    },
  }
}
