import { revenueMetricNames } from './channel-revenue.ts'
import type { VideoDayRevenue } from './video-daily-revenue.ts'
import { daysByVideo, listedVideosRead } from './video-metrics.ts'
import type { VideoRevenueRequest } from './video-revenue.ts'

/**
 * Each video's revenue days over the range, by video id, in no set order. Google omits a day with
 * no revenue, and every day after the last processed day, so a video with no such day is absent.
 */
export type DailyRevenueRowsByVideo = Record<string, VideoDayRevenue[]>

// A live check through the youtube MCP on 2026-10-09 found Google answers `dimensions=video,day`
// with a two-id `video==` filter and `metrics=estimatedRevenue`, rows per video per day, leaving out
// the days with no revenue. The read asks the three revenue metrics in that shape, which no live
// check has covered.
/**
 * Each listed video's estimated revenue and its sources on each day of the range, which a window
 * after publish adds up as it adds the video's other numbers: one query, `dimensions=video,day`
 * with a `video==` filter, in the request's currency. Needs the monetary scope.
 */
export const videoDailyRevenueRows = listedVideosRead<DailyRevenueRowsByVideo, VideoRevenueRequest>(
  {
    readName: 'video daily revenue',
    cacheKeyPrefix: 'videoDailyRevenueRows:v2',
    dimensions: 'video,day',
    metrics: revenueMetricNames.join(','),
    needs: ['yt-analytics-monetary.readonly'],
    toValue: (records) => daysByVideo(records, revenueMetricNames),
  },
)
