// Limits: these tests cover the stacked charts' days and scales, their hover cards' text, the charts
// the days draw, the chart a small screen falls back to and the event a card's choice sends, as
// pure functions. The lines TanStack Charts draws, one x per day on every chart, are tested in
// metric-plot.test.ts. No test here draws a chart or renders the stack, so none shows the four
// charts over one another, one pointer moving the card on all four, the cards as choosers, or where
// the breakpoint falls on a real screen. The browser walk (apps/site/test/screenshot/browser-walk.ts,
// `pnpm test:browser`) drives the stacked charts in Chrome; Nick checks their look at /app.

import {
  builtInLayouts,
  type ChannelDay,
  type LayoutCard,
  type RevenueCurrency,
  type VideoDay,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { revenueCardOf } from './cards.ts'
import { dayCtrOf } from './history.ts'
import { everythingSaved, revenueOnlySaved } from './layout-seeds.ts'
import {
  averageViewDurationHoverOf,
  chartChoiceToggledOf,
  chartFallbackOf,
  chartGroupingsExpectedOf,
  chartHeadingOf,
  chartHeadingsOf,
  chartMetricChangedEvent,
  chartOrderOf,
  chartShownOf,
  chartsDrawnOf,
  chartsExpectedOf,
  chartsHeldOf,
  chartsShownOf,
  chartToggledEvent,
  ctrHoverOf,
  dayRpmOf,
  engagedViewsHoverOf,
  impressionsHoverOf,
  metricChartsOf,
  netSubscribersHoverOf,
  revenueHoverOf,
  rpmHoverOf,
  scaleLabelsOf,
  subscribersGainedHoverOf,
  viewsHoverOf,
  watchHoursHoverOf,
  withNetSubscribersOf,
} from './metric-charts.ts'
import { metricSetOf } from './preferences.ts'
import { detailCharts } from './video-detail.ts'

function day(date: string, engagedViews: number, views: number, minutes: number): VideoDay {
  return { day: date, engagedViews, views, estimatedMinutesWatched: minutes }
}

function earned(
  date: string,
  engagedViews: number,
  views: number,
  minutes: number,
  revenue: number,
): ChannelDay {
  return {
    ...day(date, engagedViews, views, minutes),
    estimatedRevenue: revenue,
    estimatedAdRevenue: revenue / 2,
    estimatedRedPartnerRevenue: 0,
  }
}

const days = [
  earned('2026-09-01', 10, 20, 60, 2),
  earned('2026-09-02', 0, 0, 0, 0),
  earned('2026-09-03', 30, 40, 240, 1),
]

describe('the days of the stacked charts', () => {
  test.each([
    ['one day', days.slice(0, 1)],
    ['two days', days.slice(0, 2)],
    ['many days', days],
  ])('with %s, every chart reads one point per day', (_count, drawn) => {
    const charts = metricChartsOf(drawn, 'daily')

    expect(charts?.points.map(({ day }) => day.day)).toEqual(drawn.map(({ day }) => day))
  })

  test('is absent with no day', () => {
    expect(metricChartsOf([], 'daily')).toBeNull()
  })
})

describe('the stacked charts in each mode', () => {
  test('daily, each chart reads its own number on its own scale', () => {
    expect(metricChartsOf(days, 'daily')).toEqual({
      points: [{ day: days[0] }, { day: days[1] }, { day: days[2] }],
      engagedViews: { top: 40 },
      engagedViewsOnly: { top: 30 },
      views: { top: 40 },
      subscribersGained: null,
      subscribers: null,
      averageViewDuration: null,
      watchTime: { top: 240 },
      revenue: { top: 2 },
      rpm: { top: 200 },
      impressions: null,
      ctr: null,
    })
  })

  test('as a running total, every chart reads the running total, and the points carry it', () => {
    const charts = metricChartsOf(days, 'aggregate')

    expect([charts?.engagedViews, charts?.watchTime, charts?.revenue, charts?.rpm]).toEqual([
      { top: 60 },
      { top: 300 },
      { top: 3 },
      { top: 200 },
    ])
    expect(charts?.points.map(({ day }) => day.estimatedMinutesWatched)).toEqual([60, 60, 300])
  })

  test('with only zeros, every top is zero', () => {
    const charts = metricChartsOf(
      [earned('2026-09-01', 0, 0, 0, 0), earned('2026-09-02', 0, 0, 0, 0)],
      'daily',
    )

    expect([charts?.engagedViews, charts?.watchTime, charts?.revenue, charts?.rpm]).toEqual([
      { top: 0 },
      { top: 0 },
      { top: 0 },
      { top: 0 },
    ])
  })
})

// stillstats#293: the views chart, and the summary's engaged views chart without its views line,
// each on its own scale.
describe('the views chart and the engaged views line alone', () => {
  const viewed = [day('2026-09-01', 600, 700, 0), day('2026-09-02', 600, 800, 0)]

  test('daily, the views scale to the highest day of views, and engaged views alone to theirs', () => {
    const charts = metricChartsOf(viewed, 'daily')

    expect([charts?.views, charts?.engagedViewsOnly, charts?.engagedViews]).toEqual([
      { top: 800 },
      { top: 600 },
      { top: 800 },
    ])
  })

  test('as a running total, each scales to its sum over the days', () => {
    const charts = metricChartsOf(viewed, 'aggregate')

    expect([charts?.views, charts?.engagedViewsOnly]).toEqual([{ top: 1500 }, { top: 1200 }])
  })
})

describe('the revenue chart', () => {
  test('with a day below zero, its scale runs from the lowest day up, so the line stays inside the plot', () => {
    const charts = metricChartsOf(
      [earned('2026-09-01', 1, 1, 1, 3), earned('2026-09-02', 1, 1, 1, -1.2)],
      'daily',
    )

    expect(charts?.revenue).toEqual({ top: 3, bottom: -1.2 })
  })

  test('with every day below zero, its scale runs from the lowest day up to zero, so zero stays its top', () => {
    const charts = metricChartsOf(
      [earned('2026-09-01', 1, 1, 1, -2), earned('2026-09-02', 1, 1, 1, -1)],
      'daily',
    )

    expect(charts?.revenue).toEqual({ top: 0, bottom: -2 })
  })

  test('with no day below zero, its scale runs from zero, and carries no bottom', () => {
    const charts = metricChartsOf(
      [earned('2026-09-01', 1, 1, 1, 2), earned('2026-09-02', 1, 1, 1, 1)],
      'daily',
    )

    expect(charts?.revenue).toEqual({ top: 2 })
  })

  test('is absent when the days carry no revenue: no consent, or not monetized', () => {
    const charts = metricChartsOf([day('2026-09-01', 1, 2, 3), day('2026-09-02', 4, 5, 6)], 'daily')

    expect(charts?.revenue).toBeNull()
    expect(charts?.watchTime.top).toBe(6)
  })
})

describe('the RPM chart', () => {
  // RPM is each day's estimated revenue over its engaged views, times 1,000 (#244's rule).
  test("daily, each point is that day's RPM, and a day with zero engaged views has no point", () => {
    const charts = metricChartsOf(days, 'daily')

    expect(charts?.points.map(({ day }) => dayRpmOf(day))).toEqual([200, null, 1000 / 30])
  })

  // The days sum to 3 in revenue over 40 engaged views: an RPM to date of 75. A running sum of the
  // daily RPMs would end at 233.33.
  test('as a running total, each point is the RPM to date, never a running sum of daily RPM', () => {
    const charts = metricChartsOf(days, 'aggregate')

    expect(charts?.points.map(({ day }) => dayRpmOf(day))).toEqual([200, 200, 75])
  })

  test('as a running total, there is no point before the first engaged view', () => {
    const late = [earned('2026-09-01', 0, 4, 0, 0), ...days]

    expect(metricChartsOf(late, 'aggregate')?.points.map(({ day }) => dayRpmOf(day))).toEqual([
      null,
      200,
      200,
      75,
    ])
  })

  test("as a running total, its last point equals the revenue card's RPM when the days add up to the totals", () => {
    const last = metricChartsOf(days, 'aggregate')?.points.at(-1)
    if (!last) throw new Error('no last point')
    const card = revenueCardOf(
      {
        estimatedRevenue: 3,
        estimatedAdRevenue: 1.5,
        estimatedRedPartnerRevenue: 0,
        currency: 'USD',
      },
      40,
      true,
      'en-US',
    )

    expect(card.detail).toBe('RPM: $75.00')
    expect(`RPM: ${rpmHoverOf(last.day, 'USD', 'en-US').values[0]?.value}`).toBe(card.detail)
  })

  test('its scale runs from zero up to the highest RPM, over the days that have one', () => {
    expect(metricChartsOf(days, 'daily')?.rpm).toEqual({ top: 200 })
  })

  test('with a day below zero after a refund, its scale runs from the lowest RPM up', () => {
    const refunded = [earned('2026-09-01', 10, 10, 0, 3), earned('2026-09-02', 20, 20, 0, -1)]

    expect(metricChartsOf(refunded, 'daily')?.rpm).toEqual({ top: 300, bottom: -50 })
  })

  test('with no day carrying an RPM, its scale is zero', () => {
    const unseen = [earned('2026-09-01', 0, 3, 0, 0), earned('2026-09-02', 0, 1, 0, 0)]

    expect(metricChartsOf(unseen, 'daily')?.rpm).toEqual({ top: 0 })
  })

  test('is absent when the days carry no revenue, as the revenue chart is', () => {
    const charts = metricChartsOf([day('2026-09-01', 1, 2, 3), day('2026-09-02', 4, 5, 6)], 'daily')

    expect(charts?.rpm).toBeNull()
  })

  test('a day without revenue has no RPM', () => {
    expect(dayRpmOf(day('2026-09-01', 10, 20, 30))).toBeNull()
  })
})

// creator-analytics#357: with the RPM switch on, RPM counts only ads and YouTube Premium, over the
// same days and engaged views as with it off.
describe('the RPM chart with the RPM switch on', () => {
  function sourced(
    date: string,
    engagedViews: number,
    estimatedRevenue: number,
    estimatedAdRevenue: number,
    estimatedRedPartnerRevenue: number,
  ): ChannelDay {
    return {
      ...day(date, engagedViews, engagedViews, 0),
      estimatedRevenue,
      estimatedAdRevenue,
      estimatedRedPartnerRevenue,
    }
  }

  // Ads plus YouTube Premium: $8 of $20, $2 of $2 and $12 of $18.
  const sourcedDays = [
    sourced('2026-09-01', 1000, 20, 5, 3),
    sourced('2026-09-02', 0, 2, 1, 1),
    sourced('2026-09-03', 1000, 18, 10, 2),
  ]
  const on = { adsAndPremiumOnly: true }
  const off = { adsAndPremiumOnly: false }
  const rpmsOf = (mode: 'daily' | 'aggregate', options: { adsAndPremiumOnly: boolean }) =>
    metricChartsOf(sourcedDays, mode, options)?.points.map(({ day }) =>
      dayRpmOf(day, options.adsAndPremiumOnly),
    )

  test("daily, each point is that day's ads and YouTube Premium RPM, and zero engaged views have no point", () => {
    expect(rpmsOf('daily', on)).toEqual([8, null, 12])
    expect(rpmsOf('daily', off)).toEqual([20, null, 18])
  })

  // $22 of ads and YouTube Premium to date over 2,000 engaged views, against $40 in all.
  test('as a running total, each point is the ads and YouTube Premium RPM to date', () => {
    expect(rpmsOf('aggregate', on)).toEqual([8, 10, 11])
    expect(rpmsOf('aggregate', off)).toEqual([20, 22, 20])
  })

  test("as a running total, its last point equals the revenue card's RPM with the switch on", () => {
    const last = metricChartsOf(sourcedDays, 'aggregate', on)?.points.at(-1)
    if (!last) throw new Error('no last point')
    const total = {
      estimatedRevenue: 40,
      estimatedAdRevenue: 16,
      estimatedRedPartnerRevenue: 6,
      currency: 'USD',
    } as const
    const card = revenueCardOf(total, 2000, true, 'en-US', on)

    expect(card.detail).toBe('RPM: $11.00')
    expect(`RPM: ${rpmHoverOf(last.day, 'USD', 'en-US', on).values[0]?.value}`).toBe(card.detail)
  })

  test('its scale runs from zero up to the highest ads and YouTube Premium RPM', () => {
    expect(metricChartsOf(sourcedDays, 'daily', on)?.rpm).toEqual({ top: 12 })
    expect(metricChartsOf(sourcedDays, 'daily', off)?.rpm).toEqual({ top: 20 })
  })

  test("its hover card shows the day's ads and YouTube Premium RPM, and no value at zero engaged views", () => {
    const [first, second] = sourcedDays
    if (!first || !second) throw new Error('no days')

    expect(rpmHoverOf(first, 'USD', 'en-US', on).values).toEqual([{ label: 'RPM', value: '$8.00' }])
    expect(rpmHoverOf(first, 'USD', 'en-US', off).values).toEqual([
      { label: 'RPM', value: '$20.00' },
    ])
    expect(rpmHoverOf(second, 'USD', 'en-US', on).values).toEqual([{ label: 'RPM', value: '' }])
  })
})

describe("the charts' scale labels", () => {
  function labelsOf(
    days: (VideoDay | ChannelDay)[],
    currency: RevenueCurrency | undefined,
    locale: string,
  ) {
    const charts = metricChartsOf(days, 'daily')
    if (!charts) throw new Error('The days draw no chart.')
    return scaleLabelsOf(charts, currency, locale)
  }

  // 74,070 minutes is 1,234.5 watch hours. $12,345 over 12,345,678 engaged views is an RPM of
  // $0.99995, which rounds to $1.
  const large = [
    earned('2026-09-01', 12_345_678, 1_000, 74_070, 12_345),
    earned('2026-09-02', 1, 1, 0, 0),
  ]

  test('are compact at the top, with the revenue in its currency, and zero at the bottom', () => {
    expect(labelsOf(large, 'USD', 'en-US')).toEqual({
      engagedViews: { top: '12M', bottom: '0' },
      engagedViewsOnly: { top: '12M', bottom: '0' },
      views: { top: '1K', bottom: '0' },
      subscribersGained: null,
      subscribers: null,
      averageViewDuration: null,
      watchTime: { top: '1.2K', bottom: '0' },
      revenue: { top: '$12K', bottom: '0' },
      rpm: { top: '$1', bottom: '0' },
      impressions: null,
      ctr: null,
    })
  })

  test('are compact as another locale writes them', () => {
    expect(labelsOf(large, 'EUR', 'fr-FR')).toEqual({
      engagedViews: { top: '12\u00a0M', bottom: '0' },
      engagedViewsOnly: { top: '12\u00a0M', bottom: '0' },
      views: { top: '1\u00a0k', bottom: '0' },
      subscribersGained: null,
      subscribers: null,
      averageViewDuration: null,
      watchTime: { top: '1,2\u00a0k', bottom: '0' },
      revenue: { top: '12\u00a0k\u00a0€', bottom: '0' },
      rpm: { top: '1\u00a0€', bottom: '0' },
      impressions: null,
      ctr: null,
    })
  })

  test.each([
    ['ar-EG', '٠'],
    ['hi-IN-u-nu-deva', '०'],
  ])('write the zero at the bottom in the digits %s writes', (locale, zero) => {
    const labels = labelsOf(large, 'USD', locale)

    expect(labels.engagedViews.top).not.toMatch(/[0-9]/)
    expect([labels.engagedViews.bottom, labels.watchTime.bottom, labels.revenue?.bottom]).toEqual([
      zero,
      zero,
      zero,
    ])
  })

  test("show the revenue chart's lowest day below zero at its bottom, compact", () => {
    const refunded = [earned('2026-09-01', 1, 1, 0, 12_345), earned('2026-09-02', 1, 1, 0, -2_500)]

    expect(labelsOf(refunded, 'USD', 'en-US').revenue).toEqual({
      top: '$12K',
      bottom: '-$2.5K',
    })
  })

  test("show the RPM chart's lowest day below zero at its bottom, compact in the currency", () => {
    const refunded = [earned('2026-09-01', 10, 1, 0, 30), earned('2026-09-02', 100, 1, 0, -150)]

    expect(labelsOf(refunded, 'USD', 'en-US').rpm).toEqual({ top: '$3K', bottom: '-$1.5K' })
  })

  test('show the impressions compact and the CTR as a percentage, each from zero', () => {
    const held = [{ ...day('2026-09-01', 1, 1, 0), impressions: 12_345, ctr: 0.0625 }]

    expect([
      labelsOf(held, 'USD', 'en-US').impressions,
      labelsOf(held, 'USD', 'en-US').ctr,
    ]).toEqual([
      { top: '12K', bottom: '0' },
      { top: '6.3%', bottom: '0.0%' },
    ])
  })

  test('have no revenue chart without revenue on the days or without a currency', () => {
    const plain = [day('2026-09-01', 1, 1, 0)]

    expect(labelsOf(plain, 'USD', 'en-US').revenue).toBeNull()
    expect(labelsOf(large, undefined, 'en-US').revenue).toBeNull()
    expect(labelsOf(plain, 'USD', 'en-US').rpm).toBeNull()
    expect(labelsOf(large, undefined, 'en-US').rpm).toBeNull()
  })
})

describe("the watch hours, revenue and RPM charts' hover cards", () => {
  test('on a calendar day, the watch hours card shows the date and its watch hours', () => {
    expect(watchHoursHoverOf(day('2026-09-30', 0, 0, 1068), 'en-US')).toEqual({
      title: 'Sep 30, 2026',
      values: [{ label: 'Watch hours', value: '17.8' }],
    })
  })

  test('on a calendar day, the revenue card shows the date and its estimated revenue', () => {
    expect(revenueHoverOf(earned('2026-09-30', 0, 0, 0, 1.42), 'USD', 'en-US')).toEqual({
      title: 'Sep 30, 2026',
      values: [{ label: 'Estimated revenue', value: '$1.42' }],
    })
  })

  test("the revenue card shows the day's revenue in the answer's currency, as the locale writes it", () => {
    expect(revenueHoverOf(earned('2026-09-30', 0, 0, 0, 1.42), 'EUR', 'de-DE').values).toEqual([
      { label: 'Estimated revenue', value: '1,42\u00a0€' },
    ])
  })

  test("on a calendar day, the RPM card shows the date and that day's RPM in the answer's currency", () => {
    expect(rpmHoverOf(earned('2026-09-30', 400, 0, 0, 1.83), 'USD', 'en-US')).toEqual({
      title: 'Sep 30, 2026',
      values: [{ label: 'RPM', value: '$4.58' }],
    })
    expect(rpmHoverOf(earned('2026-09-30', 400, 0, 0, 1.83), 'EUR', 'de-DE').values).toEqual([
      { label: 'RPM', value: '4,58\u00a0€' },
    ])
  })

  test('on a day with zero engaged views, the RPM card shows no value, as the empty cell does', () => {
    expect(rpmHoverOf(earned('2026-09-30', 0, 3, 0, 0), 'USD', 'en-US')).toEqual({
      title: 'Sep 30, 2026',
      values: [{ label: 'RPM', value: '' }],
    })
  })

  test('in a window after publish, the watch hours card shows the day after publish', () => {
    expect(
      watchHoursHoverOf({ ...day('2026-09-03', 0, 0, 60), dayAfterPublish: 3 }, 'en-US').title,
    ).toBe('Day 3')
  })

  test("as a running total, each card reads its chart's point, the sum up to that day", () => {
    const [, second] = metricChartsOf(days, 'aggregate')?.points ?? []
    if (!second) throw new Error('no second point')

    expect(watchHoursHoverOf(second.day, 'en-US').values).toEqual([
      { label: 'Watch hours', value: '1.0' },
    ])
    expect(revenueHoverOf(second.day, 'USD', 'en-US').values).toEqual([
      { label: 'Estimated revenue', value: '$2.00' },
    ])
    expect(rpmHoverOf(second.day, 'USD', 'en-US').values).toEqual([
      { label: 'RPM', value: '$200.00' },
    ])
  })
})

// stillstats#293: the views chart's hover card, and the summary's engaged views chart's without
// the views line.
describe("the views and engaged views alone charts' hover cards", () => {
  const viewed = [day('2026-09-01', 600, 700, 0), day('2026-09-02', 600, 800, 0)]

  test("on a calendar day, the views card shows the date and that day's views", () => {
    expect(viewsHoverOf(day('2026-09-01', 600, 700, 0), 'en-US')).toEqual({
      title: 'Sep 1, 2026',
      values: [{ label: 'Views', value: '700' }],
    })
  })

  test("on a calendar day, the engaged views alone card shows the day's engaged views and no views", () => {
    expect(engagedViewsHoverOf(day('2026-09-01', 600, 700, 0), 'en-US')).toEqual({
      title: 'Sep 1, 2026',
      values: [{ label: 'Engaged views', value: '600' }],
    })
  })

  test('as a running total, each reads the sum up to that day', () => {
    const [, second] = metricChartsOf(viewed, 'aggregate')?.points ?? []
    if (!second) throw new Error('no second point')

    expect([
      viewsHoverOf(second.day, 'en-US').values,
      engagedViewsHoverOf(second.day, 'en-US').values,
    ]).toEqual([[{ label: 'Views', value: '1,500' }], [{ label: 'Engaged views', value: '1,200' }]])
  })
})

describe('the charts the days draw, which are the cards that can choose one', () => {
  test('are all four, RPM after revenue, when the days carry revenue', () => {
    expect(chartsDrawnOf(days)).toEqual(['engagedViews', 'watchTime', 'revenue', 'rpm'])
  })

  test('leave out revenue and RPM when the days carry none', () => {
    expect(chartsDrawnOf([day('2026-09-01', 10, 20, 60)])).toEqual(['engagedViews', 'watchTime'])
  })

  test('are none with no day, even when the summary answered with revenue', () => {
    expect(chartsDrawnOf([])).toEqual([])
  })
})

// stillstats#293: the views chart draws on the channel summary with release_chart_toggles on alone.
describe("the charts the days draw on the channel summary's toggled stack (stillstats#293)", () => {
  const held = { impressions: 100, ctr: 0.1 }
  const everything = metricSetOf(everythingSaved)

  // Without the toggles, as on the stack with the flag off and a video's detail screen, none.
  test('add the views chart after RPM, with the toggles alone', () => {
    expect(chartsDrawnOf(days, everything, true)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
      'views',
    ])
    expect(chartsDrawnOf(days, everything)).toEqual(['engagedViews', 'watchTime', 'revenue', 'rpm'])
  })

  test('add the views chart before impressions and CTR', () => {
    expect(
      chartsDrawnOf(
        days.map((one) => ({ ...one, ...held })),
        everything,
        true,
      ),
    ).toEqual(['engagedViews', 'watchTime', 'revenue', 'rpm', 'views', 'impressions', 'ctr'])
  })

  test('draw the views chart only with the views in the metric set and a day', () => {
    expect(chartsDrawnOf(days, new Set(['views', 'watchTime'] as const), true)).toEqual([
      'watchTime',
      'views',
    ])
    expect(chartsDrawnOf(days, metricSetOf(revenueOnlySaved), true)).toEqual(['revenue'])
    expect(chartsDrawnOf(days, new Set(['engagedViews', 'watchTime'] as const), true)).toEqual([
      'engagedViews',
      'watchTime',
    ])
    expect(chartsDrawnOf([], everything, true)).toEqual([])
  })

  test('show a chosen views chart in its place in the fixed chart order', () => {
    const drawn = chartsDrawnOf(days, everything, true)

    expect(chartsShownOf(['ctr', 'views'], drawn)).toEqual(['views'])
    expect(chartsShownOf(['ctr', 'views', 'watchTime'], [...drawn, 'ctr'])).toEqual([
      'watchTime',
      'views',
      'ctr',
    ])
  })

  test('a press on views with nothing saved adds it to the default', () => {
    expect(chartChoiceToggledOf('views', undefined, chartsDrawnOf(days, everything, true))).toEqual(
      ['engagedViews', 'views'],
    )
  })
})

