import {
  consentSortKeys,
  currencyOf,
  historySortKeys,
  latestPublicUpload,
  type NewestAverage,
  newestAverageSize,
  otherSourcesOf,
  type PublishDayVideo,
  publishDayTopSize,
  type ReachTrafficSourceType,
  type RevenueCurrency,
  rpmRevenueOf,
  type VideoFormatFilter,
  type VideoListAnswer,
  type VideoListRevenueNotRead,
  type VideoRow,
  type VideoRowNumbers,
  type VideoSortKey,
  type Visibility,
  type WindowAfterPublish,
  type WindowChoice,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import { entitlementOf, historyReadable } from '@creator-analytics/entitlements'
import {
  type CreatorContentType,
  type DateRange,
  type ReadRefusal,
  type ReadResult,
  type Revenue,
  reportingDayOf,
  type Upload,
  type VideoRangeRequest,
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
import { noRevenue } from './daily-series.ts'
import {
  type BackgroundRead,
  type ReadChannelMany,
  scopedFreshnessTracker,
  startBackground,
  type UserScope,
} from './freshness.ts'
import { isOneOf } from './one-of.ts'
import { readPreferences } from './preferences.ts'
import { drawableVideoIdsOf } from './retention-curves.ts'
import { refusedRevenue } from './revenue-part.ts'
import {
  byPublishTime,
  mergeUploadBatches,
  newestFirst,
  noAddedMetrics,
  noMetrics,
  publishDayOf,
  uploadBatchesOf,
  videoOf,
} from './uploads.ts'
import { formatOf, isOfFormat } from './video-format.ts'
import {
  countedDaysOf,
  newestHistoryAverageOf,
  readVideoHistory,
  sourcesOf,
  videoReachOf,
} from './video-history.ts'
import {
  dailyRowsQueriesOf,
  engagedViewsByDayOf,
  partialOf,
  rangeAfterPublish,
} from './window-after-publish.ts'

export const maxPageSize = 50

export interface VideoListSort {
  key: VideoSortKey
  direction: 'ascending' | 'descending'
}

export type VideoListRequest = WindowChoice & {
  /** From 1. */
  page: number
  /** From 1 to `maxPageSize`. */
  pageSize: number
  includeScheduled: boolean
  sort: VideoListSort
  format: VideoFormatFilter
  visibility: Visibility
  /**
   * Null lists every upload. A set lists only those of its ids among the uploads, in any visibility
   * and scheduled ones included, whatever `visibility` and `includeScheduled` say, and reads no
   * revenue unless the sort needs it.
   */
  ids: ReadonlySet<string> | null
  /** Null counts every traffic source in each row's impressions and CTR; a type counts it alone. */
  trafficSource: ReachTrafficSourceType | null
  /** From 1: a video with fewer impressions leaves the list before the sort and paging. */
  minImpressions: number | null
  /** Lists only the videos with a stored retention curve that has points, before the sort and paging. */
  withRetentionCurve: boolean
  /** Reads no revenue unless the sort needs it. */
  withoutRevenue: boolean
}

// A scheduled video is private to Google, but `includeScheduled` alone decides whether it lists.
function isOfVisibility(video: VideoRow, visibility: Visibility): boolean {
  return video.scheduled || visibility === 'all' || video.privacy === 'public'
}

// The metrics `noAddedMetrics` holds, which its type makes every video metric but the percentage.
const addedMetricNames = Object.keys(noAddedMetrics) as (keyof typeof noAddedMetrics)[]

/**
 * Each upload's publish day (`publishDayOf`), by video id: a scheduled video's is the day it is
 * scheduled for, and an upload with neither time has null.
 */
type PublishDays = ReadonlyMap<string, string | null>

/**
 * Each upload's publish day, by video id, read once a request: the list asks for each one several
 * times, and reading it from the upload costs a date parse and a time zone format each time
 * (stillstats#218). One entry a video, so a video the uploads list repeats is read once.
 */
function publishDaysOf(uploads: Upload[]): PublishDays {
  return new Map(uploads.map((upload) => [upload.videoId, publishDayOf(upload)]))
}

/** The publish day of each video published by today, by video id. */
function publishDaysThrough(publishDays: PublishDays, today: string): Map<string, string> {
  return new Map(
    [...publishDays].flatMap(([videoId, publishDay]): [string, string][] =>
      publishDay && publishDay <= today ? [[videoId, publishDay]] : [],
    ),
  )
}

/**
 * Each published video's own days of the window after publish, by video id, read concurrently over
 * the daily rows queries that cover every video's window. A video Google answers no day for is
 * absent. The first query runs before the rest, so an outage costs one query, and a channel outside
 * the YouTube Partner Program one revenue query.
 */
async function daysAfterPublish<Day extends { day: string }>(
  publishDays: PublishDays,
  window: WindowAfterPublish,
  today: string,
  readBatch: (
    queries: VideoRangeRequest[],
  ) => Promise<readonly ReadResult<Record<string, Day[]>>[]>,
): Promise<{ ok: true; byVideo: Map<string, Day[]> } | { ok: false; refusal: ReadRefusal }> {
  const publishedDays = publishDaysThrough(publishDays, today)
  const published = [...publishedDays].map(([videoId, publishDay]) => ({ videoId, publishDay }))
  const queries = dailyRowsQueriesOf(published, window, today)
  const [firstQuery, ...restQueries] = queries
  if (!firstQuery) return { ok: true, byVideo: new Map() }

  const [first] = await readBatch([firstQuery])
  if (!first) return { ok: true, byVideo: new Map() }
  if (!first.ok) return first
  const batches = [first, ...(await readBatch(restQueries))]

  const byVideo = new Map<string, Day[]>()
  for (const batch of batches) {
    if (!batch.ok) return batch
    for (const [videoId, days] of Object.entries(batch.value)) {
      const publishDay = publishedDays.get(videoId)
      if (!publishDay) continue
      // The query's days run past the video's own window when another video's window shares them,
      // and a window that runs over several queries answers some of its days in each.
      const { startDate, endDate } = rangeAfterPublish(window, publishDay, today)
      const inWindow = days.filter(({ day }) => day >= startDate && day <= endDate)
      byVideo.set(videoId, [...(byVideo.get(videoId) ?? []), ...inWindow])
    }
  }
  return { ok: true, byVideo }
}

/** Each video's days added up with `add`, by video id. */
function addedUp<Day, Sum>(
  days: { ok: true; byVideo: Map<string, Day[]> } | { ok: false; refusal: ReadRefusal },
  add: (days: Day[]) => Sum,
): { ok: true; byVideo: Map<string, Sum> } | { ok: false; refusal: ReadRefusal } {
  if (!days.ok) return days
  return {
    ok: true,
    byVideo: new Map([...days.byVideo].map(([videoId, rows]) => [videoId, add(rows)])),
  }
}

/**
 * Each published video's own days of the window after publish added up, by video id, and the days
 * themselves in `daysByVideo`, which the launch chart draws. A percentage does not add, so there is
 * no average percentage viewed. A video Google answers no day for is absent from both.
 */
async function metricsAfterPublish(
  readMany: ReadChannelMany,
  publishDays: PublishDays,
  window: WindowAfterPublish,
  today: string,
): Promise<
  | {
      ok: true
      byVideo: Map<string, VideoRowNumbers>
      daysByVideo: Map<string, { day: string; engagedViews: number }[]>
    }
  | { ok: false; refusal: ReadRefusal }
> {
  const days = await daysAfterPublish(publishDays, window, today, (queries) =>
    readMany(queries.map((query) => ({ name: 'videoDailyRows' as const, request: query }))),
  )
  if (!days.ok) return days
  const added = addedUp(days, (rows) => {
    const metrics: VideoRowNumbers = { ...noAddedMetrics }
    for (const row of rows) for (const name of addedMetricNames) metrics[name] += row[name]
    return metrics
  })
  return added.ok ? { ...added, daysByVideo: days.byVideo } : added
}

/** The revenue's amounts, each added up on its own. */
const revenueNames = Object.keys(noRevenue) as (keyof Revenue)[]

/**
 * The list's revenue by video id, a video Google answers no row for absent, and `reported`: whether
 * Google answered a revenue row, even one of 0, for any upload, which it does not for a channel it
 * answers with no rows in place of a 403 (#119, W21).
 */
type RevenueRead =
  | { ok: true; byVideo: Map<string, Revenue>; reported: boolean }
  | { ok: false; refusal: ReadRefusal }

/** A calendar window's revenue read, reported when Google answered any video a row. */
function reportedOf(
  read: { ok: true; byVideo: Map<string, Revenue> } | { ok: false; refusal: ReadRefusal },
): RevenueRead {
  return read.ok ? { ...read, reported: read.byVideo.size > 0 } : read
}

/**
 * Each published video's own revenue days of the window after publish added up, its sources too,
 * by video id, over the same queries as its other numbers. A video Google answers no day for is
 * absent. Google leaves each day with no revenue out of those rows, so when no video answers a day,
 * `reported` comes from each video's revenue over the days every window covers, which answers a
 * row of 0 for a video that earned nothing.
 */
async function revenueAfterPublish(
  readMany: ReadChannelMany,
  uploads: Upload[],
  publishDays: PublishDays,
  window: WindowAfterPublish,
  today: string,
  currency: RevenueCurrency,
): Promise<RevenueRead> {
  const days = await daysAfterPublish(publishDays, window, today, (queries) =>
    readMany(
      queries.map((query) => ({
        name: 'videoDailyRevenueRows' as const,
        request: { ...query, currency },
      })),
    ),
  )
  const revenue = addedUp(days, (rows) => {
    const sum = { ...noRevenue }
    for (const row of rows) for (const name of revenueNames) sum[name] += row[name]
    return sum
  })
  if (!revenue.ok) return revenue
  if (revenue.byVideo.size > 0) return { ...revenue, reported: true }
  const publishedDays = publishDaysThrough(publishDays, today)
  const ranges = [...publishedDays.values()].map((publishDay) =>
    rangeAfterPublish(window, publishDay, today),
  )
  const startDate = ranges.map((range) => range.startDate).toSorted()[0]
  const endDate = ranges.map((range) => range.endDate).toSorted()[ranges.length - 1]
  if (!startDate || !endDate) return { ...revenue, reported: false }
  const publishedUploads = uploads.filter(({ videoId }) => publishedDays.has(videoId))
  const batches = uploadBatchesOf(publishedUploads)
  const totals = mergeUploadBatches(
    await readMany(
      batches.map((videoIds) => ({
        name: 'videoRevenue' as const,
        request: { startDate, endDate, videoIds, currency },
      })),
    ),
  )
  if (!totals.ok) return totals
  return { ...revenue, reported: totals.byVideo.size > 0 }
}

type RevenuePart =
  | {
      ok: true
      revenue:
        | { currency: RevenueCurrency; byVideo: Map<string, Revenue>; reported: boolean }
        | VideoListRevenueNotRead
    }
  | ReturnType<typeof refusedRevenue>

/**
 * The list's revenue from the read of each video's own estimated revenue and its sources over the
 * window, in the creator's saved currency: by video id, a video Google answers no row for absent. A
 * read refused for want of consent or for a channel outside the YouTube Partner Program, which ends
 * at its first refused query, leaves the list answering without revenue; any other refusal refuses
 * the list. A null read is one the list did not make, and its answer says so.
 */
function revenuePartOf(currency: RevenueCurrency, revenue: RevenueRead | null): RevenuePart {
  if (!revenue) return { ok: true, revenue: { notRead: true } }
  if (!revenue.ok) return refusedRevenue(revenue.refusal)
  return { ok: true, revenue: { currency, byVideo: revenue.byVideo, reported: revenue.reported } }
}

/** Whether the key sorts by revenue, one of its sources or RPM, which need revenue consent. */
function isRevenueSortKey(key: VideoSortKey): boolean {
  return isOneOf(consentSortKeys, key)
}

type VideoOrder = (a: VideoRow, b: VideoRow) => number

/**
 * A video's value for a metric sort. Its RPM is the revenue `rpmRevenueOf` counts per 1,000
 * engaged views, 0 with no revenue: the whole estimated revenue, or ads plus YouTube Premium with
 * the RPM switch on. A video with zero engaged views has none, and `orderOf` puts it last. Its
 * impressions and CTR are its row's, from the history; a video with no impressions has no CTR, and
 * `orderOf` puts it last too.
 */
function sortValueOf(
  video: VideoRow,
  key: Exclude<VideoSortKey, 'publishedAt'>,
  adsAndPremiumOnly: boolean,
): number {
  const { estimatedRevenue = 0, estimatedAdRevenue = 0, estimatedRedPartnerRevenue = 0 } = video
  const amounts = { estimatedRevenue, estimatedAdRevenue, estimatedRedPartnerRevenue }
  if (key === 'rpm')
    return video.engagedViews > 0
      ? (rpmRevenueOf(amounts, adsAndPremiumOnly) / video.engagedViews) * 1000
      : 0
  if (key !== 'otherSources') return video[key] ?? 0
  return otherSourcesOf(amounts)
}

/**
 * Whether a video has no value for the sort's key: zero engaged views earn no RPM, and no
 * impressions give no CTR.
 */
function hasNoValue(video: VideoRow, key: VideoSortKey): boolean {
  if (key === 'ctr') return video.ctr == null
  return key === 'rpm' && !(video.engagedViews > 0)
}

/**
 * Whether a video's number for the sort's key covers fewer days than the window's: a window after
 * publish Google has not processed whole, or for impressions and CTR, counted days the history does
 * not hold whole.
 */
function isPartialFor(video: VideoRow, key: VideoSortKey): boolean {
  return !!video.partial || (isOneOf(historySortKeys, key) && !!video.historyPartial)
}

/**
 * The order a sort asks for. In a metric sort, partial videos follow every complete one, as their
 * numbers cover fewer days (`isPartialFor`), and in an RPM sort, videos with zero engaged views,
 * or in a CTR sort videos with no impressions, follow the others of each, in either direction.
 * Videos that tie on a metric run newest first.
 */
function orderOf({ key, direction }: VideoListSort, adsAndPremiumOnly: boolean): VideoOrder {
  const sign = direction === 'ascending' ? 1 : -1
  if (key === 'publishedAt') return byPublishTime(sign)
  return (a, b) =>
    Number(isPartialFor(a, key)) - Number(isPartialFor(b, key)) ||
    Number(hasNoValue(a, key)) - Number(hasNoValue(b, key)) ||
    sign * (sortValueOf(a, key, adsAndPremiumOnly) - sortValueOf(b, key, adsAndPremiumOnly)) ||
    newestFirst(a, b)
}

/**
 * The `publishDayTopSize` videos with the most engaged views on their publish day, most first, ties
 * newest first. A video with no processed day has no publish day number, and is left out.
 */
function publishDayTopOf(listed: VideoRow[]): PublishDayVideo[] {
  const publishDayViewsOf = (video: VideoRow) => video.engagedViewsByDay?.[0]
  return listed
    .filter((video) => publishDayViewsOf(video) !== undefined)
    .toSorted(
      (a, b) => (publishDayViewsOf(b) ?? 0) - (publishDayViewsOf(a) ?? 0) || newestFirst(a, b),
    )
    .slice(0, publishDayTopSize)
    .map((video) => ({
      id: video.id,
      title: video.title,
      publishedAt: video.publishedAt,
      engagedViews: publishDayViewsOf(video) ?? 0,
    }))
}

/**
 * The average engaged views of the `newestAverageSize` newest uploads of the format, over the
 * window's rows of every upload, or undefined when fewer than 2 qualify.
 */
function newestAverageOf(
  rows: VideoRow[],
  formatFilter: VideoFormatFilter,
): NewestAverage | undefined {
  const newest = rows
    .filter(
      (video) =>
        latestPublicUpload(video) && !video.partial && isOfFormat(video.format, formatFilter),
    )
    .toSorted(newestFirst)
    .slice(0, newestAverageSize)
  const count = newest.length
  if (count < 2) return undefined
  const sum = newest.reduce((total, video) => total + video.engagedViews, 0)
  return { format: formatFilter, count, engagedViews: sum / count }
}

/**
 * A paid or ended channel's history on the list: each row's impressions, CTR and "N of M days"
 * over its counted days (`countedDaysOf`), of the traffic source alone when one is set, the
 * history's two ends, and in a window after publish the newest uploads' average impressions and CTR
 * over every upload's row, as `newestAverage` is, and of the same traffic source.
 * The rows as they are, and no answer field, for a free channel, an ended one past its purge date,
 * or one whose history holds no day.
 */
function historyPartOf(
  publishDays: PublishDays,
  rows: VideoRow[],
  span: { afterPublish: WindowAfterPublish } | { calendar: DateRange },
  formatFilter: VideoFormatFilter,
  trafficSource: ReachTrafficSourceType | null,
  history: Awaited<ReturnType<typeof readVideoHistory>>,
): {
  rows: VideoRow[]
  answer: Pick<VideoListAnswer, 'history' | 'newestHistoryAverage'>
} {
  if (!history) return { rows, answer: {} }
  const average =
    'afterPublish' in span
      ? newestHistoryAverageOf(
          rows.map((video) => ({
            video,
            publishDay: publishDays.get(video.id) ?? null,
            sources: sourcesOf(history, video.id, trafficSource),
          })),
          formatFilter,
          span.afterPublish,
          history.held,
        )
      : undefined
  return {
    rows: rows.map((video) => ({
      ...video,
      ...videoReachOf(
        history,
        video.id,
        countedDaysOf(span, publishDays.get(video.id) ?? null),
        trafficSource,
      ),
    })),
    answer: {
      history: { firstDay: history.firstDay, newestDay: history.newestDay },
      ...(average
        ? {
            newestHistoryAverage: {
              format: average.format,
              count: average.count,
              impressions: average.impressions,
              ctr: average.ctr,
              ...(trafficSource === null ? {} : { trafficSource }),
            },
          }
        : {}),
    },
  }
}

export async function listVideos(
  gateway: YouTubeGateway,
  runScope: UserScope,
  channelId: string,
  listRequest: VideoListRequest,
): Promise<
  | { ok: true; answer: VideoListAnswer }
  | { ok: false; refusal: ReadRefusal }
  | { ok: false; error: 'invalid_range' }
  | { ok: false; error: 'sort_without_history' }
  | { ok: false; error: 'filter_without_history' }
> {
  const {
    page,
    pageSize,
    includeScheduled,
    window,
    sort,
    format: formatFilter,
    visibility,
    ids,
    trafficSource,
    minImpressions,
    withRetentionCurve,
    withoutRevenue,
  } = listRequest
  const { read, readMany, freshness } = scopedFreshnessTracker(gateway, runScope, channelId)
  const historySort = isOneOf(historySortKeys, sort.key)
  const historyFilter = trafficSource !== null || minImpressions !== null || withRetentionCurve

  // Wave 0: read preferences and check pre-flight refusals (connection, revenue sort consent,
  // history entitlement) in ONE tiny DB transaction so refused requests spend zero Google quota.
  const preflight = await runScope(async (tx) => {
    const uploadsRefusal = await gateway.connectionRefusal(tx, channelId, 'uploads')
    if (uploadsRefusal) return { ok: false as const, refusal: uploadsRefusal }
    if (
      isRevenueSortKey(sort.key) &&
      (await gateway.connectionRefusal(tx, channelId, 'videoRevenue')) === 'consent_missing'
    ) {
      return { ok: false as const, refusal: 'consent_missing' as const }
    }
    if ((historySort || historyFilter) && !historyReadable(await entitlementOf(tx, channelId))) {
      return {
        ok: false as const,
        error: historySort
          ? ('sort_without_history' as const)
          : ('filter_without_history' as const),
      }
    }
    return { ok: true as const, now: tx.now, saved: await readPreferences(tx) }
  })
  if (!preflight.ok) return preflight
  const { now, saved } = preflight
  const today = reportingDayOf(now)
  const isAfterPublish = isOneOf(windowsAfterPublish, window)
  // The extension shows no revenue, the slowest read of a lifetime list. Only it names its videos,
  // and from stillstats#873 on it asks for no revenue on every list. A revenue sort still reads it,
  // since it would order rows by zeros (stillstats#872).
  const readsRevenue = (ids === null && !withoutRevenue) || isRevenueSortKey(sort.key)

  // Wave 1: read uploads, then lastProcessedDay, so a refused uploads read stops before the Analytics
  // query. Both are singleflight-shared with /summary.
  const channel = await read('uploads', {})
  if (!channel.ok) return channel
  const lastProcessed = await read('lastProcessedDay', lastProcessedDaySearch(today))
  if (!lastProcessed.ok) return lastProcessed
  const { createdAt, uploads } = channel.value
  const processedThrough = processedThroughOf(lastProcessed.value, today)
  const span = spanOf(listRequest, today, createdAt, processedThrough)
  if (!span) return { ok: false, error: 'invalid_range' }

  const currency = currencyOf(saved)
  const batches = uploadBatchesOf(uploads)
  const publishDays = publishDaysOf(uploads)
  const lifetime = rangeOf('lifetime', today, createdAt, processedThrough)

  // Kick off DB history + drawable-curves reads in parallel with Google reads, with rejection
  // handlers attached immediately so a DB error can never become an unhandled rejection or be
  // swallowed behind a Google refusal. A window after publish reads every upload's history, since
  // the newest uploads' average counts videos `ids` leaves out. Any other reads the asked videos'.
  const historyWindows = new Map(
    [...publishDays].flatMap(([videoId, publishDay]): [string, DateRange][] => {
      if (ids && !isAfterPublish && !ids.has(videoId)) return []
      const range = countedDaysOf(span, publishDay)
      return range ? [[videoId, range]] : []
    }),
  )
  const historyRead = startBackground(
    runScope((tx) => readVideoHistory(tx, channelId, historyWindows)),
  )
  const drawableRead: Promise<BackgroundRead<ReadonlySet<string> | null>> = withRetentionCurve
    ? startBackground(runScope((tx) => drawableVideoIdsOf(tx, channelId)))
    : Promise.resolve({ ok: true as const, value: null })

  const unwrapBackground = async () => {
    const [historyOutcome, drawableOutcome] = await Promise.all([historyRead, drawableRead])
    if (!historyOutcome.ok) throw historyOutcome.error
    if (!drawableOutcome.ok) throw drawableOutcome.error
    return { history: historyOutcome.value, drawable: drawableOutcome.value }
  }

  let revenueRead: RevenueRead | null
  let metrics:
    | {
        ok: true
        byVideo: Map<string, VideoRowNumbers>
        daysByVideo?: Map<string, { day: string; engagedViews: number }[]>
      }
    | { ok: false; refusal: ReadRefusal }
  let contentTypes:
    | { ok: true; byVideo: Map<string, CreatorContentType> }
    | { ok: false; refusal: ReadRefusal }

  if ('afterPublish' in span) {
    // Window after publish: probe daily metrics first so an Analytics outage stops after 1 unit,
    // then run revenue and content types concurrently.
    metrics = await metricsAfterPublish(readMany, publishDays, span.afterPublish, today)
    if (!metrics.ok) {
      await unwrapBackground()
      return metrics
    }
    const [revRes, ctReads] = await Promise.all([
      readsRevenue
        ? revenueAfterPublish(readMany, uploads, publishDays, span.afterPublish, today, currency)
        : null,
      readMany(
        batches.map((videoIds) => ({
          name: 'videoContentTypes' as const,
          request: { ...lifetime, videoIds },
        })),
      ),
    ])
    revenueRead = revRes
    contentTypes = mergeUploadBatches(ctReads)
  } else {
    // Calendar/lifetime window: batch ALL videoMetrics, ALL videoContentTypes, and ALL videoRevenue
    // batches together in ONE readMany (1 SQL query on warm cache; on cold cache, `gateMiss` stops
    // after 1 Analytics call on an outage and `probeMissGroup` stops after 1 revenue call when
    // non-monetized). When Google has just answered `lastProcessedDay` in this request, that answer
    // is the gate and every read runs at once (stillstats#871); a cached day says nothing of Google
    // now, so the gate stays.
    const metricItems = batches.map((videoIds) => ({
      name: 'videoMetrics' as const,
      request: { ...span.calendar, videoIds },
    }))
    const contentTypeItems = batches.map((videoIds) => ({
      name: 'videoContentTypes' as const,
      request: { ...lifetime, videoIds },
    }))
    const revenueItems = (readsRevenue ? batches : []).map((videoIds) => ({
      name: 'videoRevenue' as const,
      request: { ...span.calendar, videoIds, currency },
    }))

    const combined = await readMany([...metricItems, ...contentTypeItems, ...revenueItems], {
      ...(lastProcessed.fromCache ? { gateMiss: 'videoMetrics' as const } : {}),
      probeMissGroup: new Set(['videoRevenue'] as const),
    })
    const metricResults = combined.slice(0, batches.length) as ReadResult<
      Record<string, VideoRowNumbers>
    >[]
    const contentTypeResults = combined.slice(batches.length, batches.length * 2) as ReadResult<
      Record<string, CreatorContentType>
    >[]
    const revenueResults = combined.slice(batches.length * 2) as ReadResult<
      Record<string, Revenue>
    >[]

    metrics = mergeUploadBatches(metricResults)
    contentTypes = mergeUploadBatches(contentTypeResults)
    revenueRead = readsRevenue ? reportedOf(mergeUploadBatches(revenueResults)) : null
  }

  const revenuePart = revenuePartOf(currency, revenueRead)
  if (!revenuePart.ok) {
    await unwrapBackground()
    return revenuePart
  }
  if (!metrics.ok) {
    await unwrapBackground()
    return metrics
  }
  if (!contentTypes.ok) {
    await unwrapBackground()
    return contentTypes
  }

  const { revenue } = revenuePart
  const { rowRevenueOf, listRevenue } =
    'byVideo' in revenue
      ? {
          rowRevenueOf: (videoId: string) => revenue.byVideo.get(videoId) ?? noRevenue,
          listRevenue: { currency: revenue.currency, reported: revenue.reported },
        }
      : { rowRevenueOf: () => ({}), listRevenue: revenue }

  const none = isAfterPublish ? noAddedMetrics : noMetrics
  const rows = uploads.map((upload): VideoRow => {
    const publishDay = publishDays.get(upload.videoId) ?? null
    return {
      ...videoOf(upload),
      privacy: upload.privacy,
      format: formatOf(contentTypes.byVideo.get(upload.videoId)),
      ...(metrics.byVideo.get(upload.videoId) ?? none),
      ...rowRevenueOf(upload.videoId),
      ...(isAfterPublish ? partialOf(window, publishDay, processedThrough) : {}),
      ...(metrics.daysByVideo && isAfterPublish
        ? {
            engagedViewsByDay: engagedViewsByDayOf(
              window,
              publishDay,
              processedThrough,
              metrics.daysByVideo.get(upload.videoId) ?? [],
            ),
          }
        : {}),
      awaitingProcessing: isAwaitingProcessing(publishDay, processedThrough),
    }
  })
  const { history, drawable } = await unwrapBackground()
  const historyPart = historyPartOf(publishDays, rows, span, formatFilter, trafficSource, history)
  const listed = historyPart.rows.filter(
    (video) =>
      (ids
        ? ids.has(video.id)
        : (includeScheduled || !video.scheduled) && isOfVisibility(video, visibility)) &&
      isOfFormat(video.format, formatFilter),
  )
  // The minimum guards the sort the creator sees, so it counts the row's own impressions, of the
  // traffic source when one is set. A row without impressions, as with no `history`, is kept.
  const shown = listed.filter(
    (video) =>
      (minImpressions === null ||
        video.impressions === undefined ||
        video.impressions >= minImpressions) &&
      (drawable === null || drawable.has(video.id)),
  )
  const videos = shown
    .toSorted(orderOf(sort, !!saved.rpmAdsAndPremiumOnly))
    .slice((page - 1) * pageSize, page * pageSize)
  const newestAverage = isAfterPublish ? newestAverageOf(rows, formatFilter) : undefined

  return {
    ok: true,
    answer: {
      videos,
      window,
      page,
      pageSize,
      pageCount: Math.ceil(shown.length / pageSize),
      revenue: listRevenue,
      lastProcessedDay: processedThrough,
      creationDay: creationDayOf(createdAt),
      ...(isAfterPublish ? { publishDayTop: publishDayTopOf(listed) } : {}),
      ...(newestAverage ? { newestAverage } : {}),
      ...historyPart.answer,
      ...freshness(),
    },
  }
}
