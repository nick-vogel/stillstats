import { oneVideoIdOf, oneVideoOf } from './one-video.ts'
import { asksChannel, metricHeader, type Report } from './report.ts'
import { rowsOf } from './rows.ts'

type SplitField = 'trafficSources' | 'subscriberNumbers'

/**
 * One video's engaged views and views by one dimension, with exactly those two metrics and a
 * `video==` filter of one id. The fake answers the values the video holds for any range, and omits
 * a value it holds neither for.
 */
function videoSplitReport(dimension: string, field: SplitField): Report {
  return {
    matches: (query) =>
      asksChannel(query, dimension) &&
      !!oneVideoIdOf(query) &&
      query.get('metrics') === 'engagedViews,views',
    needsMonetaryScope: () => false,
    answer(asked) {
      const held = Object.entries(oneVideoOf(asked)?.[field] ?? {})
      return {
        kind: 'youtubeAnalytics#resultTable',
        columnHeaders: [
          { name: dimension, columnType: 'DIMENSION', dataType: 'STRING' },
          metricHeader('engagedViews'),
          metricHeader('views'),
        ],
        ...rowsOf(
          held.flatMap(([value, { engagedViews, views }]) =>
            engagedViews || views ? [[value, engagedViews, views]] : [],
          ),
        ),
      }
    },
  }
}

/** By Google's `insightTrafficSourceType`. */
export const trafficSources: Report = videoSplitReport('insightTrafficSourceType', 'trafficSources')

/** By Google's `subscribedStatus`. */
export const subscriberSplit: Report = videoSplitReport('subscribedStatus', 'subscriberNumbers')
