import { type DateRange, hourMs, type ReadDefinition } from '../read-definition.ts'
import { channelMetrics, channelRangeKeyOf } from './channel-metrics.ts'

/** The metrics of a year's totals, in the order the query asks for them. */
const yearTotalsMetricNames = [
  'views',
  'engagedViews',
  'estimatedMinutesWatched',
  'averageViewDuration',
  'averageViewPercentage',
  'likes',
  'comments',
  'shares',
  'subscribersGained',
  'subscribersLost',
] as const

/**
 * The whole channel's ten figures over a year's days, as YouTube totals them for every format, never
 * a sum of days (ADR 0013). The average view duration is in seconds, and the average view percentage
 * a percent: 22.5 is 22.5%.
 */
export type YearFigures = Record<(typeof yearTotalsMetricNames)[number], number>

/**
 * A year report's ten figures over the days of a year still running, in one query
 * (stillstats#677). Google's channel reports page lists all ten under basic user activity, where
 * the dimension is optional (checked 2026-12-24), and a live check the same day answered them
 * together over a whole year (stillstats#675). A read of its own, not more metrics on
 * `channelTotals`, so the channel summary's query stays as it is.
 */
export const yearTotals: ReadDefinition<DateRange, YearFigures> = {
  needs: ['yt-analytics.readonly'],
  cacheKey: (request) => channelRangeKeyOf('yearTotals', request),
  cacheWindowMs: 6 * hourMs,
  fetch: (google, request) => channelMetrics(google, request, yearTotalsMetricNames),
}

/**
 * `yearTotals` over the days of a year that has ended, cached for 23 hours as
 * `earlierChannelTotals` is, for the reason given there: its numbers change little once read. Its
 * own key, so an entry of the 6-hour read is never answered for 23 hours.
 */
export const endedYearTotals: ReadDefinition<DateRange, YearFigures> = {
  ...yearTotals,
  cacheKey: (request) => channelRangeKeyOf('endedYearTotals', request),
  cacheWindowMs: 23 * hourMs,
}
