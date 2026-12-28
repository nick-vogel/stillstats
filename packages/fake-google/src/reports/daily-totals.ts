import { addDays } from '@creator-analytics/api-types'
import type { ChannelNumbers } from '../channel-data.ts'
import {
  acceptsContentTypeFilter,
  asksChannel,
  channelNumbersOf,
  contentTypeFilterOf,
  metricHeader,
  metricsAmong,
  type Report,
} from './report.ts'
import { reportedDays, rowsOf } from './rows.ts'

/**
 * The metrics a channel day answers: the numbers the last processed day's query asks for, and the
 * channel summary's subscribers lost and average view duration.
 */
const dayMetricNames = [
  'engagedViews',
  'views',
  'estimatedMinutesWatched',
  'subscribersGained',
  'subscribersLost',
  'averageViewDuration',
  'averageViewPercentage',
] as const satisfies readonly (keyof ChannelNumbers)[]

function daysBetween(startDate: string, endDate: string): string[] {
  const days: string[] = []
  for (let day = startDate; day <= endDate; day = addDays(day, 1)) days.push(day)
  return days
}

/**
 * The channel's numbers for each day of a range, `dimensions=day`: the channel's own days when it
 * holds them, each metric a day leaves unset 0, and otherwise every day with zeros. With a
 * `creatorContentType==` filter, the format's own days, and none when it holds none.
 */
export const dailyTotals: Report = {
  matches: (query) =>
    asksChannel(query, 'day') &&
    acceptsContentTypeFilter(query) &&
    !!metricsAmong(query, dayMetricNames),
  needsMonetaryScope: () => false,
  answer(asked) {
    const { query } = asked
    const metrics = metricsAmong(query, dayMetricNames) ?? []
    const contentType = contentTypeFilterOf(query)
    const heldDays = channelNumbersOf(asked, contentType)?.days
    const zeroEveryDay = contentType === null && heldDays === undefined
    const range = daysBetween(query.get('startDate') ?? '', query.get('endDate') ?? '')
    const days = reportedDays(
      asked,
      range.filter((day) => zeroEveryDay || (heldDays !== undefined && day in heldDays)),
      (day) => day,
    )
    return {
      kind: 'youtubeAnalytics#resultTable',
      columnHeaders: [
        { name: 'day', columnType: 'DIMENSION', dataType: 'STRING' },
        ...metrics.map(metricHeader),
      ],
      ...rowsOf(
        days.map((day) => [day, ...metrics.map((metric) => heldDays?.[day]?.[metric] ?? 0)]),
      ),
    }
  },
}
