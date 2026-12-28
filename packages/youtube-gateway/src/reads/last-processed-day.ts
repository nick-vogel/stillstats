import { type DateRange, hourMs, type ReadDefinition } from '../read-definition.ts'
import { channelDailyMetrics } from './channel-metrics.ts'
import { videoMetricNames } from './video-metrics.ts'

/**
 * The latest day of the range whose numbers Google has processed, or null when it has none. Google
 * says the answer "contains data up until the last day for which all metrics in the query are
 * available at the time of the query" (reports.query page, checked 2026-10-07), and it answers
 * which day that is only as a row. So this asks the video list's own metrics by day, and the
 * latest day with a row is the last day those metrics are processed.
 */
export const lastProcessedDay: ReadDefinition<DateRange, string | null> = {
  needs: ['yt-analytics.readonly'],
  cacheKey: ({ startDate, endDate }) => `lastProcessedDay:${startDate}:${endDate}`,
  cacheWindowMs: 6 * hourMs,
  async fetch(google, { startDate, endDate }) {
    const days = await channelDailyMetrics(google, { startDate, endDate }, videoMetricNames)
    return days.at(-1)?.day ?? null
  },
}
