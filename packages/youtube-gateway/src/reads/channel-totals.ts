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
}

/** The metrics of `ChannelTotals`, in the order the query asks for them. */
export const channelTotalsMetricNames = [
  'engagedViews',
  'views',
  'estimatedMinutesWatched',
  'subscribersGained',
  'averageViewDuration',
] as const satisfies readonly (keyof ChannelTotals)[]

/**
 * The channel's engaged views, views, watch time, subscribers gained and average view duration over
 * the range, or one format's, in one query. A live check on 2026-12-03 answered all five with no
 * dimension, for every format and with each lowercase `creatorContentType==` filter, as this read
 * sends them.
 */
export const channelTotals: ReadDefinition<ChannelRangeRequest, ChannelTotals> = {
  needs: ['yt-analytics.readonly'],
  // Versioned since the value gained subscribers gained and average view duration: a value cached
  // in an old shape is never read as the new one.
  cacheKey: (request) => channelRangeKeyOf('channelTotals:v3', request),
  cacheWindowMs: 6 * hourMs,
  fetch: (google, request) => channelMetrics(google, request, channelTotalsMetricNames),
}