describe('the charts the days draw in each view (stillstats#102)', () => {
  const held = { impressions: 100, ctr: 0.1 }
  const revenueOnly = metricSetOf(revenueOnlySaved)
  const everything = metricSetOf(everythingSaved)

  test('a metric set of engaged views and revenue, without watch time, draws engaged views, revenue and RPM (stillstats#124)', () => {
    expect(chartsDrawnOf(days, new Set(['engagedViews', 'revenue'] as const))).toEqual([
      'engagedViews',
      'revenue',
      'rpm',
    ])
  })

  test('in Revenue only, are the revenue chart alone when the days carry revenue, where Everything draws every chart they carry', () => {
    expect(chartsDrawnOf(days, revenueOnly)).toEqual(['revenue'])
    expect(chartsDrawnOf(days, everything)).toEqual(['engagedViews', 'watchTime', 'revenue', 'rpm'])
  })

  test('in Revenue only, are the revenue chart alone when the days carry the stored history too', () => {
    expect(
      chartsDrawnOf(
        days.map((one) => ({ ...one, ...held })),
        revenueOnly,
      ),
    ).toEqual(['revenue'])
  })

  test('in Revenue only, are none when the days carry no revenue, as with no day', () => {
    expect(chartsDrawnOf([day('2026-09-01', 10, 20, 60)], revenueOnly)).toEqual([])
    expect(chartsDrawnOf([], revenueOnly)).toEqual([])
  })
})

