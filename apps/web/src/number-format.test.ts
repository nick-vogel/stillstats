// Limits: these tests count the formats a table builds and compare their text as Node's Intl writes
// it, with no table drawn. A browser's own Intl can word a currency differently, but both sides of
// each comparison come from the same Intl. What a table costs in Chrome is not measured here.
import {
  type ChannelDay,
  type RevenueCurrency,
  revenueCurrencies,
} from '@creator-analytics/api-types'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { averageViewedTextOf } from './average-viewed.ts'
import { periodsOf } from './chart-grouping.ts'
import { ctrTextOf } from './history.ts'
import { averageColumns, defaultViewsSort, viewsTableOf } from './numbers-table.ts'
import { timeLabelOf } from './retention.ts'
import { axisMoneyTextOf, moneyTextOf, wrappableMoneyTextOf } from './revenue.ts'
import { watchHoursTextOf } from './watch-hours.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const figures = {
  engagedViews: 1200,
  views: 1500,
  estimatedMinutesWatched: 741,
  impressions: 9000,
  ctr: 0.051,
  estimatedRevenue: 4.57,
  estimatedAdRevenue: 3.2,
  estimatedRedPartnerRevenue: 0.9,
  averageViewDuration: 95,
  averageViewPercentage: 41.2,
}

/** The numbers table over `count` days, with every column it can show. */
function tableOf(count: number, currency: 'USD' | 'EUR', locale?: string) {
  const days: ChannelDay[] = Array.from({ length: count }, (_, i) => ({
    ...figures,
    day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
  }))
  const total = { ...figures, currency }
  return viewsTableOf(periodsOf(days, 'day'), total, defaultViewsSort, locale, {
    averages: averageColumns,
    sources: true,
  })
}

/** Stands in for a reader whose browser writes numbers in `locale`. */
function numbersIn(locale: string): void {
  class Reader extends Intl.NumberFormat {
    constructor(locales?: string | string[], options?: Intl.NumberFormatOptions) {
      super(locales ?? locale, options)
    }
  }
  const intl = Object.create(Intl) as typeof Intl
  Object.defineProperty(intl, 'NumberFormat', { value: Reader })
  vi.stubGlobal('Intl', intl)
}

describe('the number formats the numbers table keeps (stillstats#877)', () => {
  test('a table of 365 rows with every column builds fewer than 12', () => {
    const built = vi.spyOn(Intl, 'NumberFormat')
    const written = vi.spyOn(Number.prototype, 'toLocaleString')

    const { rows, columns } = tableOf(365, 'USD')

    expect(rows).toHaveLength(365)
    expect(columns).toEqual(expect.arrayContaining(['rpm', 'ctr', ...averageColumns]))
    // `toLocaleString` with options builds a format on each call. Without them the browser keeps it.
    const withOptions = written.mock.calls.filter(([, options]) => options !== undefined)
    expect(built.mock.calls.length + withOptions.length).toBeLessThan(12)
  })

  test('a change of currency shows in the next table', () => {
    const revenueIn = (currency: 'USD' | 'EUR') =>
      tableOf(1, currency, 'en-US').rows[0]?.estimatedRevenue
    expect([revenueIn('USD'), revenueIn('EUR'), revenueIn('USD')]).toEqual([
      '$4.57',
      '€4.57',
      '$4.57',
    ])
  })

  test("every number follows the reader's language, and none stays for the next reader", () => {
    const texts = () => [
      moneyTextOf(4.57, 'EUR'),
      ctrTextOf(0.051),
      watchHoursTextOf(741),
      averageViewedTextOf(41.2),
      timeLabelOf(95),
    ]
    const before = texts()
    numbersIn('fr-FR')
    expect(texts()).toEqual(['4,57\u00a0€', '5,1\u00a0%', '12,4', '41,2\u00a0%', '1:35'])
    numbersIn('ar-EG')
    expect(texts().join()).not.toMatch(/[0-9]/)
    vi.unstubAllGlobals()
    expect(texts()).toEqual(before)
  })

  test('each reads as a format built for it alone, whichever is asked for first', () => {
    const locales = [undefined, 'en-IN', 'de-CH', 'fr-FR', 'pt-BR', 'ja-JP', 'ar-EG', 'fa-IR']
    const amounts = [-0.0000001, 1.005, -1234.567, 62_193_167.99]
    const whole = { maximumFractionDigits: 0 }
    const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 }
    const twoDigits = { minimumIntegerDigits: 2, useGrouping: false }
    // `wrappableMoneyTextOf` puts an ordinary space for a no-break one, which no format does.
    const spaced = (text: string) => text.replace(/\s/g, ' ')

    /** What the app writes in one locale and currency, then the same from formats built here. */
    const textsOf = (locale: string | undefined, currency: RevenueCurrency) => {
      const style = { style: 'currency', currency, signDisplay: 'negative' } as const
      const money = new Intl.NumberFormat(locale, style)
      const wholeMoney = new Intl.NumberFormat(locale, { ...style, ...whole })
      const kept = [
        ...amounts.map((amount) => moneyTextOf(amount, currency, locale)),
        ...amounts.map((amount) => spaced(wrappableMoneyTextOf(amount, currency, locale, whole))),
        axisMoneyTextOf(12_000, currency, locale),
        ctrTextOf(0.05, locale),
        watchHoursTextOf(74_070, locale),
        averageViewedTextOf(1034, locale),
        timeLabelOf(3723, locale),
      ]
      const fresh = [
        ...amounts.map((amount) => money.format(amount)),
        ...amounts.map((amount) => spaced(wholeMoney.format(amount))),
        new Intl.NumberFormat(locale, { ...style, notation: 'compact' }).format(12_000),
        (0.05).toLocaleString(locale, { style: 'percent', ...oneDecimal }),
        (1234.5).toLocaleString(locale, oneDecimal),
        (10.34).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 }),
        [
          (1).toLocaleString(locale, { useGrouping: false }),
          (2).toLocaleString(locale, twoDigits),
          (3).toLocaleString(locale, twoDigits),
        ].join(':'),
      ]
      return { kept, fresh }
    }

    const asked = locales.flatMap((locale) =>
      revenueCurrencies.map((currency) => [locale, currency] as const),
    )
    // Each order starts with no format kept, as a stand-in's are kept apart.
    for (const order of [asked, asked.toReversed()]) {
      numbersIn(new Intl.NumberFormat().resolvedOptions().locale)
      for (const [locale, currency] of order) {
        const { kept, fresh } = textsOf(locale, currency)
        expect(kept, `${currency} in ${locale}`).toEqual(fresh)
      }
      vi.unstubAllGlobals()
    }
  })
})
