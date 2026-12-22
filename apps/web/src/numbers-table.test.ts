// Limits: these tests cover the numbers table under the charts as pure functions: its sort and the
// text a screen reader hears for it, its rows, its total row, its column groups and the rows its
// placeholder holds. The table takes no chart mode, so these hold in both modes; components.test.ts
// and placeholder.test.ts render it under the running total toggle. No DOM is drawn and no
// stylesheet evaluated here, so the sticky heading rows and the sticky total row, the box exactly
// ten body rows high, what a screen reader reads from each heading's aria-sort, and that the
// placeholder is as tall as the table that replaces it are checked by Nick at /app in a real
// browser. The lines between the columns are app.css rules, which web.test.ts reads and
// `pnpm test:browser` checks in Chrome.

import {
  type ChannelDay,
  type ChartCard,
  chartCards,
  type VideoDay,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { revenueCardOf } from './cards.ts'
import { periodsOf } from './chart-grouping.ts'
import { layoutSavedOf, revenueOnlySaved } from './layout-seeds.ts'
import {
  type AverageColumn,
  averageColumnsOf,
  defaultViewsSort,
  numbersTableBoxRowsOf,
  numbersTableRowsOf,
  tableColumnOrderOf,
  tableExpectedIn,
  tableSortLabelOf,
  type ViewsSort,
  viewsColumns,
  viewsTableOf,
  windowDaysOf,
} from './numbers-table.ts'
import { metricSetOf } from './preferences.ts'
import { headingSortOf } from './tables.ts'
import type { ChartDay } from './views-chart.ts'

/** The table over `days`, each day its own row, as under Day. */
function dailyTableOf(
  days: ChartDay[],
  ...rest: Parameters<typeof viewsTableOf> extends [unknown, ...infer Rest] ? Rest : never
) {
  return viewsTableOf(periodsOf(days, 'day'), ...rest)
}

function day(
  date: string,
  engagedViews: number,
  views: number,
  dayAfterPublish?: number,
): VideoDay {
  return {
    day: date,
    engagedViews,
    views,
    estimatedMinutesWatched: 0,
    ...(dayAfterPublish ? { dayAfterPublish } : {}),
  }
}

function watched(day: VideoDay, estimatedMinutesWatched: number): VideoDay {
  return { ...day, estimatedMinutesWatched }
}

// Engaged views, views and watch time rank the days differently, so a column sorting by another
// one shows.
const days = [
  watched(day('2026-09-01', 10, 50), 60),
  watched(day('2026-09-02', 0, 0), 90),
  day('2026-09-03', 30, 40),
]
const total = { engagedViews: 45, views: 70, estimatedMinutesWatched: 200 }

describe('the order of the numbers table', () => {
  test('is newest day first by default', () => {
    const { rows } = dailyTableOf(days, total, defaultViewsSort, 'en-US')

    expect(rows.map(({ day }) => day)).toEqual(['Sep 3, 2026', 'Sep 2, 2026', 'Sep 1, 2026'])
  })

  test.each([
    ['engagedViews', ['30', '10', '0']],
    ['views', ['50', '40', '0']],
    ['estimatedMinutesWatched', ['1.5', '1.0', '0.0']],
  ] as const)('sorted by %s descending, runs from the highest down', (column, texts) => {
    const { rows } = dailyTableOf(days, total, { column, direction: 'descending' }, 'en-US')

    expect(rows.map((row) => row[column])).toEqual(texts)
  })

  test.each([
    ['engagedViews', ['0', '10', '30']],
    ['views', ['0', '40', '50']],
    ['estimatedMinutesWatched', ['0.0', '1.0', '1.5']],
    ['day', ['Sep 1, 2026', 'Sep 2, 2026', 'Sep 3, 2026']],
  ] as const)('sorted by %s ascending, runs from the lowest or earliest up', (column, texts) => {
    const { rows } = dailyTableOf(days, total, { column, direction: 'ascending' }, 'en-US')

    expect(rows.map((row) => row[column])).toEqual(texts)
  })

  test('in a window after publish, sorts by the day after publish both ways', () => {
    const afterPublish = [
      day('2026-09-09', 5, 5, 9),
      day('2026-09-10', 9, 9, 10),
      day('2026-09-11', 1, 1, 11),
    ]

    expect(
      dailyTableOf(afterPublish, total, defaultViewsSort, 'en-US').rows.map(({ day }) => day),
    ).toEqual(['Day 11', 'Day 10', 'Day 9'])
    expect(
      dailyTableOf(
        afterPublish,
        total,
        { column: 'day', direction: 'ascending' },
        'en-US',
      ).rows.map(({ day }) => day),
    ).toEqual(['Day 9', 'Day 10', 'Day 11'])
  })

  test('sorts the dates by their place in the window, not by their text', () => {
    const { rows } = dailyTableOf(
      [day('2026-09-09', 1, 1), day('2026-09-10', 1, 1)],
      total,
      { column: 'day', direction: 'ascending' },
      'en-US',
    )

    expect(rows.map(({ day }) => day)).toEqual(['Sep 9, 2026', 'Sep 10, 2026'])
  })

  test('sorts a number column by its value, not by its text', () => {
    const { rows } = dailyTableOf(
      [day('2026-09-01', 900, 900), day('2026-09-02', 1200, 1200)],
      total,
      { column: 'views', direction: 'descending' },
      'en-US',
    )

    expect(rows.map(({ views }) => views)).toEqual(['1,200', '900'])
  })

  test('sorts watch hours by their minutes, not by the hours they round to', () => {
    const { rows } = dailyTableOf(
      [watched(day('2026-09-01', 1, 1), 62), watched(day('2026-09-02', 1, 1), 61)],
      total,
      { column: 'estimatedMinutesWatched', direction: 'descending' },
      'en-US',
    )

    expect(rows.map(({ day, estimatedMinutesWatched }) => [day, estimatedMinutesWatched])).toEqual([
      ['Sep 1, 2026', '1.0'],
      ['Sep 2, 2026', '1.0'],
    ])
  })

  test('keeps the newest of two days with the same number first, in either direction', () => {
    const tied = [day('2026-09-01', 7, 7), day('2026-09-02', 7, 7)]

    for (const direction of ['ascending', 'descending'] as const) {
      expect(
        dailyTableOf(tied, total, { column: 'views', direction }, 'en-US').rows.map(
          ({ day }) => day,
        ),
      ).toEqual(['Sep 2, 2026', 'Sep 1, 2026'])
    }
  })
})

describe('a heading of the numbers table', () => {
  test('on the sorted column, carries its direction and moves to the other direction', () => {
    expect(headingSortOf('views', { column: 'views', direction: 'descending' })).toEqual({
      direction: 'descending',
      next: { column: 'views', direction: 'ascending' },
    })
    expect(headingSortOf('views', { column: 'views', direction: 'ascending' })).toEqual({
      direction: 'ascending',
      next: { column: 'views', direction: 'descending' },
    })
  })

  test('on any other column, carries none and moves to descending', () => {
    expect(headingSortOf('engagedViews', defaultViewsSort)).toEqual({
      direction: 'none',
      next: { column: 'engagedViews', direction: 'descending' },
    })
  })
})

describe('the total row of the numbers table', () => {
  test("is YouTube's own total, not the sum of the days", () => {
    // The days add up to 40 engaged views, 90 views and 150 minutes; YouTube's total over the
    // window differs.
    const { total: row } = dailyTableOf(
      days,
      { engagedViews: 1200, views: 3400, estimatedMinutesWatched: 74_070 },
      defaultViewsSort,
      'en-US',
    )

    expect(row).toEqual({
      engagedViews: '1,200',
      views: '3,400',
      estimatedMinutesWatched: '1,234.5',
    })
  })

  test('stays apart from the rows whatever the sort', () => {
    for (const column of viewsColumns) {
      for (const direction of ['ascending', 'descending'] as const) {
        const { rows, total: row } = dailyTableOf(days, total, { column, direction }, 'en-US')

        expect(rows.map(({ day }) => day).toSorted()).toEqual([
          'Sep 1, 2026',
          'Sep 2, 2026',
          'Sep 3, 2026',
        ])
        expect(row).toEqual({ engagedViews: '45', views: '70', estimatedMinutesWatched: '3.3' })
      }
    }
  })
})

describe('the rows of the numbers table', () => {
  test('are each day as YouTube reports it, its watch time in hours', () => {
    const { rows } = dailyTableOf(
      [watched(day('2026-09-01', 1200, 3400), 738), day('2026-09-02', 0, 0)],
      total,
      { column: 'day', direction: 'ascending' },
      'en-US',
    )

    expect(rows).toMatchObject([
      {
        day: 'Sep 1, 2026',
        engagedViews: '1,200',
        views: '3,400',
        estimatedMinutesWatched: '12.3',
      },
      { day: 'Sep 2, 2026', engagedViews: '0', views: '0', estimatedMinutesWatched: '0.0' },
    ])
  })
})

describe('the rows the numbers table holds a place for while its numbers are read', () => {
  test.each([
    ['first1', 3],
    ['first7', 9],
  ] as const)('%s holds its heading row, a row per day and the total row: %i', (window, rows) => {
    expect(numbersTableRowsOf({ window }, false, 'day', null)).toBe(rows)
  })

  // A calendar window ends at the last processed day, so it holds its full count of days.
  test('last7 holds a row for each of its 7 days: 9', () => {
    expect(numbersTableRowsOf({ window: 'last7' }, false, 'day', null)).toBe(9)
  })

  test.each(['last28', 'last365', 'first28', 'first365'] as const)(
    '%s holds ten body rows at most, as the box shows: 12',
    (window) => {
      expect(numbersTableRowsOf({ window }, false, 'day', null)).toBe(12)
    },
  )

  test('with the revenue sources shown, a window holds their heading row too', () => {
    expect(numbersTableRowsOf({ window: 'last90' }, true, 'day', null)).toBe(13)
  })

  test('a custom range of 3 days holds the rows a 3-day window would: 5', () => {
    const range = { from: '2026-09-01', to: '2026-09-03' }
    expect(numbersTableRowsOf({ window: 'custom', range }, false, 'day', null)).toBe(5)
  })

  test('a custom range longer than the box holds ten body rows: 12', () => {
    const range = { from: '2026-01-01', to: '2026-09-30' }
    expect(numbersTableRowsOf({ window: 'custom', range }, false, 'day', null)).toBe(12)
  })

  test('lifetime holds the whole box, since its days come only with the answer', () => {
    expect(numbersTableRowsOf({ window: 'lifetime' }, false, 'day', null)).toBe(12)
  })

  // stillstats#336: under a grouping the table holds a row per period, not per day. A calendar
  // window's last day comes only with the answer, so it holds the most periods its days can fall in,
  // which they do unless the window starts on a period's first day.
  test.each([
    ['last28', 'week', 7],
    ['last90', 'month', 6],
    ['last365', 'quarter', 7],
  ] as const)(
    '%s under %s holds its heading row, a row per period up to ten and the total row: %i',
    (window, grouping, rows) => {
      expect(numbersTableRowsOf({ window }, false, grouping, null)).toBe(rows)
    },
  )

  // With the channel's days from its last answer, a window starts and ends as the API's does: a
  // calendar window on the last processed day, from no earlier than the creation day, and Lifetime
  // from the creation day.
  test.each([
    [
      // Sunday 4 October 2026, so the last 28 days are four whole weeks.
      'a calendar window ending on the last processed day',
      'last28',
      'week',
      { creationDay: '2019-02-28', lastProcessedDay: '2026-10-04' },
      6,
    ],
    [
      // Created 10 May 2026: Q2, Q3 and Q4 of 2026, where the whole 365 days fall in five quarters.
      'a calendar window starting on the creation day of a channel younger than it',
      'last365',
      'quarter',
      { creationDay: '2026-05-10', lastProcessedDay: '2026-10-04' },
      5,
    ],
    [
      'Lifetime from the creation day',
      'lifetime',
      'quarter',
      { creationDay: '2026-05-10', lastProcessedDay: '2026-10-04' },
      5,
    ],
  ] as const)(
    "with the channel's days known, %s holds its heading row, a row per period it falls in and the total row",
    (_, window, grouping, bounds, rows) => {
      expect(numbersTableRowsOf({ window }, false, grouping, bounds)).toBe(rows)
    },
  )

  test('a custom range under a grouping holds a row for each period its own days fall in', () => {
    // Wednesday 2 September to Tuesday 22 September 2026: four weeks, the first and last partial.
    const range = { from: '2026-09-02', to: '2026-09-22' }
    expect(numbersTableRowsOf({ window: 'custom', range }, false, 'week', null)).toBe(6)
  })

  // An address takes any four-digit year, and the API refuses a range outside the channel's days
  // only once the placeholder has drawn. Wednesday 1 to Friday 31 December 9999 falls in five weeks,
  // and Saturday 1 to Thursday 20 January in the year 0 in four.
  test.each([
    ['9999-12-01', '9999-12-31', 'week', 7],
    ['9999-12-01', '9999-12-31', 'month', 3],
    ['9999-12-01', '9999-12-31', 'quarter', 3],
    ['0000-01-01', '0000-01-20', 'week', 6],
    ['0000-01-01', '0000-01-20', 'month', 3],
    ['0000-01-01', '0000-01-20', 'quarter', 3],
  ] as const)(
    'a custom range from %s to %s at the edge of the years an address takes holds its periods under %s: %i',
    (from, to, grouping, rows) => {
      expect(
        numbersTableRowsOf({ window: 'custom', range: { from, to } }, false, grouping, null),
      ).toBe(rows)
    },
  )

  // A channel created inside YouTube's processing delay has a creation day after its last processed
  // day, so its window holds no day and the place only its heading and total rows.
  test.each(['lifetime', 'last28'] as const)(
    '%s under Week on a channel created after its last processed day holds no period: 2',
    (window) => {
      const bounds = { creationDay: '2026-10-07', lastProcessedDay: '2026-10-06' }
      expect(numbersTableRowsOf({ window }, false, 'week', bounds)).toBe(2)
    },
  )
})

// stillstats#357: the days a window is expected to hold, which the charts placeholder works the
// groupings offered out from.
describe('the days a window is expected to hold', () => {
  test.each([
    ['last7', 7],
    ['last28', 28],
    ['last90', 90],
    ['last365', 365],
  ] as const)('%s holds %i', (window, days) => {
    expect(windowDaysOf({ window })).toBe(days)
  })

  test('a custom range holds its own count of days', () => {
    expect(
      windowDaysOf({ window: 'custom', range: { from: '2026-09-01', to: '2026-09-14' } }),
    ).toBe(14)
  })

  test('lifetime holds no count before the answer, whose days come with it', () => {
    expect(windowDaysOf({ window: 'lifetime' })).toBeNull()
  })

  test('last12months and last24months wait for bounds, then resolve from the shared rule', () => {
    expect(windowDaysOf({ window: 'last12months' })).toBeNull()
    expect(windowDaysOf({ window: 'last24months' })).toBeNull()
    const leapBounds = { creationDay: '2019-02-28', lastProcessedDay: '2024-02-29' }
    expect(windowDaysOf({ window: 'last12months' }, leapBounds)).toBe(366)
    expect(windowDaysOf({ window: 'last24months' }, leapBounds)).toBe(731)
    const normalBounds = { creationDay: '2019-02-28', lastProcessedDay: '2026-12-12' }
    expect(windowDaysOf({ window: 'last12months' }, normalBounds)).toBe(365)
    expect(windowDaysOf({ window: 'last24months' }, normalBounds)).toBe(730)
    const youngBounds = { creationDay: '2026-05-03', lastProcessedDay: '2026-12-12' }
    expect(windowDaysOf({ window: 'last12months' }, youngBounds)).toBe(224)
  })
})

describe('the box the numbers table scrolls in', () => {
  test('holds the heading row, ten body rows and the total row', () => {
    expect(numbersTableBoxRowsOf(false)).toBe(12)
  })

  test('with the revenue sources shown, holds their heading row too', () => {
    expect(numbersTableBoxRowsOf(true)).toBe(13)
  })
})

describe('the sort a screen reader hears for the numbers table', () => {
  const headings = { day: 'Date', views: 'Views', otherSources: 'Other sources' }

  test('names a number column by its heading, highest or lowest first', () => {
    expect(tableSortLabelOf({ column: 'views', direction: 'descending' }, headings)).toBe(
      'Views, highest first',
    )
    expect(tableSortLabelOf({ column: 'otherSources', direction: 'ascending' }, headings)).toBe(
      'Other sources, lowest first',
    )
  })

  test('names the day column by its heading, newest or oldest first', () => {
    expect(tableSortLabelOf(defaultViewsSort, headings)).toBe('Date, newest first')
    expect(tableSortLabelOf({ column: 'day', direction: 'ascending' }, headings)).toBe(
      'Date, oldest first',
    )
  })
})

describe('the revenue columns of the numbers table', () => {
  function earned(
    date: string,
    estimatedRevenue: number,
    estimatedAdRevenue: number,
    estimatedRedPartnerRevenue: number,
  ): ChannelDay {
    return {
      day: date,
      engagedViews: 1,
      views: 1,
      estimatedMinutesWatched: 0,
      estimatedRevenue,
      estimatedAdRevenue,
      estimatedRedPartnerRevenue,
    }
  }

  // Ads and YouTube Premium rank the days differently from the total and from other sources.
  const earning = [
    earned('2026-09-01', 10, 2, 1),
    earned('2026-09-02', 1000.5, 900, 0.5),
    earned('2026-09-03', 50, 40, 9),
  ]
  const earningTotal = {
    ...total,
    estimatedRevenue: 1234.5,
    estimatedAdRevenue: 1000,
    estimatedRedPartnerRevenue: 100,
    currency: 'USD' as const,
  }

  const sources = { sources: true }

  test('show after the number columns when the days carry revenue, RPM after the revenue, the sources hidden by default', () => {
    expect(dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US').columns).toEqual([
      'day',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'estimatedRevenue',
      'rpm',
    ])
  })

  test('with the sources shown, show ads, YouTube Premium and other sources after the revenue and RPM', () => {
    expect(dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', sources).columns).toEqual(
      [
        'day',
        'engagedViews',
        'views',
        'estimatedMinutesWatched',
        'estimatedRevenue',
        'rpm',
        'estimatedAdRevenue',
        'estimatedRedPartnerRevenue',
        'otherSources',
      ],
    )
  })

  test('sorted by a source column that is hidden, run newest day first and say so', () => {
    const { rows, sort } = dailyTableOf(
      earning,
      earningTotal,
      { column: 'estimatedAdRevenue', direction: 'descending' },
      'en-US',
    )

    expect(rows.map(({ day }) => day)).toEqual(['Sep 3, 2026', 'Sep 2, 2026', 'Sep 1, 2026'])
    expect(sort).toEqual(defaultViewsSort)
  })

  test('are absent when the total names no currency for the revenue, RPM among them', () => {
    const { currency: _, ...noCurrency } = earningTotal

    expect(dailyTableOf(earning, noCurrency, defaultViewsSort, 'en-US').columns).toEqual([
      'day',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
    ])
  })

  test("show every revenue cell and the total row in the total's currency, as the locale writes it", () => {
    const { rows, total: row } = dailyTableOf(
      earning,
      { ...earningTotal, currency: 'EUR' },
      { column: 'day', direction: 'ascending' },
      'de-DE',
      sources,
    )

    expect(rows[0]).toMatchObject({
      estimatedRevenue: '10,00\u00a0€',
      rpm: '10.000,00\u00a0€',
      estimatedAdRevenue: '2,00\u00a0€',
      estimatedRedPartnerRevenue: '1,00\u00a0€',
      otherSources: '7,00\u00a0€',
    })
    expect(row).toMatchObject({
      estimatedRevenue: '1.234,50\u00a0€',
      rpm: '27.433,33\u00a0€',
      estimatedAdRevenue: '1.000,00\u00a0€',
      estimatedRedPartnerRevenue: '100,00\u00a0€',
      otherSources: '134,50\u00a0€',
    })
  })

  test('are absent when the days carry no revenue, RPM among them', () => {
    expect(dailyTableOf(days, total, defaultViewsSort, 'en-US').columns).toEqual([
      'day',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
    ])
  })

  test("show each day's revenue, ads and YouTube Premium in USD, and other sources as the rest", () => {
    const { rows } = dailyTableOf(
      earning,
      earningTotal,
      { column: 'day', direction: 'ascending' },
      'en-US',
      sources,
    )

    expect(rows[0]).toMatchObject({
      day: 'Sep 1, 2026',
      engagedViews: '1',
      views: '1',
      estimatedMinutesWatched: '0.0',
      estimatedRevenue: '$10.00',
      rpm: '$10,000.00',
      estimatedAdRevenue: '$2.00',
      estimatedRedPartnerRevenue: '$1.00',
      otherSources: '$7.00',
    })
  })

  test("the total row is YouTube's own revenue totals, other sources the rest of them", () => {
    const { total: row } = dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', sources)

    expect(row).toMatchObject({
      estimatedRevenue: '$1,234.50',
      estimatedAdRevenue: '$1,000.00',
      estimatedRedPartnerRevenue: '$100.00',
      otherSources: '$134.50',
    })
  })

  test.each([
    ['estimatedRevenue', ['$1,000.50', '$50.00', '$10.00']],
    ['estimatedAdRevenue', ['$900.00', '$40.00', '$2.00']],
    ['estimatedRedPartnerRevenue', ['$9.00', '$1.00', '$0.50']],
    ['otherSources', ['$100.00', '$7.00', '$1.00']],
  ] as const)('sorted by %s descending, runs from the highest amount down', (column, texts) => {
    const { rows } = dailyTableOf(
      earning,
      earningTotal,
      { column, direction: 'descending' },
      'en-US',
      sources,
    )

    expect(rows.map((row) => row[column])).toEqual(texts)
  })
})

