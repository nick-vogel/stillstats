// Limits: these tests build the answer the API would give from the shared year rules, so none sees
// YouTube's own totals: apps/api/src/year-report.test.ts holds those reads against the fake Google,
// and Nick checks the page against YouTube Studio on staging (stillstats#675).
import {
  type RangeBounds,
  type YearReportMetric,
  type YearRevenue,
  type YearTotals,
  yearReportMetrics,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import {
  imageChecklistOf,
  imageOrderOf,
  movedImageMetricsOf,
  nextImageMetricsOf,
  openingImageMetricsOf,
  yearImageEvent,
  yearImageFileOf,
  yearImageOf,
} from './year-image.ts'
import { answer, dollars, running, totals, whole } from './year-image-fixture.ts'
import { yearCardsOf } from './year-report.ts'

const fourYears: [YearTotals, ...YearTotals[]] = [totals(12), totals(15), totals(6), totals(3)]

function labelsOf(image: ReturnType<typeof yearImageOf>): string[] {
  return image.metrics.map(({ label }) => label)
}

describe("the metrics the picture's panel opens with (stillstats#688)", () => {
  const consentMissing: YearRevenue = { refusal: 'consent_missing' }
  const cases: {
    name: string
    revenue: YearRevenue
    shown: YearReportMetric[]
    opens: YearReportMetric[]
    more?: Partial<YearTotals>
    adsAndPremiumOnly?: boolean
    /** The metrics it leaves out of its checklist. */
    without: YearReportMetric[]
  }[] = [
    {
      name: 'a channel with revenue on its page',
      revenue: dollars(90),
      shown: ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched'],
      opens: ['engagedViews', 'estimatedRevenue'],
      without: [],
    },
    {
      name: 'RPM on the page beside revenue',
      revenue: dollars(90),
      shown: ['estimatedRevenue', 'engagedViews', 'rpm'],
      opens: ['engagedViews', 'estimatedRevenue'],
      without: [],
    },
    {
      name: 'a year with revenue and no engaged views, so with no RPM',
      revenue: dollars(90),
      more: { engagedViews: 0 },
      shown: ['estimatedRevenue', 'rpm'],
      opens: ['engagedViews', 'estimatedRevenue'],
      without: ['rpm'],
    },
    {
      name: 'an RPM of ads and Premium alone from an answer that does not have the two amounts',
      revenue: dollars(90),
      adsAndPremiumOnly: true,
      shown: ['estimatedRevenue', 'rpm'],
      opens: ['engagedViews', 'estimatedRevenue'],
      without: ['rpm'],
    },
    {
      name: 'revenue unticked on the page',
      revenue: dollars(90),
      shown: ['likes', 'comments'],
      opens: ['engagedViews'],
      without: [],
    },
    ...[
      { name: 'no revenue consent', revenue: consentMissing },
      {
        name: 'a channel outside the Partner Program',
        revenue: { refusal: 'not_monetized' } as const,
      },
      { name: 'a refused revenue read', revenue: { refusal: 'google_failed' } as const },
      { name: 'a year YouTube reports no revenue for', revenue: dollars(0) },
    ].map((each) => ({
      ...each,
      shown: ['estimatedRevenue', 'engagedViews', 'rpm'] as YearReportMetric[],
      opens: ['engagedViews'] as YearReportMetric[],
      without: ['estimatedRevenue', 'rpm'] as YearReportMetric[],
    })),
  ]

  test.for(cases)(
    '$name',
    ({ revenue, more, adsAndPremiumOnly = false, shown, opens, without }) => {
      const report = answer(running, 2026, [totals(12, { revenue, ...more }), totals(15)])
      expect(openingImageMetricsOf(report, shown)).toEqual(opens)
      const offered = imageChecklistOf(report, opens, { adsAndPremiumOnly }).map(
        ({ metric }) => metric,
      )
      expect(offered).toEqual(yearReportMetrics.filter((metric) => !without.includes(metric)))
    },
  )
})

describe("the panel's checklist (stillstats#688)", () => {
  const report = answer(running, 2026, fourYears)

  test('holds the last ticked box without disabling it, and disables the others only at three', () => {
    const boxes = (picked: YearReportMetric[]) =>
      imageChecklistOf(report, picked).map(({ metric, checked, disabled, last }) => ({
        metric,
        state: [checked && 'ticked', disabled && 'disabled', last && 'last']
          .filter(Boolean)
          .join(' '),
      }))
    const stateOf = (picked: YearReportMetric[]) =>
      Object.fromEntries(boxes(picked).map(({ metric, state }) => [metric, state]))

    expect(stateOf(['views'])).toMatchObject({ views: 'ticked last', likes: '', shares: '' })
    expect(stateOf(['views', 'likes'])).toMatchObject({ views: 'ticked', likes: 'ticked' })
    expect(boxes(['views', 'likes']).filter(({ state }) => state === '')).toHaveLength(10)
    const full = stateOf(['views', 'likes', 'shares'])
    expect(full).toMatchObject({ views: 'ticked', likes: 'ticked', shares: 'ticked' })
    expect(Object.values(full).filter((state) => state === 'disabled')).toHaveLength(9)
  })
})

describe("the panel's order list (stillstats#695)", () => {
  const order: YearReportMetric[] = ['likes', 'estimatedRevenue', 'engagedViews']

  test('a ticked metric joins at the end, and one that leaves lets those after it move up', () => {
    expect(nextImageMetricsOf(['likes', 'estimatedRevenue'], 'engagedViews', true)).toEqual(order)
    expect(nextImageMetricsOf(order, 'likes', false)).toEqual(['estimatedRevenue', 'engagedViews'])
    expect(nextImageMetricsOf(order, 'estimatedRevenue', false)).toEqual(['likes', 'engagedViews'])
  })

  test.for<[YearReportMetric, -1 | 1, YearReportMetric[]]>([
    ['estimatedRevenue', -1, ['estimatedRevenue', 'likes', 'engagedViews']],
    ['estimatedRevenue', 1, ['likes', 'engagedViews', 'estimatedRevenue']],
    ['likes', 1, ['estimatedRevenue', 'likes', 'engagedViews']],
    ['engagedViews', -1, ['likes', 'engagedViews', 'estimatedRevenue']],
    ['likes', -1, order],
    ['engagedViews', 1, order],
  ])('%s moved by %i swaps with its neighbor, and stays at an end', ([metric, by, moved]) => {
    expect(movedImageMetricsOf(order, metric, by)).toEqual(moved)
  })

  test('names each metric as the checklist does, and says which way it can move', () => {
    expect(imageOrderOf(order)).toEqual([
      { metric: 'likes', label: 'Likes', up: false, down: true },
      { metric: 'estimatedRevenue', label: 'Estimated revenue', up: true, down: true },
      { metric: 'engagedViews', label: 'Engaged views', up: true, down: false },
    ])
    expect(imageOrderOf(['likes'])).toEqual([
      { metric: 'likes', label: 'Likes', up: false, down: false },
    ])
  })
})

describe('what the picture says (stillstats#688)', () => {
  test.for([
    { name: 'a running year', bounds: running, through: 'through Dec 28' },
    { name: 'a whole year', bounds: whole, through: null },
  ])("$name: each metric is its card's own on the page", ({ bounds, through }) => {
    const report = answer(bounds, 2026, fourYears)
    const image = yearImageOf(report, 'Sample channel', yearReportMetrics, 'en-US')
    expect(image).toMatchObject({ channel: 'Sample channel', year: '2026', through })
    const cards = yearCardsOf(report, yearReportMetrics, 'en-US')
    expect(image.metrics).toHaveLength(12)
    for (const { label, total, change, rows } of image.metrics) {
      const card = cards.find((each) => each.card.label === label)
      expect({ total, change, rows: rows.map(({ number, ...row }) => row) }).toEqual({
        total: card?.card.text,
        change: card?.card.change,
        rows: card?.rows,
      })
    }
    expect(image.metrics[1]).toMatchObject({
      label: 'Engaged views',
      total: '12,000',
      change: { text: '−3,000 (−20.0%)' },
      rows: [
        { year: 2026, value: '12,000', bar: { start: 0, width: 80 } },
        { year: 2025, value: '15,000', bar: { start: 0, width: 100 } },
        { year: 2024, value: '6,000', bar: { start: 0, width: 40 } },
        { year: 2023, value: '3,000', bar: { start: 0, width: 20 } },
      ],
    })
  })

  test('its metrics stand in the order of the picks, revenue too, and are spoken in it (stillstats#695)', () => {
    const report = answer(running, 2026, fourYears)
    for (const { picked, labels } of [
      {
        picked: ['estimatedRevenue', 'engagedViews'],
        labels: ['Estimated revenue', 'Engaged views'],
      },
      {
        picked: ['shares', 'estimatedRevenue', 'views'],
        labels: ['Shares', 'Estimated revenue', 'Views'],
      },
      { picked: ['views', 'shares'], labels: ['Views', 'Shares'] },
    ] satisfies { picked: YearReportMetric[]; labels: string[] }[]) {
      const image = yearImageOf(report, 'Sample channel', picked, 'en-US')
      expect(labelsOf(image)).toEqual(labels)
      const spoken = labels.map((label) => image.description.indexOf(`${label} `))
      expect(spoken).toEqual(spoken.toSorted((a, b) => a - b))
      expect(spoken).not.toContain(-1)
    }
  })

  test('a year with no full year before it has its days and no change', () => {
    const young: RangeBounds = { lastProcessedDay: '2026-12-28', creationDay: '2025-05-12' }
    const second = yearImageOf(
      answer(young, 2026, [totals(12), totals(3)]),
      'New sample channel',
      ['engagedViews'],
      'en-US',
    )
    expect(second.metrics).toMatchObject([
      { change: null, rows: [{ days: null }, { days: '231 of 362 days' }] },
    ])
    expect(second.description).toBe(
      'New sample channel, 2026 through Dec 28. Engaged views 12,000.',
    )
    const first = yearImageOf(answer(young, 2025, [totals(3)]), 'New sample channel', ['likes'])
    expect(first.metrics).toMatchObject([{ change: null, rows: [{ days: '234 of 365 days' }] }])
  })

  test('a metric with a year below zero takes a number line that holds all its years, and zero', () => {
    const net = (more: number) => ({ subscribersGained: 100 + more, subscribersLost: 100 })
    const chartOf = (...[now = 0, ...before]: number[]) => {
      const years = before.map((each) => totals(6, net(each)))
      const report = answer(running, 2026, [totals(12, net(now)), ...years])
      return yearImageOf(report, 'Sample channel', ['netSubscribers']).metrics[0]?.chart
    }
    expect(chartOf(312, 0, 40)).toEqual({ kind: 'bars' })
    expect(chartOf(312, -90, 40)).toEqual({ kind: 'line', low: -90, high: 312 })
    expect(chartOf(-90, -40)).toEqual({ kind: 'line', low: -90, high: 0 })
  })

  test('revenue after a year below zero is written and spoken with no percent, as on the page (stillstats#712)', () => {
    const report = answer(running, 2026, [
      totals(12, { revenue: dollars(1279.24) }),
      totals(15, { revenue: dollars(-120.5) }),
    ])
    const image = yearImageOf(report, 'Sample channel', ['estimatedRevenue'], 'en-US')
    expect(image.metrics).toMatchObject([
      { total: '$1,279.24', change: { text: '+$1,399.74 (–)', percent: '(–)' } },
    ])
    expect(image.description).toBe(
      'Sample channel, 2026 through Dec 28. Estimated revenue $1,279.24. $1,399.74 more than 2025 through Dec 28, which was below zero.',
    )
  })

  test('average view percentage takes circles, whatever its label, and its bars are the page only', () => {
    const report = answer(running, 2026, fourYears)
    const charts = yearReportMetrics.map((metric) => {
      const [drawn] = yearImageOf(report, 'Sample channel', [metric]).metrics
      return [metric, drawn?.chart.kind]
    })
    expect(charts.filter(([, kind]) => kind !== 'bars')).toEqual([
      ['averageViewPercentage', 'circles'],
    ])
  })

  describe("an earlier year's number (stillstats#688)", () => {
    const numbersOf = (metric: YearReportMetric, years: YearTotals[], locale: string) => {
      const report = answer(running, 2026, [years[0] ?? totals(12), ...years.slice(1)])
      const [drawn] = yearImageOf(report, 'Sample channel', [metric], locale).metrics
      return [drawn?.total, ...(drawn?.rows.slice(1).map(({ number }) => number) ?? [])]
    }

    test.for([
      { locale: 'en-US', numbers: ['$43,215.50', '$37,903', '$1,000', '$999.99', '-$1,235'] },
      { locale: 'de-DE', numbers: ['43.215,50 €', '37.903 €', '1.000 €', '999,99 €', '-1.235 €'] },
    ])('of revenue is whole from 1,000 on, as $locale writes it', ({ locale, numbers }) => {
      const currency = locale === 'en-US' ? 'USD' : 'EUR'
      const years = [43_215.5, 37_902.6, 1000, 999.99, -1234.56].map((estimatedRevenue) =>
        totals(12, { revenue: { currency, estimatedRevenue } }),
      )
      expect(numbersOf('estimatedRevenue', years, locale)).toEqual(numbers)
    })

    test('of watch hours is whole from 1,000 hours on, and the large total never is', () => {
      const years = [646_295.8, 517_036.6, 1000.2, 999.9].map((hours) =>
        totals(12, { estimatedMinutesWatched: hours * 60 }),
      )
      expect(numbersOf('estimatedMinutesWatched', years, 'en-US')).toEqual([
        '646,295.8',
        '517,037',
        '1,000',
        '999.9',
      ])
      expect(numbersOf('estimatedMinutesWatched', years, 'fr-FR')[1]).toBe(
        (517_037).toLocaleString('fr-FR'),
      )
    })

    test('of any other metric is as the page writes it', () => {
      const long = { averageViewDuration: 1234, averageViewPercentage: 1034.5 }
      const years = [totals(12), totals(15, long)]
      expect(numbersOf('averageViewDuration', years, 'en-US')[1]).toBe('20:34')
      expect(numbersOf('averageViewPercentage', years, 'en-US')[1]).toBe('1,034.5%')
      expect(numbersOf('engagedViews', years, 'en-US')[1]).toBe('15,000')
    })
  })

  describe('RPM (stillstats#698)', () => {
    const earned = (total: number, ads: number, premium: number): YearRevenue => ({
      currency: 'USD',
      estimatedRevenue: total,
      estimatedAdRevenue: ads,
      estimatedRedPartnerRevenue: premium,
    })
    const rpmIn = (
      years: [YearTotals, ...YearTotals[]],
      { adsAndPremiumOnly = false, locale = 'en-US' } = {},
    ) => {
      const report = answer(running, 2026, years)
      return yearImageOf(report, 'Sample channel', ['rpm'], locale, { adsAndPremiumOnly })
    }

    test.for([
      {
        switched: 'off',
        total: '$5.00',
        change: '+$1.00 (+25.0%)',
        bars: [100, 80],
        spoken: 'RPM $5.00. Up 25.0%, $1.00 more than 2025 through Dec 28.',
      },
      {
        switched: 'on',
        total: '$4.00',
        change: '+$2.00 (+100%)',
        bars: [100, 50],
        spoken: 'RPM $4.00. Up 100%, $2.00 more than 2025 through Dec 28.',
      },
    ])(
      'with the RPM switch $switched its total, change, bars and spoken description count the same revenue',
      ({ switched, total, change, bars, spoken }) => {
        const image = rpmIn(
          [
            totals(200, { revenue: earned(1000, 700, 100) }),
            totals(100, { revenue: earned(400, 160, 40) }),
          ],
          { adsAndPremiumOnly: switched === 'on' },
        )
        expect(image.metrics).toMatchObject([
          { label: 'RPM', total, change: { text: change }, chart: { kind: 'bars' } },
        ])
        expect(image.metrics[0]?.rows.map(({ bar }) => bar?.width)).toEqual(bars)
        expect(image.description).toBe(`Sample channel, 2026 through Dec 28. ${spoken}`)
      },
    )

    test('an earlier year with no engaged views has an en dash, no bar and no part in the change', () => {
      const [drawn] = rpmIn([
        totals(200, { revenue: dollars(1000) }),
        totals(0, { revenue: dollars(3) }),
        totals(100, { revenue: dollars(200) }),
      ]).metrics
      expect(drawn?.change?.text).toBe('–')
      expect(drawn?.rows.map(({ number, bar }) => [number, bar?.width ?? null])).toEqual([
        ['$5.00', 100],
        ['–', null],
        ['$2.00', 40],
      ])
    })

    test('a year below zero puts it on a number line, which a year with none leaves as it is', () => {
      const image = rpmIn([
        totals(100, { revenue: dollars(300) }),
        totals(100, { revenue: dollars(-100) }),
        totals(0, { revenue: dollars(3) }),
      ])
      expect(image.metrics[0]?.chart).toEqual({ kind: 'line', low: -1, high: 3 })
      expect(image.description).toContain(
        'RPM $3.00. $4.00 more than 2025 through Dec 28, which was below zero.',
      )
    })

    test("an earlier year's number is whole from 1,000 on, as revenue's is", () => {
      const years = [43_215.5, 37_902.6, 999.99, -1234.56].map((estimatedRevenue) =>
        totals(1, { revenue: { currency: 'UZS', estimatedRevenue } }),
      ) as [YearTotals, ...YearTotals[]]
      const [drawn] = rpmIn(years).metrics
      const shown = [drawn?.total, ...(drawn?.rows.slice(1).map(({ number }) => number) ?? [])]
      expect(shown.map((each) => each?.replace(/[\s\u2060]/g, ' '))).toEqual([
        'UZS 43,215.50',
        'UZS 37,903',
        'UZS 999.99',
        '-UZS 1,235',
      ])
    })
  })

  test('a refused year before says so in its row and its change, as the page does', () => {
    const report = answer(running, 2026, [totals(12), { refusal: 'google_failed' }, totals(6)])
    expect(yearImageOf(report, 'Sample channel', ['engagedViews'], 'en-US').metrics).toMatchObject([
      {
        change: { text: 'Unavailable' },
        rows: [{ value: '12,000' }, { value: 'Unavailable', bar: null }, { value: '6,000' }],
      },
    ])
  })

  test('the small print names the years its bars reach, and only with Views picked', () => {
    const report = answer(running, 2026, fourYears)
    expect(yearImageOf(report, 'Sample channel', ['views', 'likes']).print).toBe(
      'YouTube changed how it counts views in 2025 and 2026.',
    )
    expect(yearImageOf(report, 'Sample channel', ['engagedViews', 'likes']).print).toBeNull()
    const older = (selected: number) =>
      yearImageOf(answer(whole, selected, fourYears), 'Sample channel', ['views']).print
    expect(older(2025)).toBe('YouTube changed how it counts views in 2025.')
    expect(older(2024)).toBeNull()
  })

  test('a screen reader hears the channel, the year, and each total with its change', () => {
    const report = answer(running, 2026, fourYears)
    const spokenIn = (locale: string) =>
      yearImageOf(report, 'Sample channel', ['engagedViews', 'estimatedRevenue'], locale)
        .description
    expect(spokenIn('en-US')).toBe(
      'Sample channel, 2026 through Dec 28. Engaged views 12,000. Down 20.0%, 3,000 fewer than 2025 through Dec 28. Estimated revenue $1,080.00. Down 20.0%, $270.00 less than 2025 through Dec 28.',
    )
    // German shortens December to "Dez.", which ends the sentence by itself.
    expect(spokenIn('de-DE')).not.toContain('..')
  })
})

describe('a picture that left the panel (stillstats#688)', () => {
  test('is a file named for its year, and for its size when it is a story', () => {
    expect(yearImageFileOf('2026', 'chat')).toBe('stillstats-2026.png')
    expect(yearImageFileOf('2025', 'story')).toBe('stillstats-2025-story.png')
  })

  test('sends its size and how many metrics it held, and nothing else', () => {
    const report = answer(running, 2026, fourYears)
    const image = yearImageOf(report, 'Sample channel', ['estimatedRevenue', 'engagedViews'])
    expect(yearImageEvent('copied', 'chat', image)).toEqual({
      name: 'year_report_image_copied',
      size: 'chat',
      metrics: 2,
    })
  })
})
