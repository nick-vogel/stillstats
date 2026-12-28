// Limits: these tests cover the cards' text, as pure functions. No test here renders the cards, so
// none shows the boxes, the smaller views line under the number, how the row wraps at 375 pixels
// wide, or that a long amount shrinks to fit its card and wraps only after the currency. Nick checks
// those at /app in a real browser.

import type { Layout } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import {
  averageViewDurationCardOf,
  ctrCardOf,
  engagedViewsCardOf,
  ratioLineOf,
  revenueCardOf,
  revenueReportedIn,
  subscribersCardOf,
  subscribersGainedCardOf,
  viewsCardOf,
  viewsLineOf,
  watchHoursCardOf,
} from './cards.ts'
import { everythingSaved, revenueOnlySaved } from './layout-seeds.ts'
import { metricSetOf } from './preferences.ts'

// stillstats#294: the Subscribers card toggles the net subscribers chart while it shows a total.
describe("the Subscribers card's chart", () => {
  test('is the net subscribers chart when the card shows a total, and none when it says "No data", as a card with a message never chooses a chart', () => {
    expect([subscribersCardOf(412, 'en-US'), subscribersCardOf(100_000_000, 'en-US')]).toEqual([
      {
        label: 'Subscribers',
        text: '412',
        ratio: { text: '588 to 1,000 subscribers', spoken: '588 to 1,000 subscribers' },
        chart: 'subscribers',
      },
      { label: 'Subscribers', text: '100M', chart: 'subscribers' },
    ])
    expect(subscribersCardOf(undefined, 'en-US')).toEqual({
      label: 'Subscribers',
      text: 'No data',
      message: true,
    })
  })
})

describe("the Subscribers card's line to the next threshold (stillstats#153)", () => {
  test.for([
    { total: 999, figure: '999', shown: '1 to 1,000 subscribers' },
    {
      total: 1_230,
      figure: '1.23K',
      shown: '~98.8K to a Silver plaque',
      spoken: 'about 98.8 thousand to a Silver plaque',
    },
    {
      total: 87_600,
      figure: '87.6K',
      shown: '~12.4K to a Silver plaque',
      spoken: 'about 12.4 thousand to a Silver plaque',
    },
    {
      total: 100_000,
      figure: '100K',
      shown: '~900K to a Gold plaque',
      spoken: 'about 900 thousand to a Gold plaque',
    },
    {
      total: 588_000,
      figure: '588K',
      shown: '~412K to a Gold plaque',
      spoken: 'about 412 thousand to a Gold plaque',
    },
    {
      total: 5_880_000,
      figure: '5.88M',
      shown: '~4.12M to a Diamond plaque',
      spoken: 'about 4.12 million to a Diamond plaque',
    },
    {
      total: 87_600_000,
      figure: '87.6M',
      shown: '~12.4M to a Red Diamond plaque',
      spoken: 'about 12.4 million to a Red Diamond plaque',
    },
  ])(
    'a subscriber total of $total reads "$shown" under the figure',
    ({ total, figure, shown, spoken = shown }) => {
      const { text, ratio } = subscribersCardOf(total, 'en-US')

      expect({ text, ratio }).toEqual({ text: figure, ratio: { text: shown, spoken } })
    },
  )

  test('under 1,000, the line groups its numbers as the locale does', () => {
    // fr-FR groups the thousands with a narrow no-break space.
    expect(subscribersCardOf(588, 'fr-FR').ratio?.text).toBe('412 to 1\u202f000 subscribers')
  })
})

describe('the views, subscribers gained and average view duration cards (stillstats#133)', () => {
  // The views card toggles the views chart (stillstats#293), the
  // subscribers gained card its own chart (stillstats#294), and the average view duration card its
  // own (stillstats#295).
  test("each shows YouTube's number in the locale's digits, and each has its own chart", () => {
    expect([
      viewsCardOf(34_000, 'en-US'),
      subscribersGainedCardOf(1250, 'de-DE'),
      averageViewDurationCardOf(131, 'en-US'),
    ]).toEqual([
      { label: 'Views', text: '34,000', chart: 'views' },
      { label: 'Subscribers gained', text: '1.250', chart: 'subscribersGained' },
      { label: 'Average view duration', text: '2:11', chart: 'averageViewDuration' },
    ])
  })

  test('the average view duration shows hours from an hour, and rounds to the second', () => {
    expect([
      averageViewDurationCardOf(3725, 'en-US').text,
      averageViewDurationCardOf(59.6, 'en-US').text,
      averageViewDurationCardOf(0, 'en-US').text,
    ]).toEqual(['1:02:05', '1:00', '0:00'])
  })
})

describe('the metric set a metric card puts its metric in (stillstats#133)', () => {
  const layoutOf = (...types: Layout['cards'][number]['type'][]): Layout => ({
    version: 1,
    cards: types.map((type) => ({ type, width: 4 })),
    audience: true,
    retention: true,
  })

  test('the engaged views card puts engaged views alone in the set', () => {
    expect([...metricSetOf({ layout: layoutOf('engagedViews') })]).toEqual(['engagedViews'])
  })

  test.each(['views', 'subscribersGained', 'averageViewDuration'] as const)(
    'the %s card puts its own metric alone in the set',
    (type) => {
      const set = metricSetOf({ layout: layoutOf('revenue', type) })
      expect([set.size, set.has('revenue'), set.has(type)]).toEqual([2, true, true])
    },
  )
})