describe('the impressions and CTR charts', () => {
  const held = (date: string, impressions: number, ctr: number | null): ChannelDay => ({
    ...day(date, 0, 0, 0),
    impressions,
    ctr,
  })
  const history = [
    day('2026-09-01', 10, 20, 60),
    held('2026-09-02', 100, 0.1),
    held('2026-09-03', 300, 0.02),
  ]

  test('daily, each scales to its highest day the history holds', () => {
    const charts = metricChartsOf(history, 'daily')

    expect([charts?.impressions, charts?.ctr]).toEqual([{ top: 300 }, { top: 0.1 }])
  })

  test('are absent when the days carry no stored history', () => {
    const charts = metricChartsOf([day('2026-09-01', 10, 20, 60)], 'daily')

    expect([charts?.impressions, charts?.ctr]).toEqual([null, null])
  })

  test('are drawn after the others when the days carry the stored history', () => {
    expect(chartsDrawnOf(history)).toEqual(['engagedViews', 'watchTime', 'impressions', 'ctr'])
  })

  test('show their numbers on the hover card, and the label alone on a day the history does not hold', () => {
    expect([
      impressionsHoverOf(history[1] as ChannelDay, 'en-US').values,
      ctrHoverOf(history[1] as ChannelDay, 'en-US').values,
      impressionsHoverOf(history[0] as ChannelDay, 'en-US').values,
    ]).toEqual([
      [{ label: 'Impressions', value: '100' }],
      [{ label: 'CTR', value: '10.0%' }],
      [{ label: 'Impressions', value: '' }],
    ])
  })
})

