import type {
  RangeBounds,
  YearReportAnswer,
  YearReportMetric,
  YearRevenue,
  YearTotals,
} from '@creator-analytics/api-types'
import { yearDaysOf } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { revenueCardOf } from './cards.ts'
import {
  defaultMetricsOf,
  metricChecklistOf,
  nextMetricsOf,
  yearCardsOf,
  yearChangedEvent,
  yearHeadOf,
  yearOnViewOf,
} from './year-report.ts'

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

const all: YearReportMetric[] = [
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

/** The metrics' names on the page, in the order it shows them. */
const allLabels = [
  'Estimated revenue',
  'Engaged views',
  'Watch hours',
  'RPM',
  'Views',
  'Net subscribers',
  'Average view duration',
  'Average view percentage',
  'Likes',
  'Comments',
  'Shares',
  'Subscribers gained',
]

function cardOf(report: YearReportAnswer, label: string) {
  const card = yearCardsOf(report, all, 'en-US').find(({ card }) => card.label === label)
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
  test('are the chosen metrics, each with its total and its change', () => {
    expect(
      yearCardsOf(
        threeYears,
        ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched'],
        'en-US',
      ).map(({ card }) => [card.label, card.text, card.change?.text, card.change?.spoken]),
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

  test.for([
    {
      name: 'a rise from below zero',
      now: 1279.24,
      before: -120.5,
      text: '$1,279.24',
      change: '+$1,399.74 (–)',
      spoken: '$1,399.74 more than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'a rise between two years below zero',
      now: -40.25,
      before: -120.5,
      text: '-$40.25',
      change: '+$80.25 (–)',
      spoken: '$80.25 more than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'a fall between two years below zero',
      now: -200.75,
      before: -120.5,
      text: '-$200.75',
      change: '−$80.25 (–)',
      spoken: '$80.25 less than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'a fall from above zero to below it',
      now: -120.5,
      before: 1279.24,
      text: '-$120.50',
      change: '−$1,399.74 (–)',
      spoken: '$1,399.74 less than 2025 through Dec 28',
    },
    {
      name: 'a year before of zero',
      now: 1279.24,
      before: 0,
      text: '$1,279.24',
      change: '+$1,279.24 (–)',
      spoken: '$1,279.24 more than 2025 through Dec 28, which had none',
    },
  ])(
    'around zero the change of revenue is the difference alone: $name (stillstats#712)',
    ({ now, before, text, change, spoken }) => {
      const report = twoYears({ revenue: dollars(now) }, { revenue: dollars(before) })
      const { card } = cardOf(report, 'Estimated revenue')
      expect([card.text, card.change?.text, card.change?.spoken]).toEqual([text, change, spoken])
    },
  )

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

/** Two years of a running channel, alike but for the totals each is given. */
function twoYears(now: Partial<YearTotals>, before: Partial<YearTotals>): YearReportAnswer {
  const alike = totals(5000, 60_000, dollars(1250))
  return answer(running, 2026, [
    { ...alike, ...now },
    { ...alike, ...before },
  ])
}

describe('the eight other metrics (stillstats#679)', () => {
  test('the cards keep one order, whatever order the choice names them in', () => {
    const labelsOf = (chosen: YearReportMetric[]) =>
      yearCardsOf(threeYears, chosen).map(({ card }) => card.label)
    expect(labelsOf(all)).toEqual(allLabels)
    expect(labelsOf(['shares', 'views', 'estimatedRevenue'])).toEqual([
      'Estimated revenue',
      'Views',
      'Shares',
    ])
  })

  test('views, likes, comments, shares and subscribers gained change as a count and a percent', () => {
    const report = twoYears(
      { views: 12_000, likes: 100, comments: 45, shares: 8, subscribersGained: 1500 },
      { views: 10_000, likes: 80, comments: 50, shares: 0, subscribersGained: 1200 },
    )
    const read = (label: string) => {
      const { card, rows } = cardOf(report, label)
      return [card.text, card.change?.text, card.change?.spoken, rows.map(({ value }) => value)]
    }
    const before = '2025 through Dec 28'
    expect(read('Views')).toEqual([
      '12,000',
      '+2,000 (+20.0%)',
      `Up 20.0%, 2,000 more than ${before}`,
      ['12,000', '10,000'],
    ])
    expect(read('Likes')).toEqual([
      '100',
      '+20 (+25.0%)',
      `Up 25.0%, 20 more than ${before}`,
      ['100', '80'],
    ])
    expect(read('Comments')).toEqual([
      '45',
      '−5 (−10.0%)',
      `Down 10.0%, 5 fewer than ${before}`,
      ['45', '50'],
    ])
    expect(read('Shares')).toEqual([
      '8',
      '+8 (–)',
      `8 more than ${before}, which had none`,
      ['8', '0'],
    ])
    expect(read('Subscribers gained')).toEqual([
      '1,500',
      '+300 (+25.0%)',
      `Up 25.0%, 300 more than ${before}`,
      ['1,500', '1,200'],
    ])
  })

  test.for([
    {
      name: 'a rise above zero in both years keeps its percent',
      now: { subscribersGained: 6000, subscribersLost: 1000 },
      before: { subscribersGained: 5000, subscribersLost: 1000 },
      text: '5,000',
      change: '+1,000 (+25.0%)',
      spoken: 'Up 25.0%, 1,000 more than 2025 through Dec 28',
    },
    {
      name: 'a rise from below zero',
      now: { subscribersGained: 7000, subscribersLost: 3000 },
      before: { subscribersGained: 3339, subscribersLost: 4000 },
      text: '4,000',
      change: '+4,661 (–)',
      spoken: '4,661 more than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'a fall to below zero',
      now: { subscribersGained: 100, subscribersLost: 400 },
      before: { subscribersGained: 900, subscribersLost: 100 },
      text: '−300',
      change: '−1,100 (–)',
      spoken: '1,100 fewer than 2025 through Dec 28',
    },
    {
      name: 'a fall to zero keeps its percent',
      now: { subscribersGained: 100, subscribersLost: 100 },
      before: { subscribersGained: 900, subscribersLost: 100 },
      text: '0',
      change: '−800 (−100%)',
      spoken: 'Down 100%, 800 fewer than 2025 through Dec 28',
    },
    {
      name: 'a rise between two years below zero',
      now: { subscribersGained: 100, subscribersLost: 200 },
      before: { subscribersGained: 100, subscribersLost: 400 },
      text: '−100',
      change: '+200 (–)',
      spoken: '200 more than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'a fall between two years below zero',
      now: { subscribersGained: 100, subscribersLost: 400 },
      before: { subscribersGained: 100, subscribersLost: 200 },
      text: '−300',
      change: '−200 (–)',
      spoken: '200 fewer than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'two years as far below zero',
      now: { subscribersGained: 100, subscribersLost: 400 },
      before: { subscribersGained: 0, subscribersLost: 300 },
      text: '−300',
      change: '0 (–)',
      spoken: 'No change from 2025 through Dec 28',
    },
    {
      name: 'a year before of zero',
      now: { subscribersGained: 70, subscribersLost: 20 },
      before: { subscribersGained: 30, subscribersLost: 30 },
      text: '50',
      change: '+50 (–)',
      spoken: '50 more than 2025 through Dec 28, which had none',
    },
    {
      name: 'a fall below zero from a year before of zero',
      now: { subscribersGained: 20, subscribersLost: 70 },
      before: { subscribersGained: 30, subscribersLost: 30 },
      text: '−50',
      change: '−50 (–)',
      spoken: '50 fewer than 2025 through Dec 28, which had none',
    },
  ])('net subscribers, gained less lost: $name', ({ now, before, text, change, spoken }) => {
    const { card } = cardOf(twoYears(now, before), 'Net subscribers')
    expect(card.text).toBe(text)
    expect(card.change?.text).toBe(change)
    expect(card.change?.spoken).toBe(spoken)
  })

  test('a year of net subscribers below zero draws left of the zero its card marks', () => {
    const report = twoYears(
      { subscribersGained: 400, subscribersLost: 100 },
      { subscribersGained: 100, subscribersLost: 200 },
    )
    const card = cardOf(report, 'Net subscribers')
    expect(card.rows.map(({ value, bar }) => [value, bar])).toEqual([
      ['300', { start: 25, width: 75 }],
      ['−100', { start: 0, width: 25 }],
    ])
    expect(card.zero).toBe(25)
  })

  test('average view duration changes in minutes and seconds, with no percent', () => {
    const report = twoYears({ averageViewDuration: 272 }, { averageViewDuration: 341 })
    const { card, rows } = cardOf(report, 'Average view duration')
    expect(card.text).toBe('4:32')
    expect(card.change).toEqual({
      text: '−1:09',
      spoken: '69 seconds shorter than 2025 through Dec 28',
    })
    expect(rows.map(({ value }) => value)).toEqual(['4:32', '5:41'])
  })

  test('average view percentage changes in percentage points, with no percent', () => {
    const report = twoYears({ averageViewPercentage: 41.3 }, { averageViewPercentage: 40.7 })
    const { card, rows } = cardOf(report, 'Average view percentage')
    expect(card.text).toBe('41.3%')
    expect(card.change).toEqual({
      text: '+0.6 pt',
      spoken: 'Up 0.6 points on 2025 through Dec 28',
    })
    expect(rows.map(({ value }) => value)).toEqual(['41.3%', '40.7%'])
  })

  test('a year before with no views gives the averages no change, and no percent', () => {
    const report = twoYears(
      {},
      { views: 0, engagedViews: 0, averageViewDuration: 0, averageViewPercentage: 0 },
    )
    for (const label of ['Average view duration', 'Average view percentage']) {
      expect(cardOf(report, label).card.change?.text).toBe('–')
    }
  })

  test.for([
    { label: 'Average view duration', text: '0:00', rows: ['0:00', '3:00'] },
    { label: 'Average view percentage', text: '0%', rows: ['0%', '42.5%'] },
  ])('a year with no views has no $label, so its card shows no change', ({ label, text, rows }) => {
    const report = twoYears({ views: 0, averageViewDuration: 0, averageViewPercentage: 0 }, {})
    const { card, rows: shown } = cardOf(report, label)
    expect(card.change).toBeNull()
    expect(card.text).toBe(text)
    expect(shown.map(({ value }) => value)).toEqual(rows)
    expect(cardOf(report, 'Views').card.change?.text).toBe('−9,000 (−100%)')
  })

  test('a refused year before leaves every one of them unavailable in its row and its change', () => {
    const refused = answer(running, 2026, [
      totals(5000, 60_000, dollars(1250)),
      { refusal: 'google_failed' },
    ])
    const read = yearCardsOf(refused, all).map(({ card, rows }) => [
      card.change?.text,
      rows[1]?.value,
    ])
    expect(read).toEqual(all.map(() => ['Unavailable', 'Unavailable']))
  })
})

/** Revenue in dollars with its ad and YouTube Premium parts, the rest from memberships and Supers. */
function earned(estimatedRevenue: number, ads: number, premium: number) {
  return {
    currency: 'USD' as const,
    estimatedRevenue,
    estimatedAdRevenue: ads,
    estimatedRedPartnerRevenue: premium,
  }
}

/** The RPM card, with the RPM switch off unless `adsAndPremiumOnly`. */
function rpmCardOf(report: YearReportAnswer, adsAndPremiumOnly = false, locale = 'en-US') {
  const [card] = yearCardsOf(report, ['rpm'], locale, { adsAndPremiumOnly })
  if (!card) throw new Error('No RPM card')
  return card
}

describe('RPM (stillstats#698)', () => {
  const threeEarningYears = answer(running, 2026, [
    totals(200_000, 60_000, earned(1000, 700, 100)),
    totals(100_000, 48_000, earned(400, 300, 20)),
    totals(50_000, 6000, earned(100, 100, 0)),
  ])

  test.for([
    {
      switched: 'off',
      text: '$5.00',
      change: {
        text: '+$1.00 (+25.0%)',
        percent: '(+25.0%)',
        spoken: 'Up 25.0%, $1.00 more than 2025 through Dec 28',
      },
      rows: [
        ['$5.00', 100],
        ['$4.00', 80],
        ['$2.00', 40],
      ],
    },
    {
      switched: 'on',
      text: '$4.00',
      change: {
        text: '+$0.80 (+25.0%)',
        percent: '(+25.0%)',
        spoken: 'Up 25.0%, $0.80 more than 2025 through Dec 28',
      },
      rows: [
        ['$4.00', 100],
        ['$3.20', 80],
        ['$2.00', 50],
      ],
    },
  ])(
    'with the RPM switch $switched, the total, the change and every bar count the same revenue',
    ({ switched, text, change, rows }) => {
      const { card, rows: shown, zero } = rpmCardOf(threeEarningYears, switched === 'on')
      expect(card).toEqual({ label: 'RPM', text, change })
      expect(shown.map(({ value, bar }) => [value, Math.round(bar?.width ?? 0)])).toEqual(rows)
      expect(zero).toBeNull()
    },
  )

  test('the switch changes no other card', () => {
    const others = all.filter((metric) => metric !== 'rpm')
    expect(yearCardsOf(threeEarningYears, others, 'en-US', { adsAndPremiumOnly: true })).toEqual(
      yearCardsOf(threeEarningYears, others, 'en-US'),
    )
  })

  test("is the channel screen's own for the same days, with the switch off and on", () => {
    const [revenue, engagedViews] = [earned(1234.56, 801.23, 99.87), 345_678]
    const report = answer(running, 2026, [totals(engagedViews, 60_000, revenue)])
    const onChannelScreen = (adsAndPremiumOnly: boolean) =>
      revenueCardOf(revenue, engagedViews, true, 'en-US', { adsAndPremiumOnly }).detail
    expect([onChannelScreen(false), onChannelScreen(true)]).toEqual(['RPM: $3.57', 'RPM: $2.61'])
    expect(`RPM: ${rpmCardOf(report).card.text}`).toBe('RPM: $3.57')
    expect(`RPM: ${rpmCardOf(report, true).card.text}`).toBe('RPM: $2.61')
  })

  test('is worked out from the exact amounts, not the ones the page rounds', () => {
    // The page writes this revenue as $0.01, which over two engaged views would be $5.00.
    const report = answer(running, 2026, [totals(2, 60, dollars(0.014))])
    expect(cardOf(report, 'Estimated revenue').card.text).toBe('$0.01')
    expect(rpmCardOf(report).card.text).toBe('$7.00')
  })

  test("is written in the creator's currency, as the locale writes it", () => {
    const euros = { ...earned(1000, 700, 100), currency: 'EUR' as const }
    const yen = { ...earned(100_000, 0, 0), currency: 'JPY' as const }
    const read = (revenue: YearRevenue, locale: string) =>
      rpmCardOf(answer(running, 2026, [totals(200_000, 60, revenue)]), false, locale).card.text
    expect(read(euros, 'de-DE')).toBe('5,00 €')
    expect(read(yen, 'en-US')).toBe('¥500')
  })

  test.for([
    {
      name: 'the year before has none, so nothing is compared to it',
      years: [
        totals(200_000, 60, earned(1000, 700, 100)),
        totals(0, 0, earned(3, 0, 0)),
        totals(100_000, 60, earned(200, 200, 0)),
      ],
      text: '$5.00',
      change: { text: '–', spoken: 'No figure for 2025 through Dec 28' },
      rows: [
        ['$5.00', 5, 100],
        ['–', null, null],
        ['$2.00', 2, 40],
      ],
    },
    {
      name: 'the selected year has none, so it is compared to nothing',
      years: [totals(0, 0, earned(3, 0, 0)), totals(100_000, 60, earned(400, 300, 20))],
      text: '–',
      change: null,
      rows: [
        ['–', null, null],
        ['$4.00', 4, 100],
      ],
    },
  ] satisfies {
    name: string
    years: [YearTotals, ...YearTotals[]]
    text: string
    change: object | null
    rows: (string | number | null)[][]
  }[])(
    'a year with no engaged views has an en dash and no bar: $name',
    ({ years, text, change, rows }) => {
      const { card, rows: shown } = rpmCardOf(answer(running, 2026, years))
      expect(card.text).toBe(text)
      expect(card.change).toEqual(change)
      expect(shown.map(({ value, figure, bar }) => [value, figure, bar?.width ?? null])).toEqual(
        rows,
      )
    },
  )

  test('a year that earned nothing from ads and Premium has an RPM of zero with the switch on', () => {
    const report = answer(running, 2026, [
      totals(200_000, 60, earned(50, 0, 0)),
      totals(100_000, 60, earned(400, 300, 20)),
    ])
    const { card, rows } = rpmCardOf(report, true)
    expect([card.text, card.change?.text]).toEqual(['$0.00', '−$3.20 (−100%)'])
    expect(rows.map(({ value, bar }) => [value, bar?.width ?? null])).toEqual([
      ['$0.00', null],
      ['$3.20', 100],
    ])
  })

  test('a refused year, and one whose revenue alone was refused, are unavailable in their rows', () => {
    const now = totals(200_000, 60, earned(1000, 700, 100))
    const report = answer(running, 2026, [
      now,
      totals(100_000, 60, { refusal: 'google_failed' }),
      { refusal: 'google_failed' },
      totals(0, 0, { refusal: 'quota_reserved' }),
    ])
    const { card, rows } = rpmCardOf(report)
    expect(card).toMatchObject({ text: '$5.00', change: { text: 'Unavailable' } })
    expect(rows.map(({ year, value, bar }) => [year, value, bar === null])).toEqual([
      [2026, '$5.00', false],
      [2025, 'Unavailable', true],
      [2024, 'Unavailable', true],
      [2023, 'Unavailable', true],
    ])
  })

  test.for<{ name: string; revenue: YearRevenue }>([
    { name: 'without revenue consent', revenue: { refusal: 'consent_missing' } },
    { name: 'outside the YouTube Partner Program', revenue: { refusal: 'not_monetized' } },
    { name: 'when Google fails the read', revenue: { refusal: 'google_failed' } },
    { name: 'with no quota left for the read', revenue: { refusal: 'quota_reserved' } },
    { name: 'with no revenue in the year', revenue: dollars(0) },
  ])(
    '$name, its card says what the Estimated revenue card says, under its own name',
    ({ revenue }) => {
      for (const engagedViews of [200_000, 0]) {
        const report = answer(running, 2026, [
          totals(engagedViews, 60, revenue),
          totals(100_000, 60, earned(400, 300, 20)),
        ])
        const revenueCard = cardOf(report, 'Estimated revenue')
        expect(revenueCard.card.message).toBe(true)
        expect(rpmCardOf(report)).toEqual({
          ...revenueCard,
          card: { ...revenueCard.card, label: 'RPM' },
        })
      }
    },
  )

  test.for([
    {
      name: 'a fall to below zero',
      now: -200,
      before: 400,
      text: '-$2.00',
      change: '−$6.00 (–)',
      spoken: '$6.00 less than 2025 through Dec 28',
    },
    {
      name: 'a rise from below zero',
      now: 300,
      before: -100,
      text: '$3.00',
      change: '+$4.00 (–)',
      spoken: '$4.00 more than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'a fall between two years below zero',
      now: -300,
      before: -100,
      text: '-$3.00',
      change: '−$2.00 (–)',
      spoken: '$2.00 less than 2025 through Dec 28, which was below zero',
    },
    {
      name: 'two years below zero that read alike',
      now: -100,
      before: -100.1,
      text: '-$1.00',
      change: '$0.00 (–)',
      spoken: 'No change from 2025 through Dec 28',
    },
    {
      name: 'a year before of zero',
      now: 300,
      before: 0,
      text: '$3.00',
      change: '+$3.00 (–)',
      spoken: '$3.00 more than 2025 through Dec 28, which had none',
    },
    {
      name: 'a fall below zero from a year before of zero',
      now: -300,
      before: 0,
      text: '-$3.00',
      change: '−$3.00 (–)',
      spoken: '$3.00 less than 2025 through Dec 28, which had none',
    },
  ])(
    'around zero the change is the difference alone: $name',
    ({ now, before, text, change, spoken }) => {
      const { card } = rpmCardOf(
        answer(running, 2026, [
          totals(100_000, 60, dollars(now)),
          totals(100_000, 60, dollars(before)),
        ]),
      )
      expect([card.text, card.change?.text, card.change?.spoken]).toEqual([text, change, spoken])
    },
  )

  test('a year below zero draws left of the zero its card marks', () => {
    const report = answer(running, 2026, [
      totals(100_000, 60, dollars(300)),
      totals(100_000, 60, dollars(-100)),
    ])
    const { rows, zero } = rpmCardOf(report)
    expect(rows.map(({ bar }) => bar)).toEqual([
      { start: 25, width: 75 },
      { start: 0, width: 25 },
    ])
    expect(zero).toBe(25)
  })

  test('an answer from before the ad and Premium parts has the RPM they do not change, and never a wrong one', () => {
    const report = answer(running, 2026, [
      totals(200_000, 60, dollars(1000)),
      totals(100_000, 60, dollars(400)),
    ])
    expect(rpmCardOf(report).card).toMatchObject({
      text: '$5.00',
      change: { text: '+$1.00 (+25.0%)' },
    })
    expect(rpmCardOf(report, true)).toMatchObject({
      card: { label: 'RPM', text: 'Unavailable', message: true },
      rows: [],
    })
  })
})

describe('the metrics the page starts with (stillstats#679)', () => {
  test.for([
    {
      name: 'a channel with revenue',
      revenue: dollars(1250),
      metrics: ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched'],
    },
    {
      name: 'a channel with no revenue consent',
      revenue: { refusal: 'consent_missing' },
      metrics: ['engagedViews', 'estimatedMinutesWatched'],
    },
    {
      name: 'a channel outside the Partner Program',
      revenue: { refusal: 'not_monetized' },
      metrics: ['engagedViews', 'estimatedMinutesWatched'],
    },
    {
      name: 'a channel whose revenue read YouTube failed',
      revenue: { refusal: 'google_failed' },
      metrics: ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched'],
    },
  ] satisfies { name: string; revenue: YearRevenue; metrics: YearReportMetric[] }[])(
    '$name',
    ({ revenue, metrics }) => {
      const report = answer(running, 2026, [totals(5000, 60_000, revenue)])
      expect(defaultMetricsOf(report)).toEqual(metrics)
    },
  )
})

describe('the checklist of metrics (stillstats#679)', () => {
  test('offers all twelve in order, the chosen ones ticked', () => {
    const boxes = metricChecklistOf(['views', 'estimatedRevenue'])
    expect(boxes.map(({ label }) => label)).toEqual(allLabels)
    expect(boxes.filter(({ checked }) => checked).map(({ label }) => label)).toEqual([
      'Estimated revenue',
      'Views',
    ])
    expect(boxes.some(({ disabled }) => disabled)).toBe(false)
  })

  test('holds the last ticked box, and no other', () => {
    const held = metricChecklistOf(['likes']).filter(({ disabled }) => disabled)
    expect(held.map(({ label }) => label)).toEqual(['Likes'])
  })

  test('a tick joins the choice in the fixed order, and an untick leaves the rest as they were', () => {
    expect(nextMetricsOf(['engagedViews', 'shares'], 'views', true)).toEqual([
      'engagedViews',
      'views',
      'shares',
    ])
    expect(nextMetricsOf(['engagedViews', 'views', 'shares'], 'views', false)).toEqual([
      'engagedViews',
      'shares',
    ])
  })
})

/** The note on the Views card for a selected year, each year on view answered. */
function viewsNoteOf(channel: RangeBounds, selected: number, earlier: number[]) {
  const each = totals(5000, 60_000, dollars(1250))
  const report = answer(channel, selected, [each, ...earlier.map(() => each)])
  const cards = yearCardsOf(report, all, 'en-GB')
  const noted = cards.filter(({ note }) => note !== null)
  return noted.map(({ card, note }) => [card.label, note?.texts])
}

const shortsNote =
  'Since 31 March 2025 for Shorts, YouTube counts a view the moment a video starts to play. That can raise views on its own. Engaged views are not affected.'
const everyVideoNote =
  'Since 24 August 2026 for every video, YouTube counts a view the moment a video starts to play. That can raise views on its own. Engaged views are not affected.'
const bothNote =
  'Since 31 March 2025 for Shorts, and 24 August 2026 for every video, YouTube counts a view the moment a video starts to play. That can raise views on its own. Engaged views are not affected.'

describe('the note on how YouTube counts views (stillstats#679)', () => {
  test.for([
    {
      name: 'both dates after the bars',
      channel: running,
      selected: 2024,
      earlier: [2023, 2022, 2021, 2020],
      note: null,
    },
    {
      name: 'the day before the first date',
      channel: bounds('2025-03-30'),
      selected: 2025,
      earlier: [2024],
      note: null,
    },
    {
      name: 'the first date itself',
      channel: bounds('2025-03-31'),
      selected: 2025,
      earlier: [2024],
      note: shortsNote,
    },
    {
      name: 'the first date alone, between two bars that both stop before it',
      channel: bounds('2026-02-15'),
      selected: 2026,
      earlier: [2025, 2024],
      note: shortsNote,
    },
    {
      name: 'the day before the second date',
      channel: bounds('2026-08-23'),
      selected: 2026,
      earlier: [2025],
      note: shortsNote,
    },
    {
      name: 'both dates',
      channel: bounds('2026-08-24'),
      selected: 2026,
      earlier: [2025],
      note: bothNote,
    },
    {
      name: 'the second date alone, on a channel started on the first',
      channel: bounds('2026-12-28', '2025-03-31'),
      selected: 2026,
      earlier: [2025],
      note: everyVideoNote,
    },
    {
      name: 'both dates, on a channel started the day before the first',
      channel: bounds('2026-12-28', '2025-03-30'),
      selected: 2026,
      earlier: [2025],
      note: bothNote,
    },
    {
      name: 'the second date alone, once the first is out of the five years',
      channel: bounds('2031-06-01'),
      selected: 2030,
      earlier: [2029, 2028, 2027, 2026],
      note: everyVideoNote,
    },
    {
      name: 'both dates before the bars',
      channel: bounds('2032-06-01'),
      selected: 2031,
      earlier: [2030, 2029, 2028, 2027],
      note: null,
    },
    {
      name: 'a year before the date that holds none of its days',
      channel: bounds('2026-02-15', '2025-03-01'),
      selected: 2026,
      earlier: [2025],
      note: null,
    },
  ])('$name', ({ channel, selected, earlier, note }) => {
    expect(viewsNoteOf(channel, selected, earlier)).toEqual(
      note === null ? [] : [['Views', [note]]],
    )
  })

  test('a refused year has no bar, so the note does not count it', () => {
    const each = totals(5000, 60_000, dollars(1250))
    const report = answer(bounds('2026-02-15', '2025-01-01'), 2026, [
      each,
      { refusal: 'google_failed' },
    ])
    expect(yearCardsOf(report, ['views'])[0]?.note).toBeNull()
  })
})