describe('the RPM column of the numbers table', () => {
  function rated(date: string, engagedViews: number, estimatedRevenue: number): ChannelDay {
    return {
      day: date,
      engagedViews,
      views: engagedViews,
      estimatedMinutesWatched: 0,
      estimatedRevenue,
      estimatedAdRevenue: 0,
      estimatedRedPartnerRevenue: 0,
    }
  }

  // The rows come from the days as given, whatever mode the charts draw in. A running total's RPM
  // on Sep 3 would be $7.83, not the day's own $8.00.
  const ratedDays = [
    rated('2026-09-01', 1000, 4.57),
    rated('2026-09-02', 0, 3),
    rated('2026-09-03', 1500, 12),
    rated('2026-09-04', 2000, 0.5),
  ]
  const revenue = {
    estimatedRevenue: 21.2,
    estimatedAdRevenue: 0,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD' as const,
  }
  const ratedTotal = { engagedViews: 4600, views: 4600, estimatedMinutesWatched: 0, ...revenue }
  const oldestFirst = { column: 'day', direction: 'ascending' } as const

  test("is each day's own revenue per 1,000 engaged views, empty on a day with no engaged views", () => {
    const { rows } = dailyTableOf(ratedDays, ratedTotal, oldestFirst, 'en-US')

    expect(rows.map(({ day, rpm }) => [day, rpm])).toEqual([
      ['Sep 1, 2026', '$4.57'],
      ['Sep 2, 2026', ''],
      ['Sep 3, 2026', '$8.00'],
      ['Sep 4, 2026', '$0.25'],
    ])
  })

  test('is in the currency of the total, as the locale writes it', () => {
    const { rows } = dailyTableOf(
      ratedDays,
      { ...ratedTotal, currency: 'EUR' },
      oldestFirst,
      'de-DE',
    )

    expect(rows[0]?.rpm).toBe('4,57\u00a0€')
  })

  test("in the total row, is the window's RPM, the revenue card's own", () => {
    const { total: row } = dailyTableOf(ratedDays, ratedTotal, oldestFirst, 'en-US')
    const card = revenueCardOf(revenue, ratedTotal.engagedViews, true, 'en-US')

    expect(row.rpm).toBe('$4.61')
    expect(card.detail).toBe(`RPM: ${row.rpm}`)
  })

  test('in the total row, is empty with no engaged views over the window', () => {
    const { total: row } = dailyTableOf(
      ratedDays,
      { ...ratedTotal, engagedViews: 0 },
      oldestFirst,
      'en-US',
    )

    expect(row.rpm).toBe('')
  })

  test.each([
    ['descending', ['$8.00', '$4.57', '$0.25', '']],
    ['ascending', ['$0.25', '$4.57', '$8.00', '']],
  ] as const)('sorted %s, runs by its number, the day with no RPM last', (direction, texts) => {
    const { rows } = dailyTableOf(ratedDays, ratedTotal, { column: 'rpm', direction }, 'en-US')

    expect(rows.map(({ rpm }) => rpm)).toEqual(texts)
  })

  test('sorted by RPM, keeps the newest of two days with no RPM first, in either direction', () => {
    const unrated = [rated('2026-09-01', 0, 1), rated('2026-09-02', 0, 2)]

    for (const direction of ['ascending', 'descending'] as const) {
      expect(
        dailyTableOf(unrated, ratedTotal, { column: 'rpm', direction }, 'en-US').rows.map(
          ({ day }) => day,
        ),
      ).toEqual(['Sep 2, 2026', 'Sep 1, 2026'])
    }
  })

  test('shows with the sources hidden or shown', () => {
    for (const sources of [false, true]) {
      expect(
        dailyTableOf(ratedDays, ratedTotal, oldestFirst, 'en-US', { sources }).columns,
      ).toContain('rpm')
    }
  })

  // creator-analytics#357: with the RPM switch on, ads plus YouTube Premium over the same engaged
  // views, from the same days and total as with it off.
  describe('with the RPM switch on', () => {
    function sourced(
      date: string,
      engagedViews: number,
      estimatedRevenue: number,
      estimatedAdRevenue: number,
      estimatedRedPartnerRevenue: number,
    ): ChannelDay {
      return {
        day: date,
        engagedViews,
        views: engagedViews,
        estimatedMinutesWatched: 0,
        estimatedRevenue,
        estimatedAdRevenue,
        estimatedRedPartnerRevenue,
      }
    }

    const sourcedDays = [
      sourced('2026-09-01', 1000, 10, 2, 1),
      sourced('2026-09-02', 0, 3, 1, 0),
      sourced('2026-09-03', 1000, 5, 4, 1),
      sourced('2026-09-04', 2000, 8, 6, 2),
    ]
    const sourcedRevenue = {
      estimatedRevenue: 26,
      estimatedAdRevenue: 13,
      estimatedRedPartnerRevenue: 4,
      currency: 'USD' as const,
    }
    const sourcedTotal = {
      engagedViews: 4000,
      views: 4000,
      estimatedMinutesWatched: 0,
      ...sourcedRevenue,
    }
    const tableOf = (adsAndPremiumOnly: boolean, sort: ViewsSort = oldestFirst) =>
      dailyTableOf(sourcedDays, sourcedTotal, sort, 'en-US', { adsAndPremiumOnly })

    test("is each day's ads and YouTube Premium per 1,000 engaged views, empty with no engaged views", () => {
      expect(tableOf(true).rows.map(({ rpm }) => rpm)).toEqual(['$3.00', '', '$5.00', '$4.00'])
      expect(tableOf(false).rows.map(({ rpm }) => rpm)).toEqual(['$10.00', '', '$5.00', '$4.00'])
    })

    test("in the total row, is the window's ads and YouTube Premium RPM, the revenue card's own", () => {
      const card = revenueCardOf(sourcedRevenue, 4000, true, 'en-US', { adsAndPremiumOnly: true })

      expect(tableOf(true).total.rpm).toBe('$4.25')
      expect(card.detail).toBe('RPM: $4.25')
      expect(tableOf(false).total.rpm).toBe('$6.50')
    })

    test('in the total row, is empty with no engaged views over the window', () => {
      const { total: row } = dailyTableOf(
        sourcedDays,
        { ...sourcedTotal, engagedViews: 0 },
        oldestFirst,
        'en-US',
        { adsAndPremiumOnly: true },
      )

      expect(row.rpm).toBe('')
    })

    test('sorted by RPM, runs by the ads and YouTube Premium RPM, the day with no RPM last', () => {
      const highest = { column: 'rpm', direction: 'descending' } as const

      expect(tableOf(true, highest).rows.map(({ rpm }) => rpm)).toEqual([
        '$5.00',
        '$4.00',
        '$3.00',
        '',
      ])
      expect(tableOf(false, highest).rows.map(({ rpm }) => rpm)).toEqual([
        '$10.00',
        '$5.00',
        '$4.00',
        '',
      ])
    })
  })
})

