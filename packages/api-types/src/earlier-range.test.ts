import { describe, expect, test } from 'vitest'
import { matchingEarlierExamples } from '../test/earlier-dates.ts'
import {
  comparisonOf,
  earlierDayMatching,
  earlierRangeOf,
  isEqualDaysBefore,
} from './earlier-range.ts'

describe('the earlier range of a selection matches it (stillstats#533)', () => {
  test.for(matchingEarlierExamples)(
    '$name compares with $earlier.from to $earlier.to',
    ({ query, selected, earlier, match }) => {
      expect(earlierRangeOf(query.window, selected, true)).toEqual({
        ...earlier,
        ...(match ? { match } : {}),
      })
    },
  )

  test.for([
    {
      name: '2025',
      window: 'custom',
      selected: { from: '2025-01-01', to: '2025-12-31' },
      earlier: { from: '2024-01-02', to: '2024-12-31' },
    },
    {
      name: 'November 2026',
      window: 'custom',
      selected: { from: '2026-11-01', to: '2026-11-30' },
      earlier: { from: '2026-10-02', to: '2026-10-31' },
    },
    {
      name: '1 to 12 December 2026',
      window: 'custom',
      selected: { from: '2026-12-01', to: '2026-12-12' },
      earlier: { from: '2026-11-19', to: '2026-11-30' },
    },
    {
      name: 'Last 12 months through 29 February 2024',
      window: 'last12months',
      selected: { from: '2023-03-01', to: '2024-02-29' },
      earlier: { from: '2022-02-28', to: '2023-02-28' },
    },
  ] as const)(
    'with release_date_range_picker off, $name keeps the same number of days just before it',
    ({ window, selected, earlier }) => {
      expect(earlierRangeOf(window, selected, false)).toEqual(earlier)
    },
  )
})