describe('the chart a screen too small to stack the charts shows', () => {
  test.each(['impressions', 'ctr'] as const)(
    'is engaged views when %s is chosen and the history charts do not show',
    (card) => {
      expect([chartShownOf(card, true, false), chartShownOf(card, false, true)]).toEqual([
        'engagedViews',
        card,
      ])
    },
  )

  test.each(['engagedViews', 'watchTime', 'revenue', 'rpm'] as const)(
    'is the chosen card %s when its chart shows',
    (card) => {
      expect(chartShownOf(card, true)).toBe(card)
    },
  )

  test('is engaged views when revenue is chosen and the revenue chart does not show', () => {
    expect(chartShownOf('revenue', false)).toBe('engagedViews')
  })

  test('is engaged views when RPM is chosen and the revenue chart does not show', () => {
    expect(chartShownOf('rpm', false)).toBe('engagedViews')
  })

  test('is watch hours when chosen and the revenue chart does not show', () => {
    expect(chartShownOf('watchTime', false)).toBe('watchTime')
  })
})

describe('the event a card choosing a chart sends', () => {
  test.each(['engagedViews', 'watchTime', 'revenue', 'rpm'] as const)(
    'choosing %s sends the metric only',
    (metric) => {
      expect(chartMetricChangedEvent(metric)).toEqual({ name: 'chart_metric_changed', metric })
    },
  )
})

// With release_chart_toggles on (stillstats#290), the cards toggle a stack of charts.
describe('the charts shown with the toggles (stillstats#290)', () => {
  const everyChart = ['engagedViews', 'watchTime', 'revenue', 'rpm', 'impressions', 'ctr'] as const
  const noRevenue = ['engagedViews', 'watchTime', 'impressions', 'ctr'] as const

  test("with no choice, are Everything's default, engaged views alone", () => {
    expect(chartsShownOf(undefined, everyChart)).toEqual(['engagedViews'])
  })

  test("with no choice, are Revenue only's default, the revenue chart alone", () => {
    expect(chartsShownOf(undefined, ['revenue'])).toEqual(['revenue'])
  })

  test('are the chosen charts in the fixed chart order, whatever the press order', () => {
    expect(chartsShownOf(['ctr', 'watchTime', 'engagedViews'], everyChart)).toEqual([
      'engagedViews',
      'watchTime',
      'ctr',
    ])
  })

  test('are the default when nothing chosen draws', () => {
    expect(chartsShownOf(['revenue'], noRevenue)).toEqual(['engagedViews'])
  })

  test('are the chosen charts that draw, leaving out the ones that do not', () => {
    expect(chartsShownOf(['revenue', 'watchTime'], noRevenue)).toEqual(['watchTime'])
  })

  // Every chart turned off is a choice of its own, the charts card's empty state (stillstats#291).
  test('are none for the empty set, every chart turned off, not the default', () => {
    expect(chartsShownOf([], everyChart)).toEqual([])
  })

  test('are none when nothing draws', () => {
    expect(chartsShownOf(['engagedViews'], [])).toEqual([])
    expect(chartsShownOf(undefined, [])).toEqual([])
  })
})