describe('the impressions and CTR columns of the numbers table', () => {
  const held = (date: string, impressions: number, ctr: number | null): ChannelDay => ({
    ...day(date, 1, 1),
    impressions,
    ctr,
  })
  const history = [
    day('2026-09-01', 1, 1),
    held('2026-09-02', 1200, 0.042),
    held('2026-09-03', 0, null),
  ]
  const historyTotal = { ...total, impressions: 1200, ctr: 0.042 }

  test("show after the number columns when the days carry the stored history, each day's own, empty on a day the history does not hold or with no CTR", () => {
    const table = dailyTableOf(history, historyTotal, defaultViewsSort, 'en-US')

    expect(table.columns).toEqual([
      'day',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'impressions',
      'ctr',
    ])
    expect(table.rows.map(({ impressions, ctr }) => [impressions, ctr])).toEqual([
      ['0', ''],
      ['1,200', '4.2%'],
      ['', ''],
    ])
  })

  test("the total row is the history's own over the range", () => {
    const table = dailyTableOf(history, historyTotal, defaultViewsSort, 'en-US')

    expect([table.total.impressions, table.total.ctr]).toEqual(['1,200', '4.2%'])
  })

  test('are absent when the days carry no stored history', () => {
    expect(dailyTableOf(days, total, defaultViewsSort, 'en-US').columns).not.toContain(
      'impressions',
    )
  })
})

