import type { ChannelNumbers } from '../channel-data.ts'
import {
  acceptsContentTypeFilter,
  asksChannel,
  channelNumbersOf,
  contentTypeFilterOf,
  metricHeader,
  type Report,
  rangeKeyOf,
} from './report.ts'
import { rowsOf } from './rows.ts'

/**
 * The metric lists the fake answers: the channel's watch time is asked for or left out, and the
 * channel summary's totals add subscribers gained, average view duration and average view
 * percentage (stillstats#634). A year report asks for all ten of its figures (stillstats#677).
 */
const totalsMetrics: Record<string, (keyof ChannelNumbers)[]> = {
  'engagedViews,views': ['engagedViews', 'views'],
  'engagedViews,views,estimatedMinutesWatched': [
    'engagedViews',
    'views',
    'estimatedMinutesWatched',
  ],
  'engagedViews,views,estimatedMinutesWatched,subscribersGained,averageViewDuration,averageViewPercentage':
    [
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'subscribersGained',
      'averageViewDuration',
      'averageViewPercentage',
    ],
  'views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost':
    [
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
    ],
}

function totalsMetricsOf(query: URLSearchParams): (keyof ChannelNumbers)[] | undefined {
  const metrics = query.get('metrics') ?? ''
  return Object.hasOwn(totalsMetrics, metrics) ? totalsMetrics[metrics] : undefined
}

/**
 * The whole channel's engaged views and views, and its watch time, subscribers gained, average view
 * duration and average view percentage when asked, over a date range, or one format's with a `creatorContentType==`
 * filter: no dimension. The fixture's totals over that exact range when it holds them.
 */
export const channelTotals: Report = {
  matches: (query) =>
    asksChannel(query, null) && acceptsContentTypeFilter(query) && !!totalsMetricsOf(query),
  needsMonetaryScope: () => false,
  answer(asked) {
    const metrics = totalsMetricsOf(asked.query) ?? []
    const numbers = channelNumbersOf(asked, contentTypeFilterOf(asked.query))
    const totals = numbers?.totalsByRange?.[rangeKeyOf(asked.query)] ?? numbers?.totals
    return {
      kind: 'youtubeAnalytics#resultTable',
      columnHeaders: metrics.map(metricHeader),
      ...rowsOf(totals ? [metrics.map((metric) => totals[metric] ?? 0)] : []),
    }
  },
}