// stillstats#351: the default a screen shows in place of a choice it cannot draw is its fallback,
// whose toggles show pressed and unavailable.
describe('the fallback a screen shows in place of a choice it cannot draw (stillstats#351)', () => {
  const noRevenue = ['engagedViews', 'watchTime', 'impressions', 'ctr'] as const

  test("is Everything's default, engaged views, when nothing chosen draws", () => {
    expect(chartFallbackOf(['revenue'], noRevenue)).toBe('engagedViews')
  })

  test("is Revenue only's default, the revenue chart, when nothing chosen draws", () => {
    expect(chartFallbackOf(['engagedViews'], ['revenue'])).toBe('revenue')
  })

  test("is engaged views on a video's detail screen with only impressions and CTR chosen", () => {
    expect(
      chartFallbackOf(['impressions', 'ctr'], ['engagedViews', 'watchTime', 'revenue', 'rpm']),
    ).toBe('engagedViews')
  })

  test('is none with no choice, so the default stays a live toggle', () => {
    expect(chartFallbackOf(undefined, noRevenue)).toBeUndefined()
  })

  test('is none for the empty set, every chart turned off', () => {
    expect(chartFallbackOf([], noRevenue)).toBeUndefined()
  })

  test('is none when one chosen chart draws', () => {
    expect(chartFallbackOf(['revenue', 'watchTime'], noRevenue)).toBeUndefined()
  })

  test('is none when nothing draws', () => {
    expect(chartFallbackOf(['revenue'], [])).toBeUndefined()
  })
})

describe('the choice a press saves with the toggles (stillstats#290)', () => {
  const everyChart = ['engagedViews', 'watchTime', 'revenue', 'rpm', 'impressions', 'ctr'] as const
  const noRevenue = ['engagedViews', 'watchTime', 'impressions', 'ctr'] as const

  test('a press on watch hours with nothing saved adds it to the default', () => {
    expect(chartChoiceToggledOf('watchTime', undefined, everyChart)).toEqual([
      'engagedViews',
      'watchTime',
    ])
  })

  test('a second press on watch hours takes it out', () => {
    expect(chartChoiceToggledOf('watchTime', ['engagedViews', 'watchTime'], everyChart)).toEqual([
      'engagedViews',
    ])
  })

  test('a press on the only chart shown saves the empty set', () => {
    expect(chartChoiceToggledOf('engagedViews', undefined, everyChart)).toEqual([])
  })

  // stillstats#342: the default shown in place of the choice is not chosen, so it is not saved.
  test('a press that turns a chart on keeps a chosen chart this screen cannot draw, and leaves out the default shown in its place', () => {
    expect(chartChoiceToggledOf('watchTime', ['revenue'], noRevenue)).toEqual([
      'watchTime',
      'revenue',
    ])
  })

  test('a press on the default shown in place of a chart this screen cannot draw keeps that chart chosen', () => {
    expect(chartChoiceToggledOf('engagedViews', ['revenue'], noRevenue)).toEqual(['revenue'])
  })

  // stillstats#342: a press on a video's detail screen keeps the charts only the summary draws.
  test('a press that takes out the last chart shown keeps the chosen charts this screen cannot draw', () => {
    const detail = ['engagedViews', 'watchTime', 'revenue', 'rpm'] as const
    expect(
      chartChoiceToggledOf('engagedViews', ['engagedViews', 'impressions', 'ctr'], detail),
    ).toEqual(['impressions', 'ctr'])
  })

  test('a press with the empty set saved shows that chart alone', () => {
    expect(chartChoiceToggledOf('watchTime', [], everyChart)).toEqual(['watchTime'])
  })
})

describe('the event a chart toggle sends (stillstats#290)', () => {
  test.each([true, false])('a press sends the metric and on: %s', (on) => {
    expect(chartToggledEvent('watchTime', on)).toEqual({
      name: 'chart_toggled',
      metric: 'watchTime',
      on,
    })
  })
})

describe('the charts the placeholder holds places for with the toggles (stillstats#290)', () => {
  const everything = metricSetOf(everythingSaved)
  const revenueOnly = metricSetOf(revenueOnlySaved)

  test("with no choice, holds Everything's default, engaged views", () => {
    expect(chartsHeldOf(undefined, everything, true)).toEqual(['engagedViews'])
  })

  test("with no choice, holds Revenue only's default, revenue", () => {
    expect(chartsHeldOf(undefined, revenueOnly, true)).toEqual(['revenue'])
  })

  test('holds the revenue and CTR places of a saved choice, which the answer decides', () => {
    expect(chartsHeldOf(['engagedViews', 'revenue', 'ctr'], everything, true)).toEqual([
      'engagedViews',
      'revenue',
      'ctr',
    ])
  })

  test('holds only the chosen charts in the metric set', () => {
    expect(chartsHeldOf(['engagedViews', 'revenue'], revenueOnly, true)).toEqual(['revenue'])
  })

  test('on a channel without revenue consent, holds no revenue or RPM place, as none draws', () => {
    expect(chartsHeldOf(['engagedViews', 'revenue', 'rpm', 'ctr'], everything, false)).toEqual([
      'engagedViews',
      'ctr',
    ])
  })
})

// stillstats#291: the charts the page expects to draw before the answer lands, whose toggles the
// placeholder's row holds the places of.
describe('the charts expected before the answer lands with the toggles (stillstats#291)', () => {
  const everything = metricSetOf(everythingSaved)
  const revenueOnly = metricSetOf(revenueOnlySaved)

  test('in Everything with revenue consent, are the nine, in the fixed chart order, and net subscribers last with the Subscribers card in the layout', () => {
    expect(chartsExpectedOf(everything, true)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'impressions',
      'ctr',
    ])
    expect(chartsExpectedOf(everything, true, undefined, true).at(-1)).toBe('subscribers')
  })

  test('in Everything without revenue consent, leave out revenue and RPM', () => {
    expect(chartsExpectedOf(everything, false)).toEqual([
      'engagedViews',
      'watchTime',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'impressions',
      'ctr',
    ])
  })

  test('in Revenue only without revenue consent, are none', () => {
    expect(chartsExpectedOf(revenueOnly, false)).toEqual([])
  })

  test("on a video's detail screen, are its own charts alone", () => {
    expect(chartsExpectedOf(everything, true, detailCharts)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
    ])
  })

  // A video's detail screen never draws the views chart, so there it holds the default's place.
  test("the placeholder holds a saved views chart's place on the summary alone (stillstats#293)", () => {
    expect(chartsHeldOf(['views'], everything, true)).toEqual(['views'])
    expect(chartsHeldOf(['views'], everything, true, detailCharts)).toEqual(['engagedViews'])
  })

  test('the placeholder holds no chart for the saved empty set', () => {
    expect(chartsHeldOf([], everything, true)).toEqual([])
  })
})

