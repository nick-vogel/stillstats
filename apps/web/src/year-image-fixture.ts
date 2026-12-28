import {
  type RangeBounds,
  type RevenueCurrency,
  type YearReportAnswer,
  type YearRevenue,
  type YearTotals,
  yearDaysOf,
} from '@creator-analytics/api-types'

// Invented answers for the tests of the **Year image** (stillstats#688).

/** Revenue all from ads. */
export function revenueIn(currency: RevenueCurrency, estimatedRevenue: number): YearRevenue {
  return {
    currency,
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue,
    estimatedRedPartnerRevenue: 0,
  }
}

export const dollars = (estimatedRevenue: number) => revenueIn('USD', estimatedRevenue)

/** Revenue in dollars with its ad and YouTube Premium parts, the rest from memberships and Supers. */
export function earned(estimatedRevenue: number, ads: number, premium: number) {
  return {
    currency: 'USD' as const,
    estimatedRevenue,
    estimatedAdRevenue: ads,
    estimatedRedPartnerRevenue: premium,
  }
}

/** A year's totals, each metric its own multiple of `scale`, so no two could be taken for one. */
export function totals(scale: number, more: Partial<YearTotals> = {}): YearTotals {
  return {
    views: scale * 1500,
    engagedViews: scale * 1000,
    estimatedMinutesWatched: scale * 6000,
    averageViewDuration: 200 + scale,
    averageViewPercentage: 40 + scale / 10,
    likes: scale * 50,
    comments: scale * 4,
    shares: scale * 7,
    subscribersGained: scale * 30,
    subscribersLost: scale * 9,
    revenue: dollars(scale * 90),
    ...more,
  }
}

export type Year = YearTotals | { refusal: 'google_failed' }

/** The answer for a selected year and the years before it, newest first, on a channel's bounds. */
export function answer(
  bounds: RangeBounds,
  selected: number,
  [now, ...before]: [YearTotals, ...Year[]],
): YearReportAnswer {
  return {
    ...bounds,
    fetchedAt: '2026-12-30T12:00:00.000Z',
    fromCache: false,
    years: [selected],
    selected: { ...yearDaysOf(selected, selected, bounds), totals: now },
    earlier: before.map((year, index) => ({
      ...yearDaysOf(selected - 1 - index, selected, bounds),
      ...('refusal' in year ? year : { totals: year }),
    })),
  } as YearReportAnswer
}

export const running: RangeBounds = { lastProcessedDay: '2026-12-28', creationDay: '2019-03-01' }
export const whole: RangeBounds = { lastProcessedDay: '2026-12-31', creationDay: '2019-03-01' }
