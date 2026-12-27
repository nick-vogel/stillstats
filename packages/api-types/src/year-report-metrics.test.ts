import { describe, expect, test } from 'vitest'
import { yearReportChoiceOf } from './year-report-metrics.ts'

const everyMetricInOrder = [
  'estimatedRevenue',
  'engagedViews',
  'estimatedMinutesWatched',
  'rpm',
  'views',
  'netSubscribers',
  'averageViewDuration',
  'averageViewPercentage',
  'likes',
  'comments',
  'shares',
  'subscribersGained',
]

describe("the Year report's stored metric choice, from the PUT's body", () => {
  test('the metrics come back in the fixed order, each once', () => {
    expect(
      yearReportChoiceOf({ metrics: ['likes', 'views', 'estimatedRevenue', 'likes'] }),
    ).toEqual(['estimatedRevenue', 'views', 'likes'])
  })

  test('all twelve metrics are a choice, in the fixed order whatever order they were sent in', () => {
    expect(yearReportChoiceOf({ metrics: [...everyMetricInOrder].reverse() })).toEqual(
      everyMetricInOrder,
    )
  })

  test.each([
    ['an empty list', { metrics: [] }],
    ['an unknown name', { metrics: ['views', 'impressions'] }],
    ['a name in the wrong case', { metrics: ['Views'] }],
    ['RPM by its label', { metrics: ['RPM'] }],
    ['a metric that is not a string', { metrics: ['views', 7] }],
    ['a null metric', { metrics: ['views', null] }],
    ['metrics that are not a list', { metrics: 'views' }],
    ['null metrics', { metrics: null }],
    ['an extra key', { metrics: ['views'], channel: 'all' }],
    ['no metrics key', {}],
    ["the sponsor report's key", { figures: ['views'] }],
    ['null', null],
    ['a list', ['views']],
    ['a string', 'views'],
  ])('%s is refused', (_name, body) => {
    expect(yearReportChoiceOf(body)).toBeUndefined()
  })
})