// stillstats#357: the placeholder knows the grouping in force, so it expects the average view
// duration chart, which draws by day alone (stillstats#295), only under Day.
describe('the charts expected before the answer lands under a grouping (stillstats#357)', () => {
  const everything = metricSetOf(everythingSaved)

  test.each(['week', 'month', 'quarter'] as const)(
    'grouped by %s, leave out the average view duration chart',
    (grouping) => {
      expect(chartsExpectedOf(everything, true, undefined, false, grouping)).toEqual([
        'engagedViews',
        'watchTime',
        'revenue',
        'rpm',
        'views',
        'subscribersGained',
        'impressions',
        'ctr',
      ])
    },
  )

  test('grouped by week, the placeholder holds no place for a chosen average view duration chart, and by day, the default, it does', () => {
    expect(
      chartsHeldOf(
        ['engagedViews', 'averageViewDuration'],
        everything,
        true,
        undefined,
        false,
        'week',
      ),
    ).toEqual(['engagedViews'])
    expect(
      chartsHeldOf(
        ['engagedViews', 'averageViewDuration'],
        everything,
        true,
        undefined,
        false,
        'day',
      ),
    ).toEqual(['engagedViews', 'averageViewDuration'])
    expect(chartsHeldOf(['engagedViews', 'averageViewDuration'], everything, true)).toEqual([
      'engagedViews',
      'averageViewDuration',
    ])
  })

  test("grouped by week, a choice of the average view duration chart alone holds Everything's default, engaged views", () => {
    expect(
      chartsHeldOf(['averageViewDuration'], everything, true, undefined, false, 'week'),
    ).toEqual(['engagedViews'])
  })
})

// stillstats#357: the groupings the placeholder expects the charts to offer, from the window's day
// count, as the landed charts offer them from the days (`chartGroupingsOfferedOf`).
describe('the groupings expected before the answer lands (stillstats#357)', () => {
  const everything = metricSetOf(everythingSaved)

  test.each([
    [13, ['day']],
    [14, ['day', 'week']],
    [28, ['day', 'week']],
    [90, ['day', 'week', 'month']],
    [365, ['day', 'week', 'month', 'quarter']],
  ] as const)('over %i days, are %j', (dayCount, groupings) => {
    expect(chartGroupingsExpectedOf(dayCount, everything, true)).toEqual(groupings)
  })

  test('over Lifetime, whose days come with the answer, are all four', () => {
    expect(chartGroupingsExpectedOf(null, everything, true)).toEqual([
      'day',
      'week',
      'month',
      'quarter',
    ])
  })

  test('with the average view duration chart alone in the set, are Day alone, so no grouping empties the charts card', () => {
    expect(chartGroupingsExpectedOf(365, new Set(['averageViewDuration'] as const), true)).toEqual([
      'day',
    ])
  })
})

describe("the charts a video's detail screen's placeholder holds places for with the toggles (stillstats#292)", () => {
  const everything = metricSetOf(everythingSaved)

  test('holds the chosen charts the screen draws, and no impressions place', () => {
    expect(
      chartsHeldOf(['watchTime', 'revenue', 'impressions'], everything, true, detailCharts),
    ).toEqual(['watchTime', 'revenue'])
  })

  test('a choice of only impressions and CTR, which the screen never draws, holds engaged views', () => {
    expect(chartsHeldOf(['impressions', 'ctr'], everything, true, detailCharts)).toEqual([
      'engagedViews',
    ])
  })
})

// stillstats#394: with the toggles on, the charts take their order from the layout's cards.
describe("the charts in the order of the layout's cards (stillstats#394)", () => {
  const reordered: LayoutCard[] = [
    { type: 'revenue', width: 4 },
    { type: 'engagedViews', width: 4 },
    { type: 'subscribers', width: 4 },
    { type: 'watchTime', width: 4 },
    { type: 'charts', width: 12 },
  ]

  test('each chart takes its card place, RPM right after revenue, and the charts whose card is absent follow in the fixed order', () => {
    expect(chartOrderOf(reordered)).toEqual([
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
    ])
  })

  test("Everything's cards give the fixed chart order", () => {
    expect(chartOrderOf(builtInLayouts.everything.cards)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'impressions',
      'ctr',
      'subscribers',
    ])
  })

  test("Revenue only's cards put revenue and RPM first", () => {
    expect(chartOrderOf(builtInLayouts.revenue_only.cards).slice(0, 3)).toEqual([
      'revenue',
      'rpm',
      'engagedViews',
    ])
  })

  test('a second card of one type leaves its chart at the first card place', () => {
    expect(
      chartOrderOf([
        { type: 'watchTime', width: 4 },
        { type: 'engagedViews', width: 4 },
        { type: 'watchTime', width: 4 },
      ]).slice(0, 2),
    ).toEqual(['watchTime', 'engagedViews'])
  })

  const ordered = ['revenue', 'rpm', 'engagedViews', 'subscribers', 'watchTime'] as const

  test('the charts shown keep the order of the charts drawn', () => {
    expect(chartsShownOf([...ordered], ordered)).toEqual([...ordered])
    expect(chartsShownOf(['watchTime', 'engagedViews'], ordered)).toEqual([
      'engagedViews',
      'watchTime',
    ])
  })

  test('the fallback is the first chart the layout draws in its order', () => {
    const drawn = chartOrderOf([
      { type: 'watchTime', width: 4 },
      { type: 'engagedViews', width: 4 },
    ]).filter((card) => card !== 'revenue' && card !== 'rpm')
    expect(chartFallbackOf(['revenue'], drawn)).toBe('watchTime')
  })

  test('the choice a press saves stays in the fixed chart order', () => {
    const drawn = chartOrderOf(reordered).slice(0, 5)
    expect(chartChoiceToggledOf('engagedViews', ['watchTime', 'revenue'], drawn)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
    ])
  })

  test('the charts expected and held keep the order of the screen charts', () => {
    const everything = metricSetOf(everythingSaved)
    const charts = chartOrderOf(reordered)
    expect(chartsExpectedOf(everything, true, charts, true).slice(0, 5)).toEqual([...ordered])
    expect(
      chartsHeldOf(['watchTime', 'revenue', 'subscribers'], everything, true, charts, true),
    ).toEqual(['revenue', 'subscribers', 'watchTime'])
  })
})

// stillstats#294: the net subscribers chart's day, gained less lost, from the whole channel's days
// with a format chosen, since YouTube ties almost no unsubscribes to a format.
describe('the net subscribers day', () => {
  function subscribed(date: string, gained: number, lost: number): ChannelDay {
    return { ...day(date, 1, 1, 0), subscribersGained: gained, subscribersLost: lost }
  }

  test("with every format, is each day's own gained less lost, below zero on a losing day, and none on days with no subscribers, from an answer before them", () => {
    const days = [subscribed('2026-09-01', 12, 2), subscribed('2026-09-02', 3, 8)]

    expect(withNetSubscribersOf(days, undefined, 'all')).toEqual([
      { ...days[0], netSubscribers: 10 },
      { ...days[1], netSubscribers: -5 },
    ])
    const older = [earned('2026-09-01', 1, 1, 0, 2)]
    expect(withNetSubscribersOf(older, undefined, 'all')).toEqual(older)
  })

  test("with a format, is every format's gained less lost on the same day, not the format's own, zero on a day every format's days lack, and none without every format's days, as when their read was refused", () => {
    const days = [
      subscribed('2026-09-01', 3, 0),
      subscribed('2026-09-02', 1, 0),
      subscribed('2026-09-03', 2, 0),
    ]
    const everyFormat = [
      { day: '2026-09-01', subscribersGained: 5, subscribersLost: 9 },
      { day: '2026-09-02', subscribersGained: 7, subscribersLost: 1 },
    ]

    expect(withNetSubscribersOf(days, everyFormat, 'short')).toEqual([
      { ...days[0], netSubscribers: -4 },
      { ...days[1], netSubscribers: 6 },
      { ...days[2], netSubscribers: 0 },
    ])
    expect(withNetSubscribersOf(days, undefined, 'video')).toEqual(days)
  })
})

