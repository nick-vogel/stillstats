import { describe, expect, test } from 'vitest'
import { pacificDayOf } from './days.ts'
import type { RangeBounds } from './videos.ts'
import { openingYearOf, yearBeforeOf, yearDaysOf, yearsOf, yearsOnViewOf } from './year-report.ts'

/** A channel's bounds: its last processed day, and its creation day, by default in 2019. */
function bounds(lastProcessedDay: string, creationDay: string | null = '2019-03-01'): RangeBounds {
  return { lastProcessedDay, creationDay }
}

describe('the days of a year report (stillstats#677)', () => {
  test.for([
    {
      name: 'a running year and every year beside it stop on the last processed day',
      lastProcessedDay: '2026-12-28',
      selected: 2026,
      days: {
        2026: ['2026-01-01', '2026-12-28', 362],
        2025: ['2025-01-01', '2025-12-28', 362],
        2024: ['2024-01-01', '2024-12-28', 363],
      },
    },
    {
      name: 'a past year is whole, beside whole years, while another runs',
      lastProcessedDay: '2026-12-28',
      selected: 2025,
      days: {
        2025: ['2025-01-01', '2025-12-31', 365],
        2024: ['2024-01-01', '2024-12-31', 366],
      },
    },
    {
      name: 'from 29 February, a year with no such day stops on the 28th and a leap year on the 29th',
      lastProcessedDay: '2028-02-29',
      selected: 2028,
      days: {
        2028: ['2028-01-01', '2028-02-29', 60],
        2027: ['2027-01-01', '2027-02-28', 59],
        2024: ['2024-01-01', '2024-02-29', 60],
      },
    },
    {
      name: 'from 28 February, a leap year stops on the 28th too',
      lastProcessedDay: '2027-02-28',
      selected: 2027,
      days: {
        2027: ['2027-01-01', '2027-02-28', 59],
        2024: ['2024-01-01', '2024-02-28', 59],
      },
    },
    {
      name: 'on a last processed day of 31 December the running year is whole',
      lastProcessedDay: '2026-12-31',
      selected: 2026,
      days: {
        2026: ['2026-01-01', '2026-12-31', 365],
        2024: ['2024-01-01', '2024-12-31', 366],
      },
    },
    {
      name: 'on a last processed day in January the new year stops there',
      lastProcessedDay: '2027-01-05',
      selected: 2027,
      days: {
        2027: ['2027-01-01', '2027-01-05', 5],
        2026: ['2026-01-01', '2026-01-05', 5],
      },
    },
    {
      name: 'on a last processed day in January the ended year is whole',
      lastProcessedDay: '2027-01-05',
      selected: 2026,
      days: {
        2026: ['2026-01-01', '2026-12-31', 365],
        2025: ['2025-01-01', '2025-12-31', 365],
      },
    },
  ])('$name', ({ lastProcessedDay, selected, days }) => {
    const read = Object.fromEntries(
      Object.keys(days).map((year) => {
        const { from, to, span } = yearDaysOf(Number(year), selected, bounds(lastProcessedDay))
        return [year, [from, to, span]]
      }),
    )
    expect(read).toEqual(days)
  })

  test('a year ends by the Pacific day, not the UTC one', () => {
    // 07:30 on 1 January 2027 in UTC is 23:30 on 31 December 2026 in Pacific Time.
    const lastProcessedDay = pacificDayOf('2027-01-01T07:30:00Z')

    expect(yearsOf(bounds(lastProcessedDay))[0]).toBe(2026)
    expect(yearDaysOf(2026, 2026, bounds(lastProcessedDay))).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-31',
    })
  })

  test('a year the channel started in counts the days since', () => {
    const young = bounds('2026-12-28', '2025-05-12')

    expect(yearDaysOf(2025, 2026, young)).toMatchObject({ span: 362, held: 231 })
    expect(yearDaysOf(2025, 2025, young)).toMatchObject({ span: 365, held: 234 })
    expect(yearDaysOf(2026, 2026, young)).toMatchObject({ span: 362, held: 362 })
  })

  test('a year cut before the channel started holds none of its days', () => {
    expect(yearDaysOf(2025, 2026, bounds('2026-03-10', '2025-05-12'))).toMatchObject({
      to: '2025-03-10',
      span: 69,
      held: 0,
    })
  })
})