describe('the engaged views card', () => {
  test('shows engaged views, with the views as a smaller line under them', () => {
    expect(engagedViewsCardOf({ engagedViews: 1200, views: 1234 }, 'en-US')).toEqual({
      label: 'Engaged views',
      text: '1,200',
      detail: '1,234 views',
      ratio: { text: 'Views are 1.0× engaged views', spoken: 'Views are 1.0 times engaged views' },
      chart: 'engagedViews',
    })
  })

  test('says how many times engaged views the views are, as a second smaller line', () => {
    expect(engagedViewsCardOf({ engagedViews: 1200, views: 1920 }, 'en-US').ratio).toEqual({
      text: 'Views are 1.6× engaged views',
      spoken: 'Views are 1.6 times engaged views',
    })
  })

  test('writes the multiple with one decimal place, a whole one too, rounded', () => {
    expect([
      ratioLineOf(2400, 1200, 'en-US')?.text,
      ratioLineOf(1500, 1200, 'en-US')?.text,
      ratioLineOf(34_000, 1200, 'en-US')?.text,
    ]).toEqual([
      'Views are 2.0× engaged views',
      'Views are 1.3× engaged views',
      'Views are 28.3× engaged views',
    ])
  })

  test("writes the multiple in the locale's digits", () => {
    expect(ratioLineOf(1920, 1200, 'de-DE')).toEqual({
      text: 'Views are 1,6× engaged views',
      spoken: 'Views are 1,6 times engaged views',
    })
    expect(ratioLineOf(1920, 1200, 'ar-EG')?.text).toBe(
      'Views are \u0661\u066b\u0666× engaged views',
    )
  })

  test('shows no ratio line at zero engaged views', () => {
    expect(ratioLineOf(34, 0, 'en-US')).toBeNull()
    expect(engagedViewsCardOf({ engagedViews: 0, views: 34 }, 'en-US')).toHaveProperty(
      'ratio',
      null,
    )
  })

  test('counts the views in the locale', () => {
    expect(viewsLineOf(1234, 'de-DE')).toBe('1.234 views')
  })

  test('says one view, and no views as 0 views', () => {
    expect([viewsLineOf(1, 'en-US'), viewsLineOf(0, 'en-US')]).toEqual(['1 view', '0 views'])
  })
})

describe('the watch hours card', () => {
  test('shows the minutes as hours with one decimal, and no smaller line', () => {
    expect(watchHoursCardOf(738, 'en-US')).toEqual({
      label: 'Watch hours',
      text: '12.3',
      chart: 'watchTime',
    })
  })
})

const revenue = {
  estimatedRevenue: 42.8,
  estimatedAdRevenue: 30.5,
  estimatedRedPartnerRevenue: 4.25,
  noFormatRevenue: 5.4,
  currency: 'USD',
} as const

