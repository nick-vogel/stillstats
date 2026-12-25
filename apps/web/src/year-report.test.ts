import type {
  RangeBounds,
  YearReportAnswer,
  YearRevenue,
  YearTotals,
} from '@creator-analytics/api-types'
import { yearDaysOf } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { yearCardsOf, yearChangedEvent, yearHeadOf, yearOnViewOf } from './year-report.ts'

/** A channel started on 1 March 2019, or on `creationDay`, by its last processed day. */
function bounds(lastProcessedDay: string, creationDay: string | null = '2019-03-01'): RangeBounds {
  return { lastProcessedDay, creationDay }
}

function dollars(estimatedRevenue: number): YearRevenue {
  return { currency: 'USD', estimatedRevenue }
}

/** A year's totals: engaged views, minutes watched and revenue, the rest alike in every year. */
function totals(engagedViews: number, minutes: number, revenue: YearRevenue): YearTotals {
  return {
    views: 9000,
    engagedViews,
    estimatedMinutesWatched: minutes,
    averageViewDuration: 180,
    averageViewPercentage: 42.5,
    likes: 90,
    comments: 9,
    shares: 3,
    subscribersGained: 60,
    subscribersLost: 6,
    revenue,
  }
}

type Year = YearTotals | { refusal: 'google_failed' }

/** The answer for a selected year and the years before it, newest first, on a channel's bounds. */
function answer(channel: RangeBounds, selected: number, years: [YearTotals, ...Year[]]) {
  const [now, ...before] = years
  return {
    ...channel,
    fetchedAt: '2026-12-30T12:00:00.000Z',
    fromCache: false,
    years: [selected],
    selected: { ...yearDaysOf(selected, selected, channel), totals: now },
    earlier: before.map((year, index) => ({
      ...yearDaysOf(selected - 1 - index, selected, channel),
      ...('refusal' in year ? year : { totals: year }),
    })),
  } as YearReportAnswer
}

const running = bounds('2026-12-28')

/** Three years of a running channel, each figure of 2026 a quarter over 2025's. */
const threeYears = answer(running, 2026, [
  totals(5000, 60_000, dollars(1250)),
  totals(4000, 48_000, dollars(1000)),
  totals(1000, 6000, dollars(250)),
])

function cardOf(report: YearReportAnswer, label: string) {
  const card = yearCardsOf(report, 'en-US').find(({ card }) => card.label === label)
  if (!card) throw new Error(`No ${label} card`)
  return card
}

function valuesOf(report: YearReportAnswer, label: string): string[] {
  return cardOf(report, label).rows.map(({ year, value }) => `${year}: ${value}`)
}

describe('the year the page shows (stillstats#677)', () => {
  test('is the one in the address when the channel has it, else the one the report opens on', () => {
    const january = bounds('2027-01-09')
    expect(yearOnViewOf(2025, january)).toBe(2025)
    expect(yearOnViewOf(undefined, january)).toBe(2026)
    expect(yearOnViewOf(2018, january)).toBe(2026)
    expect(yearOnViewOf(2028, january)).toBe(2026)
  })

  test('a pick sends how many years before the newest one it is', () => {
    expect(yearChangedEvent(2026, running)).toEqual({
      name: 'year_report_year_changed',
      yearsBack: 0,
    })
    expect(yearChangedEvent(2023, running)).toEqual({
      name: 'year_report_year_changed',
      yearsBack: 3,
    })
  })
})