describe('the years a report offers and the one it opens on (stillstats#677)', () => {
  test.for([
    ['2026-12-28', '2023-06-01', [2026, 2025, 2024, 2023]],
    ['2027-01-05', '2025-06-01', [2027, 2026, 2025]],
    ['2026-12-28', '2026-06-01', [2026]],
    // With no creation day there is no first year, so the five years a report shows.
    ['2026-12-28', null, [2026, 2025, 2024, 2023, 2022]],
    // Started after the last day Google has processed: its own first year, and no earlier one.
    ['2026-12-30', '2027-01-02', [2027]],
  ] as const)('processed through %s and started on %s it offers %j', ([last, created, years]) => {
    expect(yearsOf(bounds(last, created))).toEqual(years)
  })

  test.for([
    ['2026-12-28', '2019-03-01', 2026],
    ['2026-12-31', '2019-03-01', 2026],
    ['2027-01-01', '2019-03-01', 2026],
    ['2027-01-31', '2019-03-01', 2026],
    ['2027-02-01', '2019-03-01', 2027],
    // A channel with only the new year opens on it, in January too.
    ['2027-01-20', '2027-01-03', 2027],
    ['2027-01-20', '2026-12-31', 2026],
  ] as const)('processed through %s and started on %s it opens on %i', ([last, created, year]) => {
    expect(openingYearOf(bounds(last, created))).toBe(year)
  })

  test('it shows the selected year and up to four before it, none from before the channel', () => {
    expect(yearsOnViewOf(2026, bounds('2026-12-28'))).toEqual([2026, 2025, 2024, 2023, 2022])
    expect(yearsOnViewOf(2020, bounds('2026-12-28'))).toEqual([2020, 2019])
    expect(yearsOnViewOf(2019, bounds('2026-12-28'))).toEqual([2019])
  })
})

describe('the year before the selected one (stillstats#677)', () => {
  test.for([
    {
      name: 'stops with a running year, by the year to date',
      channel: bounds('2026-12-28'),
      selected: 2026,
      before: { from: '2025-01-01', to: '2025-12-28', match: { by: 'yearToDate' } },
      tooNew: false,
    },
    {
      name: 'is whole beside a whole year',
      channel: bounds('2026-12-28'),
      selected: 2025,
      before: { from: '2024-01-01', to: '2024-12-31', match: { by: 'year' } },
      tooNew: false,
    },
    {
      name: 'is whole beside a running year that has reached 31 December',
      channel: bounds('2026-12-31'),
      selected: 2026,
      before: { from: '2025-01-01', to: '2025-12-31', match: { by: 'year' } },
      tooNew: false,
    },
    {
      name: 'has every day of a channel that started on its 1 January',
      channel: bounds('2026-12-28', '2025-01-01'),
      selected: 2026,
      before: { from: '2025-01-01', to: '2025-12-28', match: { by: 'yearToDate' } },
      tooNew: false,
    },
    {
      name: 'is too new when the channel started on its 2 January',
      channel: bounds('2026-12-28', '2025-01-02'),
      selected: 2026,
      before: { from: '2025-01-01', to: '2025-12-28', match: { by: 'yearToDate' } },
      tooNew: true,
    },
    {
      name: 'is too new when the channel started in the selected year',
      channel: bounds('2026-12-28', '2025-05-12'),
      selected: 2025,
      before: { from: '2024-01-01', to: '2024-12-31', match: { by: 'year' } },
      tooNew: true,
    },
    {
      name: 'counts as held on a channel with no creation day',
      channel: bounds('2026-12-28', null),
      selected: 2026,
      before: { from: '2025-01-01', to: '2025-12-28', match: { by: 'yearToDate' } },
      tooNew: false,
    },
  ])('it $name', ({ channel, selected, before, tooNew }) => {
    expect(yearBeforeOf(selected, channel)).toEqual({ earlier: before, tooNew })
  })
})