describe('the estimated revenue card', () => {
  test('shows the revenue in USD, with RPM as the smaller line', () => {
    expect(revenueCardOf(revenue, 9365, true, 'en-US')).toEqual({
      label: 'Estimated revenue',
      text: '$42.80',
      detail: 'RPM: $4.57',
      chart: 'revenue',
      detailChart: 'rpm',
    })
  })

  test("shows the revenue and its RPM in the answer's currency, as the locale writes it", () => {
    expect(revenueCardOf({ ...revenue, currency: 'EUR' }, 9365, true, 'de-DE')).toEqual({
      label: 'Estimated revenue',
      text: '42,80 €',
      detail: 'RPM: 4,57\u00a0€',
      chart: 'revenue',
      detailChart: 'rpm',
    })
  })

  // creator-analytics#357: $30.50 from ads and $4.25 from YouTube Premium, $34.75 over 9,365
  // engaged views, against $42.80 in all.
  test('with the RPM switch on, its RPM line counts only ads and YouTube Premium', () => {
    const on = revenueCardOf(revenue, 9365, true, 'en-US', { adsAndPremiumOnly: true })
    const off = revenueCardOf(revenue, 9365, true, 'en-US', { adsAndPremiumOnly: false })

    expect(on).toEqual({
      label: 'Estimated revenue',
      text: '$42.80',
      detail: 'RPM: $3.71',
      chart: 'revenue',
      detailChart: 'rpm',
    })
    expect(off.detail).toBe('RPM: $4.57')
  })

  test('with the RPM switch on and no ads or YouTube Premium revenue, its RPM line reads $0.00', () => {
    const otherSourcesOnly = { ...revenue, estimatedAdRevenue: 0, estimatedRedPartnerRevenue: 0 }

    expect(
      revenueCardOf(otherSourcesOnly, 9365, true, 'en-US', { adsAndPremiumOnly: true }),
    ).toMatchObject({ detail: 'RPM: $0.00', detailChart: 'rpm' })
  })

  test('with the RPM switch on, shows no RPM line when there are no engaged views', () => {
    expect(revenueCardOf(revenue, 0, true, 'en-US', { adsAndPremiumOnly: true })).toEqual({
      label: 'Estimated revenue',
      text: '$42.80',
      chart: 'revenue',
    })
  })

  test('shows no RPM line when there are no engaged views', () => {
    expect(revenueCardOf(revenue, 0, true, 'en-US')).toEqual({
      label: 'Estimated revenue',
      text: '$42.80',
      chart: 'revenue',
    })
  })

  test('without revenue consent, says so with a button that gives it', () => {
    expect(revenueCardOf({ refusal: 'consent_missing' }, 9365, false, 'en-US')).toEqual({
      label: 'Estimated revenue',
      text: 'Revenue needs your consent.',
      message: true,
      consentButton: 'Give revenue consent',
    })
  })

  test('when YouTube reports no revenue over the date range, says so in place of $0.00', () => {
    const noRevenue = { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0 }

    expect(revenueCardOf(noRevenue, 9365, false, 'en-US')).toEqual({
      label: 'Estimated revenue',
      text: 'YouTube reports no revenue for this date range. That can happen when no revenue was earned during the date range, or when the channel is not in the YouTube Partner Program.',
      message: true,
    })
  })

  test('a long amount may break after the currency code, never inside the amount', () => {
    const text = revenueCardOf(
      { ...revenue, estimatedRevenue: 62_193_167.99, currency: 'UZS' },
      9365,
      true,
      'en-US',
    ).text

    expect(text).toBe('UZS 62,193,167.99')
  })

  test('the amount keeps the no-break space the locale groups its digits with', () => {
    expect(
      revenueCardOf({ ...revenue, estimatedRevenue: 1234.5, currency: 'EUR' }, 0, true, 'fr-FR')
        .text,
    ).toBe('1\u202f234,50 €')
  })

  test('for a channel outside the YouTube Partner Program, says YouTube reports no revenue for it', () => {
    expect(revenueCardOf({ refusal: 'not_monetized' }, 9365, false, 'en-US')).toEqual({
      label: 'Estimated revenue',
      text: 'This channel is not in the YouTube Partner Program, so YouTube reports no revenue for it.',
      message: true,
    })
  })
})

describe('the estimated revenue card in each view (stillstats#102)', () => {
  test('in Revenue only, the card with a number has no RPM line, so nothing chooses the RPM chart, where Everything keeps it', () => {
    const withRpm = {
      label: 'Estimated revenue',
      text: '$42.80',
      detail: 'RPM: $4.57',
      chart: 'revenue',
      detailChart: 'rpm',
    }

    expect(
      revenueCardOf(revenue, 9365, true, 'en-US', { metrics: metricSetOf(revenueOnlySaved) }),
    ).toEqual({
      label: 'Estimated revenue',
      text: '$42.80',
      chart: 'revenue',
    })
    expect(
      revenueCardOf(revenue, 9365, true, 'en-US', { metrics: metricSetOf(everythingSaved) }),
    ).toEqual(withRpm)
    expect(revenueCardOf(revenue, 9365, true, 'en-US')).toEqual(withRpm)
  })

  test.each([
    ['revenue consent is missing', { refusal: 'consent_missing' }, false],
    ['the channel is not monetized', { refusal: 'not_monetized' }, false],
    ['YouTube reports no revenue', { ...revenue, estimatedRevenue: 0 }, false],
  ] as const)(
    'when %s, the card is its message in both views, while the card with a number loses its RPM line in Revenue only',
    (_, answer, reported) => {
      expect(
        revenueCardOf(answer, 9365, reported, 'en-US', {
          metrics: metricSetOf(revenueOnlySaved),
        }),
      ).toEqual(
        revenueCardOf(answer, 9365, reported, 'en-US', {
          metrics: metricSetOf(everythingSaved),
        }),
      )
      expect(
        revenueCardOf(answer, 9365, reported, 'en-US', {
          metrics: metricSetOf(revenueOnlySaved),
        }),
      ).toMatchObject({
        message: true,
      })
    },
  )
})

describe('whether YouTube reported revenue over the days', () => {
  test('an empty day list reports no revenue', () => {
    expect(revenueReportedIn([])).toBe(false)
  })
})

describe('the CTR card', () => {
  test('with no impressions over the range, says so in place of a rate', () => {
    const history = { impressions: 0, ctr: null, firstDay: '2026-10-01', newestDay: '2026-10-04' }

    expect(ctrCardOf(history, null, 'en-US')).toEqual({
      label: 'Impressions click-through rate',
      text: 'No impressions in this range',
      message: true,
    })
  })

  test('with no impressions over a range that starts before the history, keeps the partial label the impressions card carries', () => {
    const history = { impressions: 0, ctr: null, firstDay: '2026-10-03', newestDay: '2026-10-04' }

    expect(ctrCardOf(history, '2 of 4 days', 'en-US')).toMatchObject({
      text: 'No impressions in this range',
      detail: '2 of 4 days',
    })
  })
})
