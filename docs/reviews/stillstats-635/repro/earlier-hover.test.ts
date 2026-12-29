import { describe, expect, test } from 'vitest'
import { earlierLaidPeriodsOf, periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import {
  pairedHoverOf,
  pairedPointsOf,
  pairedSlotsOf,
} from '../../../../apps/web/src/chart-pairing.ts'
import {
  averageViewDurationHoverOf,
  averageViewedHoverOf,
  metricChartsOf,
} from '../../../../apps/web/src/metric-charts.ts'
import { addDays, type ChannelDay } from '../../../../packages/api-types/src/index.ts'

function daysOf(from: string, count: number): ChannelDay[] {
  return Array.from({ length: count }, (_, i) => ({
    day: addDays(from, i),
    engagedViews: 1,
    views: 2,
    estimatedMinutesWatched: 60,
    averageViewDuration: 30,
    averageViewPercentage: 40,
  }))
}

describe('the hover card names no earlier figure the earlier day does not carry', () => {
  test('Average viewed leaves it blank, as average view duration does', () => {
    const days = daysOf('2026-09-07', 7)
    const earlier = daysOf('2026-08-31', 7).map(
      ({ averageViewPercentage: _a, averageViewDuration: _b, ...rest }) => rest,
    )
    const periods = periodsOf(days, 'day')
    const earlierPeriods = earlierLaidPeriodsOf(earlier, days, 'day')
    const own = metricChartsOf(
      periods.map((p) => p.point),
      'daily',
    )
    const before = metricChartsOf(
      earlierPeriods.map((p) => p.point),
      'daily',
    )
    if (!own || !before) throw new Error('no charts')
    const slots = pairedSlotsOf(periods, earlierPeriods, undefined)
    const [point] = pairedPointsOf(slots, periods, own.points, earlierPeriods, before.points)
    if (!point) throw new Error('no point')
    const earlierValue = (cardOf: typeof averageViewedHoverOf) =>
      pairedHoverOf(point, cardOf, 'Previous 7 days', undefined, false, 'en-US').values.find(
        (v) => v.label === 'Previous 7 days',
      )?.value
    expect(earlierValue(averageViewDurationHoverOf)).toBe('')
    expect(earlierValue(averageViewedHoverOf)).toBe('')
  })
})