describe('the columns of the numbers table in each view (stillstats#102)', () => {
  // A paid channel's days that carry revenue and the stored history, so every column can show.
  const earning: ChannelDay[] = [
    ['2026-09-01', 10, 2, 1, 1],
    ['2026-09-02', 1000.5, 900, 0.5, 3],
    ['2026-09-03', 50, 40, 9, 2],
  ].map(([date, estimatedRevenue, estimatedAdRevenue, estimatedRedPartnerRevenue, engaged]) => ({
    day: String(date),
    engagedViews: Number(engaged),
    views: 1,
    estimatedMinutesWatched: 0,
    estimatedRevenue: Number(estimatedRevenue),
    estimatedAdRevenue: Number(estimatedAdRevenue),
    estimatedRedPartnerRevenue: Number(estimatedRedPartnerRevenue),
    impressions: 100,
    ctr: 0.05,
  }))
  const earningTotal = {
    engagedViews: 6,
    views: 3,
    estimatedMinutesWatched: 0,
    estimatedRevenue: 1060.5,
    estimatedAdRevenue: 942,
    estimatedRedPartnerRevenue: 10.5,
    impressions: 300,
    ctr: 0.05,
    currency: 'USD' as const,
  }

  test('a metric set of engaged views and revenue shows the date, engaged views, the revenue and RPM, each column under its metric (stillstats#124)', () => {
    const metrics = new Set(['engagedViews', 'revenue'] as const)

    expect(
      dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', { metrics }).columns,
    ).toEqual(['day', 'engagedViews', 'estimatedRevenue', 'rpm'])
  })

  test('in Revenue only, show the date and the revenue, where Everything shows every column the days carry', () => {
    const columnsIn = (view: 'everything' | 'revenue') =>
      dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', {
        metrics: metricSetOf(layoutSavedOf(view)),
      }).columns

    expect(columnsIn('revenue')).toEqual(['day', 'estimatedRevenue'])
    expect(columnsIn('everything')).toEqual([
      'day',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'impressions',
      'ctr',
      'estimatedRevenue',
      'rpm',
    ])
  })

  test('in Revenue only with the sources shown, show ads, YouTube Premium and other sources after the revenue', () => {
    expect(
      dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', {
        metrics: metricSetOf(revenueOnlySaved),
        sources: true,
      }).columns,
    ).toEqual([
      'day',
      'estimatedRevenue',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
    ])
  })

  test("in Revenue only, the total row holds the revenue columns' totals and no other", () => {
    const { total } = dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', {
      metrics: metricSetOf(revenueOnlySaved),
      sources: true,
    })

    expect(total).toEqual({
      estimatedRevenue: '$1,060.50',
      estimatedAdRevenue: '$942.00',
      estimatedRedPartnerRevenue: '$10.50',
      otherSources: '$108.00',
    })
  })

  test.each(['rpm', 'engagedViews', 'impressions'] as const)(
    'in Revenue only, a sort by the hidden %s column runs newest day first',
    (column) => {
      const { rows, sort } = dailyTableOf(
        earning,
        earningTotal,
        { column, direction: 'descending' },
        'en-US',
        { metrics: metricSetOf(revenueOnlySaved) },
      )

      expect(sort).toEqual(defaultViewsSort)
      expect(rows.map(({ day }) => day)).toEqual(['Sep 3, 2026', 'Sep 2, 2026', 'Sep 1, 2026'])
    },
  )
})

