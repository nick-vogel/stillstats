import { daysByVideo, listedVideosRead } from './video-metrics.ts'

/** One video's numbers on one day. */
export interface VideoDailyRow {
  /** YYYY-MM-DD. */
  day: string
  engagedViews: number
  views: number
  subscribersGained: number
  estimatedMinutesWatched: number
}

const dailyRowMetricNames = [
  'engagedViews',
  'views',
  'subscribersGained',
  'estimatedMinutesWatched',
] as const satisfies readonly (keyof Omit<VideoDailyRow, 'day'>)[]

/**
 * Each video's days over the range, by video id, in no set order. Google omits a day with no
 * numbers, and every day after the last processed day, so a video with no day is absent.
 */
export type DailyRowsByVideo = Record<string, VideoDailyRow[]>

// A live check through the youtube MCP on 2026-10-07 found Google answers `dimensions=video,day`
// with a `video==` filter of 50 ids over more than 1,000 days. The channel reports page
// documents a 50,000 videos-times-days limit for the traffic source report only (checked
// 2026-10-07), and this report did not refuse past it.
export const videoDailyRows = listedVideosRead<DailyRowsByVideo>({
  readName: 'video daily rows',
  cacheKeyPrefix: 'videoDailyRows:v2',
  dimensions: 'video,day',
  metrics: dailyRowMetricNames.join(','),
  toValue: (records) => daysByVideo(records, dailyRowMetricNames),
})
