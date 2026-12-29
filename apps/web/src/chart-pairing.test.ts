// The charts' pairing of a year against the year before (stillstats#534), at the seam the charts
// read: the periods, the places of the shared x axis, each side's points in the chart's mode, and
// the hover card at a place, as its slider's value text (the title) and its live region (the
// values) say it. earlier-line.test.ts reads the same pairing through the rendered App's slider for
// the shorter ranges, where a key walk to a point stays quick.

import type {
  ChannelDay,
  ChartGrouping,
  ChartMode,
  EarlierMatch,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { periodsOf } from './chart-grouping.ts'
import {
  earlierPeriodsOf,
  pairedAxisNameOf,
  pairedHoverOf,
  pairedPointsOf,
  pairedSlotsOf,
} from './chart-pairing.ts'
import { announcementAfter, silence } from './chart-slider.ts'
import { metricChartsOf } from './metric-charts.ts'
import { daysOf } from './summary-charts-fixture.ts'
import { viewsCardOf } from './views-chart.ts'

/** The engaged views chart's places for `days` against `earlier`, as the cursor names and reads them. */
function placesOf(
  days: ChannelDay[],
  earlier: ChannelDay[],
  match: EarlierMatch,
  mode: ChartMode,
  name = '2024',
) {
  const periods = periodsOf(days, 'day')
  const earlierPeriods = earlierPeriodsOf(earlier, days, 'day', match)
  const slots = pairedSlotsOf(periods, earlierPeriods, match)
  const own = metricChartsOf(
    periods.map(({ point }) => point),
    mode,
  )
  const before = metricChartsOf(
    earlierPeriods.map(({ point }) => point),
    mode,
  )
  if (!own || !before) throw new Error('No charts')
  return pairedPointsOf(slots, periods, own.points, earlierPeriods, before.points).map((point) => {
    const card = pairedHoverOf(point, viewsCardOf, name, match, false)
    return { title: card.title, reading: announcementAfter(silence, card).text }
  })
}

// 2025's day k has k + 1 engaged views; 2024's, 366 days, has 100 + k, so 29 February is 159.
const year2025 = daysOf('2025-01-01', 365, (index) => ({ engagedViews: 1 + index }))
const year2024 = daysOf('2024-01-01', 366, (index) => ({ engagedViews: 100 + index }))

describe('2025 against 2024 pairs by matching date (stillstats#534)', () => {
  test('1 March pairs with 1 March, and 29 February 2024 has a place of its own on the earlier line alone', () => {
    const places = placesOf(year2025, year2024, { by: 'year' }, 'daily')

    expect([places.length, places[58], places[59], places[60], places.at(-1)]).toEqual([
      366,
      { title: 'Feb 28, 2025', reading: 'Engaged views 59, Views 2, 2024 158' },
      { title: 'Feb 29, 2024', reading: '2024 159, No matching day in 2025' },
      { title: 'Mar 1, 2025', reading: 'Engaged views 60, Views 2, 2024 160' },
      { title: 'Dec 31, 2025', reading: 'Engaged views 365, Views 2, 2024 465' },
    ])
  })

  test("in running total mode, each side keeps its own total, the earlier one counting 29 February once, so its last point is the sum of all 366 earlier days, as the card's total counts them", () => {
    const places = placesOf(year2025, year2024, { by: 'year' }, 'aggregate')

    // 1 to 59 is 1,770; 100 to 158 is 7,611, and 159 on 29 February makes 7,770; 1 to 365 is
    // 66,795; 100 to 465 is 103,395. Views, 2 a day: 118, 120 and 730.
    expect(
      [places[58], places[59], places[60], places.at(-1)].map((place) => place?.reading),
    ).toEqual([
      'Engaged views 1,770, Views 118, 2024 7,611',
      '2024 7,770, No matching day in 2025',
      'Engaged views 1,830, Views 120, 2024 7,930',
      'Engaged views 66,795, Views 730, 2024 103,395',
    ])
  })
})

describe('the last 24 months pair by matching date (stillstats#534)', () => {
  test('the last 24 months through 29 February 2024: 29 February 2020 leads on the earlier line alone, and 29 February 2024 ends on the chosen line alone', () => {
    // 1 March 2022 to 29 February 2024 against 29 February 2020 to 28 February 2022, 731 days each.
    const places = placesOf(
      daysOf('2022-03-01', 731, (index) => ({ engagedViews: 1 + index })),
      daysOf('2020-02-29', 731, (index) => ({ engagedViews: 100 + index })),
      { by: 'months', months: 24 },
      'daily',
      'Previous 24 months',
    )

    expect([places.length, places[0], places[1], places.at(-2), places.at(-1)]).toEqual([
      732,
      { title: 'Feb 29, 2020', reading: 'Previous 24 months 100, No matching day in 2022' },
      { title: 'Mar 1, 2022', reading: 'Engaged views 1, Views 2, Previous 24 months 101' },
      { title: 'Feb 28, 2024', reading: 'Engaged views 730, Views 2, Previous 24 months 830' },
      { title: 'Feb 29, 2024', reading: 'Engaged views 731, Views 2, No matching day in 2022' },
    ])
  })
})

describe("each side's partial periods are its own (stillstats#534)", () => {
  test('March 2026 against February 2026 by week: each place says which of its two weeks the ranges hold only part of, so each line dashes into its own', () => {
    // March 2026 runs Sunday 1 to Tuesday 31, six weeks, the first 1 of 7 days and the last 2;
    // February 2026 Sunday 1 to Saturday 28, five, the first 1 of 7 days and the last 6.
    const days = daysOf('2026-03-01', 31)
    const earlier = daysOf('2026-02-01', 28)
    const match: EarlierMatch = { by: 'month' }
    const periods = periodsOf(days, 'week')
    const earlierPeriods = earlierPeriodsOf(earlier, days, 'week', match)
    const own = metricChartsOf(
      periods.map(({ point }) => point),
      'daily',
    )
    const before = metricChartsOf(
      earlierPeriods.map(({ point }) => point),
      'daily',
    )
    if (!own || !before) throw new Error('No charts')

    const points = pairedPointsOf(
      pairedSlotsOf(periods, earlierPeriods, match),
      periods,
      own.points,
      earlierPeriods,
      before.points,
    )

    expect(points.map(({ partial, earlierPartial }) => [partial, earlierPartial])).toEqual([
      [true, true],
      [false, false],
      [false, false],
      [false, false],
      [false, true],
      [true, false],
    ])
  })
})

describe("the ticks' names where the two ranges lie in different years (stillstats#605)", () => {
  /** Every place's tick, as if each one drew: its name after the tick before it. */
  function ticksOf(
    days: ChannelDay[],
    earlier: ChannelDay[],
    grouping: ChartGrouping,
    match: EarlierMatch,
  ): string[] {
    const periods = periodsOf(days, grouping)
    const earlierPeriods = earlierPeriodsOf(earlier, days, grouping, match)
    const places = pairedSlotsOf(periods, earlierPeriods, match).flatMap(
      ({ selected, earlier: before }) =>
        (selected === null ? earlierPeriods[before ?? -1] : periods[selected]) ?? [],
    )
    return places.map((place, index) => pairedAxisNameOf(place, places[index - 1], match, 'en-US'))
  }

  test("January 2025 against December 2024 by week: the week only December has, after January's last, says its year", () => {
    // January 2025 runs over five weeks from Wednesday 1, December 2024 over six from Sunday 1, the
    // last of them Monday 30 and Tuesday 31.
    expect(
      ticksOf(daysOf('2025-01-01', 31), daysOf('2024-12-01', 31), 'week', { by: 'month' }),
    ).toEqual(['Jan 1', 'Jan 6', 'Jan 13', 'Jan 20', 'Jan 27', 'Dec 30, 2024'])
  })

  test('2025 against 2024 by day: 29 February says its year, and so does the tick after it', () => {
    expect(ticksOf(year2025, year2024, 'day', { by: 'year' }).slice(58, 62)).toEqual([
      'Feb 28',
      'Feb 29, 2024',
      'Mar 1, 2025',
      'Mar 2',
    ])
  })
})