// stillstats#294: the subscribers gained and net subscribers charts, on the channel summary's
// toggled stack alone.
describe('the subscribers gained and net subscribers charts', () => {
  const everything = metricSetOf(everythingSaved)
  const subscribedDays = withNetSubscribersOf(
    [
      { ...earned('2026-09-01', 10, 20, 60, 2), subscribersGained: 12, subscribersLost: 2 },
      { ...earned('2026-09-02', 0, 0, 0, 0), subscribersGained: 3, subscribersLost: 8 },
      { ...earned('2026-09-03', 30, 40, 240, 1), subscribersGained: 4, subscribersLost: 1 },
    ],
    undefined,
    'all',
  )

  test('draw with the toggles alone, subscribers gained after the views chart and net subscribers last, and never without them, as with the flag off and on a video’s detail screen', () => {
    const held = subscribedDays.map((one) => ({ ...one, impressions: 100, ctr: 0.1 }))

    expect(chartsDrawnOf(held, everything, true, true)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
      'views',
      'subscribersGained',
      'impressions',
      'ctr',
      'subscribers',
    ])
    expect(chartsDrawnOf(subscribedDays, everything)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
    ])
    expect(chartsDrawnOf(subscribedDays, everything, false, true)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
    ])
  })

  test('draw net subscribers only with the Subscribers card in the layout, as it declares no metric', () => {
    expect(chartsDrawnOf(subscribedDays, everything, true)).not.toContain('subscribers')
    expect(chartsDrawnOf(subscribedDays, new Set(['watchTime'] as const), true, true)).toEqual([
      'watchTime',
      'subscribers',
    ])
  })

  test('draw subscribers gained only with its metric in the set', () => {
    expect(
      chartsDrawnOf(subscribedDays, new Set(['watchTime', 'subscribersGained'] as const), true),
    ).toEqual(['watchTime', 'subscribersGained'])
    expect(
      chartsDrawnOf(subscribedDays, new Set(['watchTime'] as const), true, true),
    ).not.toContain('subscribersGained')
  })

  test('draw neither when the days carry no subscribers, and no net when they carry no net, as when the whole channel’s read was refused', () => {
    expect(chartsDrawnOf(days, everything, true, true)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
      'views',
    ])
    const refused = withNetSubscribersOf(
      [{ ...day('2026-09-01', 1, 1, 0), subscribersGained: 3, subscribersLost: 0 }],
      undefined,
      'short',
    )
    expect(chartsDrawnOf(refused, everything, true, true)).toEqual([
      'engagedViews',
      'watchTime',
      'views',
      'subscribersGained',
    ])
  })

  test('the placeholder holds subscribers gained with its metric in the set, and net subscribers with the Subscribers card in the layout', () => {
    const choice = ['subscribersGained', 'subscribers'] as const

    expect(chartsHeldOf(choice, everything, true, undefined, true)).toEqual([
      'subscribersGained',
      'subscribers',
    ])
    expect(chartsHeldOf(choice, everything, true)).toEqual(['subscribersGained'])
    expect(chartsHeldOf(choice, new Set(['watchTime'] as const), true, undefined, true)).toEqual([
      'subscribers',
    ])
    expect(chartsHeldOf(choice, everything, true, detailCharts, true)).toEqual(['engagedViews'])
  })

  test('daily, subscribers gained scales to its highest day, and net subscribers from its losing day below zero', () => {
    const charts = metricChartsOf(subscribedDays, 'daily')

    expect([charts?.subscribersGained, charts?.subscribers]).toEqual([
      { top: 12 },
      { top: 10, bottom: -5 },
    ])
  })

  test('as a running total, each scales to its running sum', () => {
    const charts = metricChartsOf(subscribedDays, 'aggregate')

    expect([charts?.subscribersGained, charts?.subscribers]).toEqual([{ top: 19 }, { top: 10 }])
  })

  test('are absent when the days carry neither', () => {
    const charts = metricChartsOf(days, 'daily')

    expect([charts?.subscribersGained, charts?.subscribers]).toEqual([null, null])
  })

  test("the net subscribers chart's scale labels run from its losing day below zero", () => {
    const charts = metricChartsOf(subscribedDays, 'daily')
    if (!charts) throw new Error('The days draw no chart.')
    const labels = scaleLabelsOf(charts, 'USD', 'en-US')

    expect([labels.subscribersGained, labels.subscribers]).toEqual([
      { top: '12', bottom: '0' },
      { top: '10', bottom: '-5' },
    ])
  })

  test("the hover cards show the day's subscribers gained, and its net subscribers with a minus sign on a losing day and no plus sign on a gaining one", () => {
    const [first, losing] = subscribedDays
    if (!first || !losing) throw new Error('no days')

    expect([
      subscribersGainedHoverOf(losing, 'en-US'),
      netSubscribersHoverOf(losing, 'en-US'),
      netSubscribersHoverOf(first, 'en-US').values,
    ]).toEqual([
      { title: 'Sep 2, 2026', values: [{ label: 'Subscribers gained', value: '3' }] },
      { title: 'Sep 2, 2026', values: [{ label: 'Net subscribers', value: '-5' }] },
      [{ label: 'Net subscribers', value: '10' }],
    ])
  })

  test('are headed "Subscribers gained" and "Net subscribers"', () => {
    const headings = chartHeadingsOf(true)

    expect([headings.subscribersGained, headings.subscribers]).toEqual([
      'Subscribers gained',
      'Net subscribers',
    ])
  })
})