describe('the columns of the numbers table in the order of the cards (stillstats#397)', () => {
  // Days that carry revenue, each column's text distinct from the others'.
  const earning: ChannelDay[] = [
    ['2026-09-01', 10, 2, 1, 1],
    ['2026-09-02', 1000.5, 900, 0.5, 3],
    ['2026-09-03', 50, 40, 9, 2],
  ].map(([date, estimatedRevenue, estimatedAdRevenue, estimatedRedPartnerRevenue, engaged]) => ({
    day: String(date),
    engagedViews: Number(engaged) * 1000,
    views: 1,
    estimatedMinutesWatched: Number(engaged) * 600,
    estimatedRevenue: Number(estimatedRevenue),
    estimatedAdRevenue: Number(estimatedAdRevenue),
    estimatedRedPartnerRevenue: Number(estimatedRedPartnerRevenue),
  }))
  const earningTotal = {
    engagedViews: 6000,
    views: 3,
    estimatedMinutesWatched: 3600,
    estimatedRevenue: 1060.5,
    estimatedAdRevenue: 942,
    estimatedRedPartnerRevenue: 10.5,
    currency: 'USD' as const,
  }
  const metrics = new Set(['revenue', 'engagedViews', 'watchTime'] as const)
  // The charts of a layout whose cards run revenue, engaged views, Subscribers, watch time.
  const order: ChartCard[] = [
    'revenue',
    'rpm',
    'engagedViews',
    'subscribers',
    'watchTime',
    'views',
    'subscribersGained',
    'averageViewDuration',
    'impressions',
    'ctr',
  ]

  test("run the date, then each card's columns at its place: revenue, RPM, engaged views, watch hours", () => {
    expect(
      dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', { metrics, order }).columns,
    ).toEqual(['day', 'estimatedRevenue', 'rpm', 'engagedViews', 'estimatedMinutesWatched'])
  })

  test('with the sources shown, put them right after RPM, and move the texts of the rows and the total row without changing them', () => {
    const options = { metrics, sources: true }
    const fixed = dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', options)
    const ordered = dailyTableOf(earning, earningTotal, defaultViewsSort, 'en-US', {
      ...options,
      order,
    })

    expect(ordered.columns).toEqual([
      'day',
      'estimatedRevenue',
      'rpm',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
      'engagedViews',
      'estimatedMinutesWatched',
    ])
    expect(ordered.rows).toEqual(fixed.rows)
    expect(ordered.total).toEqual(fixed.total)
    expect(ordered.rows[0]).toEqual({
      key: '2026-09-03',
      day: 'Sep 3, 2026',
      engagedViews: '2,000',
      estimatedMinutesWatched: '20.0',
      estimatedRevenue: '$50.00',
      rpm: '$25.00',
      estimatedAdRevenue: '$40.00',
      estimatedRedPartnerRevenue: '$9.00',
      otherSources: '$1.00',
    })
  })
})

