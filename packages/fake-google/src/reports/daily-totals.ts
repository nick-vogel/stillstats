import type { ChannelNumbers, VideoNumbers } from '../channel-data.ts'
import {
  acceptsContentTypeFilter,
  asksChannel,
  channelNumbersOf,
  contentTypeFilterOf,
  metricHeader,
  type Report,
  videoMetricNames,
} from './report.ts'
import { reportedDays, rowsOf } from './rows.ts'

type DayMetric = keyof VideoNumbers | keyof ChannelNumbers

/**
 * The metrics a channel day answers: the video numbers, which the last processed day's query asks
 * for, average view percentage among them, and the channel summary's subscribers lost and average
 * view duration.
 */
const dayMetricNames: DayMetric[] = [...videoMetricNames, 'subscribersLost', 'averageViewDuration']

/** The numbers a channel day holds; every other metric is 0. */
const heldDayMetrics: (keyof ChannelNumbers)[] = [
  'engagedViews',
  'views',
  'estimatedMinutesWatched',
  'subscribersGained',
  'subscribersLost',
  'averageViewDuration',
  'averageViewPercentage',
]

/** The query's metrics, when each is one a channel day answers. */
function dayMetricNamesOf(query: URLSearchParams): DayMetric[] | undefined {
  const metrics = (query.get('metrics') ?? '').split(',')
  return metrics.every((metric) => (dayMetricNames as string[]).includes(metric))
    ? (metrics as DayMetric[])
    : undefined
}

const dayMs = 24 * 60 * 60 * 1000

function daysBetween(startDate: string, endDate: string): string[] {
  const days: string[] = []
  for (let day = new Date(startDate); day.toISOString().slice(0, 10) <= endDate; ) {
    days.push(day.toISOString().slice(0, 10))
    day = new Date(day.getTime() + dayMs)
  }
  return days
}

/**
 * The channel's numbers for each day of a range, `dimensions=day`: the channel's own days when it
 * holds them, each metric a day leaves unset 0, and otherwise every day with zeros. With a
 * `creatorContentType==` filter, the format's own days, and none when it holds none.
 */
export const dailyTotals: Report = {
  matches: (query) =>
    asksChannel(query, 'day') && acceptsContentTypeFilter(query) && !!dayMetricNamesOf(query),
  needsMonetaryScope: () => false,
  answer(asked) {
    const { query } = asked
    const metrics = dayMetricNamesOf(query) ?? []
    const contentType = contentTypeFilterOf(query)
    const heldDays = channelNumbersOf(asked, contentType)?.days
    const zeroEveryDay = contentType === null && heldDays === undefined
    const numberOf = (day: string, metric: DayMetric) =>
      (heldDayMetrics as DayMetric[]).includes(metric)
        ? (heldDays?.[day]?.[metric as keyof ChannelNumbers] ?? 0)
        : 0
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
      ...rowsOf(days.map((day) => [day, ...metrics.map((metric) => numberOf(day, metric))])),
    }
  },
}
