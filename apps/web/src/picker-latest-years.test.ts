import { describe, expect, test } from 'vitest'
import {
  isPeriodSelected,
  type PickerPeriod,
  pickerYearOf,
  type YearOfMonths,
  yearOfMonthsOf,
} from './date-range-picker.ts'
import { routeOf } from './route.ts'

// The year buttons of the year of months (stillstats#529, after stillstats#493's Decisions,
// 2026-12-16): the channel's latest year as the full-width row, the two years before it as the
// pair, and, only when the year on screen is older than those three, a full-width button for it
// above them. These read the model the picker draws; the App tests in
// `picker-year-of-months.test.ts` press the real arrows, and `pnpm test:browser` lays the extra
// row out in Chrome.

interface Seen {
  label: string
  dates: string | null
  name: string
}

const seen = (period: PickerPeriod | null): Seen | null =>
  period && { label: period.label, dates: period.dates, name: period.name }

/** The year buttons as the picker stacks them: the year on screen, the latest year, the pair. */
function buttonsOf(shown: YearOfMonths | null) {
  if (!shown) throw new Error('No year of months')
  return {
    year: shown.year,
    shownYear: seen(shown.shownYear),
    latestYear: seen(shown.latestYear),
    earlierYears: shown.earlierYears.map(seen),
  }
}

const at = (year: number, bounds: { creationDay: string | null; lastProcessedDay: string }) =>
  buttonsOf(yearOfMonthsOf(year, bounds, 'en-GB'))

const through12December = (creationDay: string | null) => ({
  creationDay,
  lastProcessedDay: '2026-12-12',
})

const yearToDate2026 = {
  label: '2026 to date',
  dates: '1 Jan to 12 Dec',
  name: '2026 to date, 1 January to 12 December 2026',
}
const all2025 = { label: '2025', dates: null, name: 'All of 2025' }
const all2024 = { label: '2024', dates: null, name: 'All of 2024' }

describe('the year buttons keep the latest three years (stillstats#529)', () => {
  test('a channel with one year gets its own year alone, as the latest, with no pair', () => {
    expect(at(2026, through12December('2026-03-10'))).toEqual({
      year: 2026,
      shownYear: null,
      latestYear: {
        label: 'Part of 2026',
        dates: '10 Mar to 12 Dec',
        name: 'Part of 2026, 10 March to 12 December 2026',
      },
      earlierYears: [],
    })
  })

  test('a channel with two years shows 2026 to date over its first year, on either year', () => {
    const bounds = through12December('2025-06-02')
    const buttons = {
      shownYear: null,
      latestYear: yearToDate2026,
      earlierYears: [
        { label: '2025', dates: '2 Jun to 31 Dec', name: '2 June to 31 December 2025' },
      ],
    }
    expect(at(2026, bounds)).toEqual({ year: 2026, ...buttons })
    expect(at(2025, bounds)).toEqual({ year: 2025, ...buttons })
  })

  test('a channel with three years keeps all three on its first year, with no extra row', () => {
    const bounds = through12December('2024-08-19')
    const buttons = {
      shownYear: null,
      latestYear: yearToDate2026,
      earlierYears: [
        all2025,
        { label: '2024', dates: '19 Aug to 31 Dec', name: '19 August to 31 December 2024' },
      ],
    }
    for (const year of [2026, 2025, 2024]) expect(at(year, bounds)).toEqual({ year, ...buttons })
  })

  test('a channel with many years keeps the latest three from its first year forward, with the year on screen above them only when it is older', () => {
    const bounds = through12December('2022-05-03')
    const latestThree = { latestYear: yearToDate2026, earlierYears: [all2025, all2024] }

    expect(at(2022, bounds)).toEqual({
      year: 2022,
      shownYear: {
        label: 'Part of 2022',
        dates: '3 May to 31 Dec',
        name: 'Part of 2022, 3 May to 31 December 2022',
      },
      ...latestThree,
    })
    expect(at(2023, bounds)).toEqual({
      year: 2023,
      shownYear: { label: 'All of 2023', dates: '1 Jan to 31 Dec', name: 'All of 2023' },
      ...latestThree,
    })
    for (const year of [2024, 2025, 2026]) {
      expect(at(year, bounds)).toEqual({ year, shownYear: null, ...latestThree })
    }
  })

  test('with no creation day the latest three stay under any older year on screen', () => {
    expect(at(2016, through12December(null))).toEqual({
      year: 2016,
      shownYear: { label: 'All of 2016', dates: '1 Jan to 31 Dec', name: 'All of 2016' },
      latestYear: yearToDate2026,
      earlierYears: [all2025, all2024],
    })
  })

  test('when January on screen covers the year to date, January stays and the latest year goes, and browsed back the latest year returns', () => {
    const bounds = { creationDay: '2022-05-03', lastProcessedDay: '2027-01-03' }
    const all2026 = { label: '2026', dates: null, name: 'All of 2026' }
    expect(at(2027, bounds)).toEqual({
      year: 2027,
      shownYear: null,
      latestYear: null,
      earlierYears: [all2026, all2025],
    })
    expect(at(2023, bounds)).toEqual({
      year: 2023,
      shownYear: { label: 'All of 2023', dates: '1 Jan to 31 Dec', name: 'All of 2023' },
      latestYear: {
        label: '2027 to date',
        dates: '1 to 3 Jan',
        name: '2027 to date, 1 to 3 January 2027',
      },
      earlierYears: [all2026, all2025],
    })
  })

  test('a selected older year reopens on its year with its own button the only one checked', () => {
    const bounds = through12December('2022-05-03')
    const checkedOn = (search: string) => {
      const route = routeOf('', search, true)
      const year = pickerYearOf(route, bounds)
      const shown = year === null ? null : yearOfMonthsOf(year, bounds, 'en-GB')
      if (!shown) throw new Error('No year of months')
      const periods = [
        ...shown.months,
        shown.shownYear,
        shown.latestYear,
        ...shown.earlierYears,
      ].filter((period): period is PickerPeriod => period !== null)
      return {
        year,
        checked: periods
          .filter((period) => isPeriodSelected(period, route))
          .map(({ name }) => name),
      }
    }

    expect(checkedOn('?window=custom&from=2023-01-01&to=2023-12-31')).toEqual({
      year: 2023,
      checked: ['All of 2023'],
    })
    expect(checkedOn('?window=custom&from=2022-05-03&to=2022-12-31')).toEqual({
      year: 2022,
      checked: ['Part of 2022, 3 May to 31 December 2022'],
    })
    expect(checkedOn('?window=custom&from=2024-01-01&to=2024-12-31')).toEqual({
      year: 2024,
      checked: ['All of 2024'],
    })
  })
})