describe("the page's heading and the line under it (stillstats#677)", () => {
  test.for([
    {
      name: 'a running year',
      channel: running,
      selected: 2026,
      head: {
        year: '2026',
        through: 'through 28 Dec',
        name: '2026 through 28 Dec',
        compared: 'Compared to 2025 through 28 Dec. Every year stops on the same date.',
      },
    },
    {
      name: 'a whole year',
      channel: running,
      selected: 2025,
      head: { year: '2025', through: null, name: '2025', compared: 'Compared to 2024.' },
    },
    {
      name: 'the year the channel started in',
      channel: bounds('2026-12-28', '2025-05-12'),
      selected: 2025,
      head: {
        year: '2025',
        through: null,
        name: '2025',
        compared: 'This channel started on 12 May 2025, so there is no earlier year to compare to.',
      },
    },
    {
      name: 'the year after it',
      channel: bounds('2026-12-28', '2025-05-12'),
      selected: 2026,
      head: {
        year: '2026',
        through: 'through 28 Dec',
        name: '2026 through 28 Dec',
        compared: 'This channel started on 12 May 2025, so there is no full 2025 to compare to.',
      },
    },
  ])('$name', ({ channel, selected, head }) => {
    expect(yearHeadOf(selected, channel, 'en-GB')).toEqual(head)
  })

  test.for([
    ['th-TH', '2026', 'through 13 ต.ค.', '2025 through 13 ต.ค.'],
    ['fa-IR', '۲۰۲۶', 'through ۱۳ اکتبر', '۲۰۲۵ through ۱۳ اکتبر'],
  ] as const)(
    'in %s, whose own calendar counts other years, both name the years the select does',
    ([locale, year, through, before]) => {
      const head = yearHeadOf(2026, bounds('2026-10-13'), locale)
      expect(head).toMatchObject({ year, through, name: `${year} ${through}` })
      expect(head.compared).toContain(before)
    },
  )
})

