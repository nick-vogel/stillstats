import { hourMs, type ReadDefinition } from '../read-definition.ts'
import {
  type ChannelRangeRequest,
  channelDailyMetrics,
  channelRangeKeyOf,
} from './channel-metrics.ts'

/** The metrics the channel's daily series asks for each day, in the order the query asks for them. */
export const channelDayMetricNames = [
  'engagedViews',
  'views',
  'estimatedMinutesWatched',
  'subscribersGained',
  'subscribersLost',
  'averageViewDuration',
  'averageViewPercentage',
] as const

/**
 * The whole channel's numbers on one day, each Google's own for the day (ADR 0013): the average
 * view duration, in seconds, is never worked out from the watch time and the views, and the average
 * view percentage is a percent, 22.5 for 22.5%, which can pass 100 (stillstats#634).
 */
export interface ChannelDayTotals extends Record<(typeof channelDayMetricNames)[number], number> {
  /** YYYY-MM-DD, a reporting day in Pacific Time. */
  day: string
}

/**
 * The channel's engaged views, views, watch time, subscribers gained, subscribers lost, average
 * view duration and average view percentage for each day of the range, or one format's, oldest
 * first: one query, `dimensions=day`. A day Google has no row for is absent. A live check on
 * 2026-12-07 answered the first six by day, for every format and with each lowercase
 * `creatorContentType==` filter, as this read sends them, and one on 2026-12-21 answered all seven
 * the same way (stillstats#634).
 */
export const channelDailySeries: ReadDefinition<ChannelRangeRequest, ChannelDayTotals[]> = {
  needs: ['yt-analytics.readonly'],
  // Versioned since the value gained watch time, then subscribers gained, subscribers lost and
  // average view duration, then average view percentage (stillstats#634): a value cached in an old
  // shape is never read as the new one.
  cacheKey: (request) => channelRangeKeyOf('channelDailySeries:v4', request),
  cacheWindowMs: 6 * hourMs,
  fetch: (google, request) => channelDailyMetrics(google, request, channelDayMetricNames),
}

/**
 * `channelDailySeries` over the earlier range a channel summary's charts draw (stillstats#281),
 * cached for 24 hours as `earlierChannelTotals` is, the most ADR 0006 allows: an earlier range
 * lies wholly before the range on view. Its own key, so an entry of the 6-hour read is never
 * answered for 24 hours, versioned since its days gained average view percentage (stillstats#634),
 * so a value cached without it is never read as the new shape.
 */
export const earlierChannelDailySeries: ReadDefinition<ChannelRangeRequest, ChannelDayTotals[]> = {
  ...channelDailySeries,
  cacheKey: (request) => channelRangeKeyOf('earlierChannelDailySeries:v2', request),
  cacheWindowMs: 24 * hourMs,
}