describe("the numbers table's row names", () => {
  // Monday 30 November and Tuesday 1 December 2026.
  const days = [day('2026-11-30', 1, 1), day('2026-12-01', 1, 1)]

  test.each([
    ['day', ['1 Dec 2026', '30 Nov 2026']],
    ['week', ['Week of 30 Nov']],
    ['month', ['Dec 2026', 'Nov 2026']],
    ['quarter', ['Q4 2026']],
  ] as const)('under %s, name each row in the table’s locale, newest first', (grouping, names) => {
    const { rows } = viewsTableOf(periodsOf(days, grouping), total, defaultViewsSort, 'en-GB')

    expect(rows.map(({ day }) => day)).toEqual(names)
  })

  // stillstats#336: a week's name carries its year only where the range spans more than one
  // calendar year, so no two weeks of the range share a name.
  test('under week, a range across two calendar years names each row with its year', () => {
    // Monday 29 December 2025 to Monday 5 January 2026.
    const acrossYears = [day('2025-12-29', 1, 1), day('2026-01-05', 1, 1)]
    const { rows } = viewsTableOf(periodsOf(acrossYears, 'week'), total, defaultViewsSort, 'en-GB')

    expect(rows.map(({ day }) => day)).toEqual(['Week of 5 Jan 2026', 'Week of 29 Dec 2025'])
  })
})

