import { hourMs, type ReadDefinition } from '../read-definition.ts'
import { type ChannelRangeRequest, channelMetrics, channelRangeKeyOf } from './channel-metrics.ts'

/**
 * The whole channel's numbers over a range, as YouTube totals them. Each is Google's own number for
 * the range and the format, never a sum or an average of others (ADR 0013): one format's
 * subscribers gained, for one, are not a share of every format's.
 */
export interface ChannelTotals {
  engagedViews: number
  views: number
  estimatedMinutesWatched: number
  subscribersGained: number
  /** In seconds, as Google reports it. */
  averageViewDuration: number
  /**
   * A percent, as Google reports it: 22.5 is 22.5%, never a share from 0 to 1, and it can pass 100,
   * as on a Short that loops (stillstats#634).
   */
  averageViewPercentage: number
}

/** The metrics of `ChannelTotals`, in the order the query asks for them. */
export const channelTotalsMetricNames = [
  'engagedViews',
  'views',
  'estimatedMinutesWatched',
  'subscribersGained',
  'averageViewDuration',
  'averageViewPercentage',
] as const satisfies readonly (keyof ChannelTotals)[]

/**
 * The channel's engaged views, views, watch time, subscribers gained, average view duration and
 * average view percentage over the range, or one format's, in one query. A live check on 2026-12-03
 * answered the first five with no dimension, for every format and with each lowercase
 * `creatorContentType==` filter, as this read sends them, and one on 2026-12-21 answered all six
 * the same way (stillstats#634).
 */
export const channelTotals: ReadDefinition<ChannelRangeRequest, ChannelTotals> = {
  needs: ['yt-analytics.readonly'],
  cacheKey: (request) => channelRangeKeyOf('channelTotals:v4', request),
  cacheWindowMs: 6 * hourMs,
  fetch: (google, request) => channelMetrics(google, request, channelTotalsMetricNames),
}

/**
 * `channelTotals` over the earlier range a channel summary compares with (stillstats#248), cached
 * for 23 hours rather than 6: an earlier range lies wholly before the range on view, so its numbers
 * change little once read. 23 and not 24, because the sweep that deletes an expired row runs once an
 * hour, and expiry plus one sweep stays inside ADR 0006's 24 hours (ADR 0025). Its own key, so an
 * entry of the 6-hour read is never answered for 23 hours, versioned since the value gained average
 * view percentage (stillstats#634), so a value cached without it is never read as the new shape.
 */
export const earlierChannelTotals: ReadDefinition<ChannelRangeRequest, ChannelTotals> = {
  ...channelTotals,
  cacheKey: (request) => channelRangeKeyOf('earlierChannelTotals:v2', request),
  cacheWindowMs: 23 * hourMs,
}