describe('a young channel or one awaiting its first processed day (stillstats#533)', () => {
  test.for([
    {
      name: 'Last 12 months cut at creation applies the month rule at its actual start',
      window: 'last12months',
      selected: { from: '2026-05-03', to: '2026-12-12' },
      creationDay: '2026-05-03',
      earlier: { from: '2025-05-03', to: '2026-05-02', match: { by: 'months', months: 12 } },
    },
    {
      name: 'Last 7 days cut at creation counts the five days shown',
      window: 'last7',
      selected: { from: '2026-12-08', to: '2026-12-12' },
      creationDay: '2026-12-08',
      earlier: { from: '2026-12-03', to: '2026-12-07' },
    },
    {
      name: '2025 on a channel opened on 19 August 2024 still asks for all of 2024',
      window: 'custom',
      selected: { from: '2025-01-01', to: '2025-12-31' },
      creationDay: '2024-08-19',
      earlier: { from: '2024-01-01', to: '2024-12-31', match: { by: 'year' } },
    },
    {
      name: '2025 cut at a creation on 19 August 2025 is fixed dates of no shape, the days before',
      window: 'custom',
      selected: { from: '2025-08-19', to: '2025-12-31' },
      creationDay: '2025-08-19',
      earlier: { from: '2025-04-06', to: '2025-08-18' },
    },
  ] as const)('$name, and is too new', ({ window, selected, creationDay, earlier }) => {
    expect(
      comparisonOf(window, selected, { lastProcessedDay: '2026-12-12', creationDay }, true),
    ).toEqual({ earlier, tooNew: true })
  })

  test('a channel created on its earlier range’s first day is not too new', () => {
    expect(
      comparisonOf(
        'custom',
        { from: '2025-01-01', to: '2025-12-31' },
        { lastProcessedDay: '2026-12-12', creationDay: '2024-01-01' },
        true,
      ),
    ).toEqual({
      earlier: { from: '2024-01-01', to: '2024-12-31', match: { by: 'year' } },
      tooNew: false,
    })
  })

  test('a channel with no creation day has no lower bound, so is never too new', () => {
    expect(
      comparisonOf(
        'last28',
        { from: '2026-11-15', to: '2026-12-12' },
        { lastProcessedDay: '2026-12-12', creationDay: null },
        true,
      ),
    ).toEqual({ earlier: { from: '2026-10-18', to: '2026-11-14' }, tooNew: false })
  })

  test('a channel awaiting its first processed day has no comparison, with the flag on', () => {
    const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' }
    const creationDayAlone = { from: '2026-12-15', to: '2026-12-15' }
    expect(comparisonOf('last28', creationDayAlone, bounds, true)).toBeNull()
    expect(comparisonOf('last12months', creationDayAlone, bounds, true)).toBeNull()
  })

  test('with the flag off, a channel awaiting its first processed day keeps the day before, too new', () => {
    expect(
      comparisonOf(
        'last28',
        { from: '2026-12-15', to: '2026-12-15' },
        { lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' },
        false,
      ),
    ).toEqual({ earlier: { from: '2026-12-14', to: '2026-12-14' }, tooNew: true })
  })
})

describe('the earlier day that matches a selected day (stillstats#533)', () => {
  test.for([
    {
      name: 'a year matches by month and day, so 1 March 2025 matches 1 March 2024 past a leap day',
      selected: { from: '2025-01-01', to: '2025-12-31' },
      earlier: { from: '2024-01-01', to: '2024-12-31', match: { by: 'year' } },
      day: '2025-03-01',
      matching: '2024-03-01',
    },
    {
      name: 'a year to date through 29 February matches 28 February the year before',
      selected: { from: '2024-01-01', to: '2024-02-29' },
      earlier: { from: '2023-01-01', to: '2023-02-28', match: { by: 'yearToDate' } },
      day: '2024-02-29',
      matching: '2023-02-28',
    },
    {
      name: 'a month matches by day of the month',
      selected: { from: '2026-11-01', to: '2026-11-30' },
      earlier: { from: '2026-10-01', to: '2026-10-31', match: { by: 'month' } },
      day: '2026-11-28',
      matching: '2026-10-28',
    },
    {
      name: 'a part of March matches no later than the last day of a short February',
      selected: { from: '2025-03-01', to: '2025-03-30' },
      earlier: { from: '2025-02-01', to: '2025-02-28', match: { by: 'monthStart' } },
      day: '2025-03-30',
      matching: '2025-02-28',
    },
    {
      name: 'rolling months match by the months back',
      selected: { from: '2025-12-13', to: '2026-12-12' },
      earlier: { from: '2024-12-13', to: '2025-12-12', match: { by: 'months', months: 12 } },
      day: '2026-01-20',
      matching: '2025-01-20',
    },
    {
      name: 'rolling months never match a day before the earlier range',
      selected: { from: '2024-02-29', to: '2025-02-28' },
      earlier: { from: '2023-03-01', to: '2024-02-28', match: { by: 'months', months: 12 } },
      day: '2024-02-29',
      matching: '2023-03-01',
    },
    {
      name: 'the equal-days rule matches day k with day k',
      selected: { from: '2026-11-15', to: '2026-12-12' },
      earlier: { from: '2026-10-18', to: '2026-11-14' },
      day: '2026-11-17',
      matching: '2026-10-20',
    },
  ] as const)('$name', ({ selected, earlier, day, matching }) => {
    expect(earlierDayMatching(day, selected, earlier)).toBe(matching)
  })
})

describe('whether an earlier range is the same number of days just before (stillstats#533)', () => {
  test.for([
    ['Last 28 days', { from: '2026-11-15', to: '2026-12-12' }, '2026-10-18', '2026-11-14', true],
    [
      'August against July',
      { from: '2026-08-01', to: '2026-08-31' },
      '2026-07-01',
      '2026-07-31',
      true,
    ],
    [
      'November against October',
      { from: '2026-11-01', to: '2026-11-30' },
      '2026-10-01',
      '2026-10-31',
      false,
    ],
    [
      '1 to 12 December against November',
      { from: '2026-12-01', to: '2026-12-12' },
      '2026-11-01',
      '2026-11-12',
      false,
    ],
    [
      '2025 against 2024',
      { from: '2025-01-01', to: '2025-12-31' },
      '2024-01-01',
      '2024-12-31',
      false,
    ],
  ] as const)('%s: %s', ([_name, selected, from, to, equal]) => {
    expect(isEqualDaysBefore(selected, { from, to })).toBe(equal)
  })
})