describe("the page's cards (stillstats#677)", () => {
  test('are revenue, engaged views and watch hours, each with its total and its change', () => {
    expect(
      yearCardsOf(threeYears, 'en-US').map(({ card }) => [
        card.label,
        card.text,
        card.change?.text,
        card.change?.spoken,
      ]),
    ).toEqual([
      [
        'Estimated revenue',
        '$1,250.00',
        '+$250.00 (+25.0%)',
        'Up 25.0%, $250.00 more than 2025 through Dec 28',
      ],
      [
        'Engaged views',
        '5,000',
        '+1,000 (+25.0%)',
        'Up 25.0%, 1,000 more than 2025 through Dec 28',
      ],
      [
        'Watch hours',
        '1,000.0',
        '+200.0 (+25.0%)',
        'Up 25.0%, 200.0 more than 2025 through Dec 28',
      ],
    ])
  })

  test('hold a bar for each year, from zero, on the scale of the largest', () => {
    expect(cardOf(threeYears, 'Engaged views')).toMatchObject({
      rows: [
        { year: 2026, selected: true, value: '5,000', days: null, bar: { start: 0, width: 100 } },
        { year: 2025, selected: false, value: '4,000', days: null, bar: { start: 0, width: 80 } },
        { year: 2024, selected: false, value: '1,000', days: null, bar: { start: 0, width: 20 } },
      ],
      zero: null,
    })
  })

  test('a zero has no bar, and years that are all zero have none', () => {
    const zeros = answer(running, 2026, [totals(0, 0, dollars(1)), totals(0, 0, dollars(1))])
    expect(cardOf(zeros, 'Engaged views').rows.map(({ value, bar }) => [value, bar])).toEqual([
      ['0', null],
      ['0', null],
    ])
  })

  test('a revenue below zero draws to the left of zero, which the scale then marks', () => {
    const adjusted = answer(running, 2026, [
      totals(1, 60, dollars(300)),
      totals(1, 60, dollars(-100)),
    ])
    const card = cardOf(adjusted, 'Estimated revenue')
    expect(card.rows.map(({ bar }) => bar)).toEqual([
      { start: 25, width: 75 },
      { start: 0, width: 25 },
    ])
    expect(card.zero).toBe(25)
  })

  test('the year a channel started partway through says the days it covers, and the next is too new', () => {
    const young = answer(bounds('2026-12-28', '2025-05-12'), 2026, [
      totals(5000, 60_000, dollars(1250)),
      totals(4000, 48_000, dollars(1000)),
    ])
    const card = cardOf(young, 'Engaged views')
    expect(card.rows.map(({ year, days }) => [year, days])).toEqual([
      [2026, null],
      [2025, '231 of 362 days'],
    ])
    expect(card.card.change?.text).toBe('Too new')
  })

  test('the first year has one bar, and is too new too', () => {
    const first = answer(bounds('2026-12-28', '2025-05-12'), 2025, [
      totals(4000, 48_000, dollars(1000)),
    ])
    const card = cardOf(first, 'Watch hours')
    expect(card.rows.map(({ year, days }) => [year, days])).toEqual([[2025, '234 of 365 days']])
    expect(card.card.change?.text).toBe('Too new')
  })

  test('a refused year before leaves its row and the change unavailable, and no other row', () => {
    const refused = answer(running, 2026, [
      totals(5000, 60_000, dollars(1250)),
      { refusal: 'google_failed' },
      totals(1000, 6000, dollars(250)),
    ])
    for (const [label, now, last] of [
      ['Estimated revenue', '$1,250.00', '$250.00'],
      ['Engaged views', '5,000', '1,000'],
      ['Watch hours', '1,000.0', '100.0'],
    ] as const) {
      expect(valuesOf(refused, label)).toEqual([
        `2026: ${now}`,
        '2025: Unavailable',
        `2024: ${last}`,
      ])
      expect(cardOf(refused, label).rows[1]?.bar).toBeNull()
      expect(cardOf(refused, label).card.change?.text).toBe('Unavailable')
    }
  })

  test('a refused older year leaves the change as it was', () => {
    const refused = answer(running, 2026, [
      totals(5000, 60_000, dollars(1250)),
      totals(4000, 48_000, dollars(1000)),
      { refusal: 'google_failed' },
    ])
    expect(valuesOf(refused, 'Engaged views')).toEqual([
      '2026: 5,000',
      '2025: 4,000',
      '2024: Unavailable',
    ])
    expect(cardOf(refused, 'Engaged views').card.change?.text).toBe('+1,000 (+25.0%)')
  })

  test("a refused earlier revenue costs the revenue card's row and change alone", () => {
    const refused = answer(running, 2026, [
      totals(5000, 60_000, dollars(1250)),
      totals(4000, 48_000, { refusal: 'google_failed' }),
    ])
    expect(valuesOf(refused, 'Estimated revenue')).toEqual(['2026: $1,250.00', '2025: Unavailable'])
    expect(cardOf(refused, 'Estimated revenue').card.change?.text).toBe('Unavailable')
    expect(valuesOf(refused, 'Engaged views')).toEqual(['2026: 5,000', '2025: 4,000'])
    expect(cardOf(refused, 'Engaged views').card.change?.text).toBe('+1,000 (+25.0%)')
  })

  test.for([
    {
      name: 'without revenue consent',
      revenue: { refusal: 'consent_missing' },
      text: 'Revenue needs your consent.',
      consentButton: 'Give revenue consent',
    },
    {
      name: 'outside the YouTube Partner Program',
      revenue: { refusal: 'not_monetized' },
      text: 'This channel is not in the YouTube Partner Program, so YouTube reports no revenue for it.',
      consentButton: undefined,
    },
    {
      name: 'with no revenue in the year',
      revenue: dollars(0),
      text: 'YouTube reports no revenue for this date range. That can happen when no revenue was earned during the date range, or when the channel is not in the YouTube Partner Program.',
      consentButton: undefined,
    },
    {
      name: 'when Google fails the read',
      revenue: { refusal: 'google_failed' },
      text: 'YouTube did not answer. Try again in a few minutes.',
      consentButton: undefined,
    },
  ] satisfies {
    name: string
    revenue: YearRevenue
    text: string
    consentButton: string | undefined
  }[])('$name, a message takes the revenue card alone', ({ revenue, text, consentButton }) => {
    const refused = answer(running, 2026, [
      totals(5000, 60_000, revenue),
      totals(4000, 48_000, dollars(1000)),
    ])
    const { card, rows } = cardOf(refused, 'Estimated revenue')
    expect(card.message).toBe(true)
    expect(card.text).toBe(text)
    expect(card.consentButton).toBe(consentButton)
    expect(rows).toEqual([])
    expect(valuesOf(refused, 'Engaged views')).toEqual(['2026: 5,000', '2025: 4,000'])
  })
})