// stillstats#295: the average view duration chart, YouTube's own figure for each day, on the
// channel summary's toggled stack alone and by day alone.
describe('the average view duration chart', () => {
  const everything = metricSetOf(everythingSaved)
  const revenueOnly = metricSetOf(revenueOnlySaved)
  const timedDays: ChannelDay[] = [
    { ...earned('2026-09-01', 10, 20, 60, 2), averageViewDuration: 131 },
    { ...earned('2026-09-02', 0, 0, 0, 0), averageViewDuration: 0 },
    { ...earned('2026-09-03', 30, 40, 240, 1), averageViewDuration: 95 },
  ]

  test('draws with the toggles alone, after subscribers gained and before impressions, and never without them, as with the flag off', () => {
    const full = withNetSubscribersOf(
      timedDays.map((one) => ({
        ...one,
        subscribersGained: 1,
        subscribersLost: 0,
        impressions: 100,
        ctr: 0.1,
      })),
      undefined,
      'all',
    )

    expect(chartsDrawnOf(full, everything, true, true)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'impressions',
      'ctr',
      'subscribers',
    ])
    expect(chartsDrawnOf(timedDays, everything)).toEqual([
      'engagedViews',
      'watchTime',
      'revenue',
      'rpm',
    ])
  })

  test.each(['week', 'month', 'quarter'] as const)(
    "never draws grouped by %s, as a period's average view duration is no sum of its days",
    (grouping) => {
      expect(chartsDrawnOf(timedDays, everything, true, false, grouping)).toEqual([
        'engagedViews',
        'watchTime',
        'revenue',
        'rpm',
        'views',
      ])
      expect(chartsDrawnOf(timedDays, everything, true, false, 'day')).toContain(
        'averageViewDuration',
      )
    },
  )

  test('draws only when every day carries the figure and its metric is in the set', () => {
    const [first, second, third] = timedDays
    if (!first || !second || !third) throw new Error('three days')
    const { averageViewDuration: _, ...older } = second

    expect(chartsDrawnOf(days, everything, true)).not.toContain('averageViewDuration')
    expect(chartsDrawnOf([first, older, third], everything, true)).not.toContain(
      'averageViewDuration',
    )
    expect(chartsDrawnOf(timedDays, new Set(['watchTime', 'views'] as const), true)).not.toContain(
      'averageViewDuration',
    )
    expect(chartsDrawnOf(timedDays, new Set(['averageViewDuration'] as const), true)).toEqual([
      'averageViewDuration',
    ])
  })

  test('the placeholder holds its place when the saved choice shows it and its metric is in the set, on the summary alone', () => {
    expect(chartsHeldOf(['engagedViews', 'averageViewDuration'], everything, true)).toEqual([
      'engagedViews',
      'averageViewDuration',
    ])
    expect(chartsHeldOf(['averageViewDuration'], revenueOnly, true)).toEqual(['revenue'])
    expect(chartsHeldOf(['averageViewDuration'], everything, true, detailCharts)).toEqual([
      'engagedViews',
    ])
  })

  test("daily and as a running total, its line is each day's own figure, scaled to the highest day", () => {
    const daily = metricChartsOf(timedDays, 'daily')
    const runningTotal = metricChartsOf(timedDays, 'aggregate')

    expect([daily?.averageViewDuration, runningTotal?.averageViewDuration]).toEqual([
      { top: 131 },
      { top: 131 },
    ])
  })

  test('is absent when a day carries no figure, as from an answer before it', () => {
    const [first, second] = timedDays
    if (!first || !second) throw new Error('two days')
    const { averageViewDuration: _, ...older } = second

    expect(metricChartsOf([first, older], 'daily')?.averageViewDuration).toBeNull()
    expect(metricChartsOf(days, 'daily')?.averageViewDuration).toBeNull()
  })

  test('its scale labels are in minutes and seconds, from 0:00', () => {
    const charts = metricChartsOf(timedDays, 'daily')
    const without = metricChartsOf(days, 'daily')
    if (!charts || !without) throw new Error('The days draw no chart.')

    expect([
      scaleLabelsOf(charts, 'USD', 'en-US').averageViewDuration,
      scaleLabelsOf(without, 'USD', 'en-US').averageViewDuration,
    ]).toEqual([{ top: '2:11', bottom: '0:00' }, null])
  })

  test("its hover card shows the day's figure in minutes and seconds, hours from an hour, and as a running total still the day's own", () => {
    const [first] = timedDays
    if (!first) throw new Error('no days')
    const runningTotal = metricChartsOf(timedDays, 'aggregate')?.points.map(({ day }) =>
      averageViewDurationHoverOf(day, 'en-US'),
    )

    expect(averageViewDurationHoverOf(first, 'en-US')).toEqual({
      title: 'Sep 1, 2026',
      values: [{ label: 'Average view duration', value: '2:11' }],
    })
    expect(
      averageViewDurationHoverOf({ ...first, averageViewDuration: 3725 }, 'en-US').values,
    ).toEqual([{ label: 'Average view duration', value: '1:02:05' }])
    expect(runningTotal?.map(({ values }) => values[0]?.value)).toEqual(['2:11', '0:00', '1:35'])
    expect(averageViewDurationHoverOf(days[0] as ChannelDay, 'en-US').values).toEqual([
      { label: 'Average view duration', value: '' },
    ])
  })

  test('is headed "Average view duration" daily and "Average view duration by day" as a running total, where every other chart keeps its heading, and its heading toggle keeps the first', () => {
    expect([
      chartHeadingOf('averageViewDuration', 'daily', true),
      chartHeadingOf('averageViewDuration', 'aggregate', true),
      chartHeadingOf('watchTime', 'aggregate', true),
      chartHeadingOf('engagedViews', 'aggregate', true),
      chartHeadingOf('engagedViews', 'aggregate', false),
      chartHeadingsOf(true).averageViewDuration,
    ]).toEqual([
      'Average view duration',
      'Average view duration by day',
      'Watch hours',
      'Engaged views',
      'Engaged views and views',
      'Average view duration',
    ])
  })
})

// stillstats#382: a running total adds sums only. With `ownRates` (`release_chart_grouping`), the
// RPM and CTR charts draw each point's own rate in Running total, as they do daily.
describe('the RPM and CTR charts as a running total with their own rates (stillstats#382)', () => {
  const held = (date: string, impressions: number, ctr: number): ChannelDay => ({
    ...earned(date, 10, 20, 60, 0),
    impressions,
    ctr,
  })
  // An RPM of 100, then 300: to date, 100 then 200. A CTR of 2%, then 10%: to date, 2% then 8%.
  const days = [
    { ...held('2026-09-01', 100, 0.02), estimatedRevenue: 1, estimatedAdRevenue: 0.5 },
    { ...held('2026-09-02', 300, 0.1), estimatedRevenue: 3, estimatedAdRevenue: 1.5 },
  ]
  /** The days the RPM and CTR charts draw, as a running total with their own rates. */
  const rateDaysOf = (options: { adsAndPremiumOnly?: boolean } = {}) => {
    const charts = metricChartsOf(days, 'aggregate', { ownRates: true, ...options })
    return { charts, drawn: (charts?.ratePoints ?? charts?.points ?? []).map(({ day }) => day) }
  }
  const own = rateDaysOf()

  test("each point of the RPM chart is the point's own RPM, on a scale to the highest of them", () => {
    expect([own.drawn.map((day) => dayRpmOf(day)), own.charts?.rpm]).toEqual([
      [100, 300],
      { top: 300 },
    ])
  })

  test("each point of the CTR chart is the point's own CTR, on a scale to the highest of them", () => {
    expect([own.drawn.map((day) => dayCtrOf(day)), own.charts?.ctr]).toEqual([
      [0.02, 0.1],
      { top: 0.1 },
    ])
  })

  test('with the RPM switch on, each point of the RPM chart is its own ads and YouTube Premium RPM', () => {
    // Half of each day's revenue is ads: $0.50 then $1.50 over 10 engaged views. To date, 50 then 100.
    const switched = rateDaysOf({ adsAndPremiumOnly: true })

    expect([switched.drawn.map((day) => dayRpmOf(day, true)), switched.charts?.rpm]).toEqual([
      [50, 150],
      { top: 150 },
    ])
  })

  test('the RPM and CTR charts are headed for the grouping in force only as a running total with their own rates', () => {
    expect([
      chartHeadingOf('rpm', 'aggregate', true, { grouping: 'week', ownRates: true }),
      chartHeadingOf('ctr', 'aggregate', true, { grouping: 'quarter', ownRates: true }),
      chartHeadingOf('rpm', 'daily', true, { grouping: 'week', ownRates: true }),
      chartHeadingOf('ctr', 'aggregate', true, { grouping: 'week', ownRates: false }),
    ]).toEqual([
      'RPM by week',
      'Impressions click-through rate by quarter',
      'RPM',
      'Impressions click-through rate',
    ])
  })
})