// stillstats#333: whether the table is expected to show a column beside the day, before the answer
// lands, as the charts placeholder holds the table's place only then.
describe('the numbers table expected before the answer (stillstats#333)', () => {
  test('in Everything, a column beside the day is expected with revenue consent and without it', () => {
    expect(tableExpectedIn(metricSetOf(layoutSavedOf('everything')), true)).toBe(true)
    expect(tableExpectedIn(metricSetOf(layoutSavedOf('everything')), false)).toBe(true)
  })

  test('in Revenue only, the revenue columns are expected with revenue consent, and no column without it', () => {
    expect(tableExpectedIn(metricSetOf(revenueOnlySaved), true)).toBe(true)
    expect(tableExpectedIn(metricSetOf(revenueOnlySaved), false)).toBe(false)
  })
})

describe("the numbers table's column order under the cards (stillstats#397)", () => {
  test('in a layout whose cards run revenue, engaged views, Subscribers, watch time, runs revenue, RPM, the sources, engaged views, watch time, then the columns of the charts after them', () => {
    // `chartOrderOf` of that layout: its cards' charts, then every other chart in the fixed order.
    const charts: ChartCard[] = [
      'revenue',
      'rpm',
      'engagedViews',
      'subscribers',
      'watchTime',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'impressions',
      'ctr',
    ]

    expect(tableColumnOrderOf(charts)).toEqual([
      'estimatedRevenue',
      'rpm',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
      'engagedViews',
      'estimatedMinutesWatched',
      'views',
      'averageViewDuration',
      'impressions',
      'ctr',
      'averageViewPercentage',
    ])
  })

  test("in Everything's order, runs engaged views, watch time, revenue, RPM, the sources, then views, the averages, impressions and CTR", () => {
    expect(tableColumnOrderOf(chartCards)).toEqual([
      'engagedViews',
      'estimatedMinutesWatched',
      'estimatedRevenue',
      'rpm',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
      'views',
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
      'ctr',
    ])
  })

  test("on a video's detail screen, with no views chart, puts views right after engaged views, whose card carries it", () => {
    expect(tableColumnOrderOf(['engagedViews', 'watchTime', 'revenue', 'rpm'])).toEqual([
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'estimatedRevenue',
      'rpm',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
      'impressions',
      'ctr',
      'averageViewDuration',
      'averageViewPercentage',
    ])
  })
})

// stillstats#636 and stillstats#591: the Average viewed and average view duration columns, each shown
// only while its chart is, behind `release_average_viewed`. Each row reads its point as the chart
// draws it, and the total row is YouTube's own figure for the range, as the cards show it.
describe('the average columns of the numbers table (stillstats#636, stillstats#591)', () => {
  const both: AverageColumn[] = ['averageViewDuration', 'averageViewPercentage']
  /**
   * A day with YouTube's own figures for it: `seconds` its average view duration and `percent` its
   * average view percentage, which neither the watch time nor the views give.
   */
  function figured(
    date: string,
    engagedViews: number,
    views: number,
    estimatedMinutesWatched: number,
    seconds: number,
    percent: number,
  ): ChannelDay {
    return {
      day: date,
      engagedViews,
      views,
      estimatedMinutesWatched,
      averageViewDuration: seconds,
      averageViewPercentage: percent,
    }
  }
  // Monday 7 and Tuesday 8 September 2026, one week. Their engaged views and views weigh the days
  // the other way round, so the week's figure tells each weighting apart: Average viewed is 110%
  // weighted by engaged views, 80% as a plain average and 32% weighted by views; average view
  // duration is 2:30 as watch time over engaged views and 2:10 as a plain average of the days'.
  const uneven = [
    figured('2026-09-07', 1, 900, 1, 70, 20),
    figured('2026-09-08', 3, 100, 9, 190, 140),
  ]
  // YouTube's own figures for the range, which neither the rows nor their weighting give.
  const ranged = {
    engagedViews: 4,
    views: 1000,
    estimatedMinutesWatched: 10,
    averageViewDuration: 200,
    averageViewPercentage: 97.3,
  }

  test("under Day, each row is YouTube's own figure for the day, and the total row YouTube's own for the range", () => {
    const table = dailyTableOf(uneven, ranged, { column: 'day', direction: 'ascending' }, 'en-US', {
      averages: both,
    })

    expect(
      table.rows.map(({ averageViewDuration, averageViewPercentage }) => [
        averageViewDuration,
        averageViewPercentage,
      ]),
    ).toEqual([
      ['1:10', '20%'],
      ['3:10', '140%'],
    ])
    expect([table.total.averageViewDuration, table.total.averageViewPercentage]).toEqual([
      '3:20',
      '97.3%',
    ])
  })

  test.each(['week', 'month', 'quarter'] as const)(
    "under %s, the row is the chart's point, watch time over engaged views and the days' percentages weighted by engaged views, and the total row stays YouTube's own",
    (grouping) => {
      const table = viewsTableOf(periodsOf(uneven, grouping), ranged, defaultViewsSort, 'en-US', {
        averages: both,
      })

      expect(
        table.rows.map(({ averageViewDuration, averageViewPercentage }) => [
          averageViewDuration,
          averageViewPercentage,
        ]),
      ).toEqual([['2:30', '110%']])
      expect([table.total.averageViewDuration, table.total.averageViewPercentage]).toEqual([
        '3:20',
        '97.3%',
      ])
    },
  )

  test('a day YouTube reports no numbers for, and a period with no engaged views, show 0:00 and 0%, as the charts draw them', () => {
    // The API lays zeros on a day YouTube has no row for (`noChannelDay`).
    const empty = (date: string) => figured(date, 0, 0, 0, 0, 0)
    const daily = dailyTableOf([empty('2026-09-07')], ranged, defaultViewsSort, 'en-US', {
      averages: both,
    })
    const weekly = viewsTableOf(
      periodsOf([empty('2026-09-07'), empty('2026-09-08')], 'week'),
      ranged,
      defaultViewsSort,
      'en-US',
      { averages: both },
    )

    for (const { rows } of [daily, weekly]) {
      expect(rows[0]).toMatchObject({ averageViewDuration: '0:00', averageViewPercentage: '0%' })
    }
  })

  test('a figure past 100% reads in full, and the column sorts by its number both ways: 100.4 above 99.8 above 9.5', () => {
    const looping = [
      figured('2026-09-07', 1, 1, 1, 0, 9.5),
      figured('2026-09-08', 1, 1, 1, 0, 100.4),
      figured('2026-09-09', 1, 1, 1, 0, 99.8),
    ]
    const sortedBy = (direction: ViewsSort['direction']) =>
      dailyTableOf(looping, ranged, { column: 'averageViewPercentage', direction }, 'en-US', {
        averages: both,
      }).rows.map(({ averageViewPercentage }) => averageViewPercentage)

    expect(sortedBy('descending')).toEqual(['100.4%', '99.8%', '9.5%'])
    expect(sortedBy('ascending')).toEqual(['9.5%', '99.8%', '100.4%'])
  })

  test('average view duration sorts by its seconds both ways, not by its text', () => {
    // As text, "10:00" sorts above "1:35" above "1:02:05".
    const timed = [
      figured('2026-09-07', 1, 1, 1, 95, 0),
      figured('2026-09-08', 1, 1, 1, 3725, 0),
      figured('2026-09-09', 1, 1, 1, 600, 0),
    ]
    const sortedBy = (direction: ViewsSort['direction']) =>
      dailyTableOf(timed, ranged, { column: 'averageViewDuration', direction }, 'en-US', {
        averages: both,
      }).rows.map(({ averageViewDuration }) => averageViewDuration)

    expect(sortedBy('descending')).toEqual(['1:02:05', '10:00', '1:35'])
    expect(sortedBy('ascending')).toEqual(['1:35', '10:00', '1:02:05'])
  })

  test("each shows only when asked, and both follow their charts' order among the other columns", () => {
    const metrics = new Set([
      'engagedViews',
      'averageViewDuration',
      'averageViewPercentage',
    ] as const)
    const columnsOf = (averages: AverageColumn[], order: readonly ChartCard[]) =>
      dailyTableOf(uneven, ranged, defaultViewsSort, 'en-US', { metrics, averages, order }).columns

    expect([
      columnsOf([], chartCards),
      columnsOf(['averageViewPercentage'], chartCards),
      columnsOf(['averageViewDuration'], chartCards),
      columnsOf(both, chartCards),
      columnsOf(both, ['averageViewPercentage', 'engagedViews', 'averageViewDuration']),
    ]).toEqual([
      ['day', 'engagedViews'],
      ['day', 'engagedViews', 'averageViewPercentage'],
      ['day', 'engagedViews', 'averageViewDuration'],
      ['day', 'engagedViews', 'averageViewDuration', 'averageViewPercentage'],
      ['day', 'averageViewPercentage', 'engagedViews', 'averageViewDuration'],
    ])
  })

  test('a column whose figure the days do not all carry, as from an answer before the field, does not show, and the rest of the table stands', () => {
    const [first, second] = uneven as [ChannelDay, ChannelDay]
    const { averageViewPercentage: _percent, ...older } = second
    const table = dailyTableOf([first, older], ranged, defaultViewsSort, 'en-US', {
      averages: both,
    })

    expect(table.columns).toEqual([
      'day',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'averageViewDuration',
    ])
  })
})

describe('the average columns a screen shows (stillstats#636, stillstats#591)', () => {
  const shown: ChartCard[] = ['averageViewPercentage', 'engagedViews', 'averageViewDuration']

  test("with release_average_viewed on, are the shown charts' own, in their order, and with it off, which hides the Average viewed card, or with no flags read, none", () => {
    expect([
      averageColumnsOf(shown, new Set()),
      averageColumnsOf(['engagedViews', 'averageViewDuration'], new Set()),
      averageColumnsOf(['engagedViews'], new Set()),
      averageColumnsOf(shown, new Set(['averageViewPercentage'])),
      averageColumnsOf(shown, undefined),
    ]).toEqual([
      ['averageViewPercentage', 'averageViewDuration'],
      ['averageViewDuration'],
      [],
      [],
      [],
    ])
  })
})
