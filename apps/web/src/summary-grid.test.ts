// Limits: these tests place items of made-up heights, as every metric card and the Subscribers card
// is 1 row in the card catalog (stillstats#257, #259), whose heights by type the stylesheet sets, so
// no real layout shows a row of two heights. The heights Chrome draws are held in the browser walk.
// The grid's test renders its first markup through React's server renderer, so it shows the custom
// properties the stylesheet places a card by, not where Chrome draws it.

import {
  appliedCopyOf,
  type BuiltInLayoutKey,
  type CardType,
  cardTypes,
  chartCards,
  isMetricCard,
  type Layout,
  type MetricCardType,
} from '@creator-analytics/api-types'
import { type ComponentProps, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { SummaryGrid } from './SummaryGrid.tsx'
import { chartFirstOrderOf, placementsOf, summaryGridOf, summaryPlacesOf } from './summary-grid.ts'

describe('placementsOf', () => {
  test('metric cards of different heights share a row as tall as the taller, and the next row starts under it', () => {
    const placed = placementsOf([
      { type: 'views', width: 4, rows: 3 },
      { type: 'revenue', width: 4, rows: 2 },
      { type: 'ctr', width: 6, rows: 3 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['revenue', 5, 1],
      ['ctr', 1, 4],
    ])
  })

  test("a row takes its tallest card's height, whichever comes first", () => {
    const placed = placementsOf([
      { type: 'views', width: 4, rows: 2 },
      { type: 'revenue', width: 4, rows: 3 },
      { type: 'ctr', width: 6, rows: 3 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['revenue', 5, 1],
      ['ctr', 1, 4],
    ])
  })

  test('a metric card and the Subscribers card of different heights share a row', () => {
    const placed = placementsOf([
      { type: 'subscribers', width: 3, rows: 2 },
      { type: 'engagedViews', width: 3, rows: 4 },
      { type: 'watchTime', width: 12, rows: 3 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['subscribers', 1, 1],
      ['engagedViews', 4, 1],
      ['watchTime', 1, 5],
    ])
  })

  test('"Get more views" after metric cards starts its own row, and a metric card after it starts the next', () => {
    const placed = placementsOf([
      { type: 'views', width: 4, rows: 3 },
      { type: 'revenue', width: 4, rows: 2 },
      { type: 'getMoreViews', width: 3, rows: 1 },
      { type: 'ctr', width: 3, rows: 3 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['revenue', 5, 1],
      ['getMoreViews', 1, 4],
      ['ctr', 1, 5],
    ])
  })

  test('the charts and the numbers table after metric cards start their own rows, even where they fit', () => {
    const placed = placementsOf([
      { type: 'views', width: 3, rows: 3 },
      { type: 'revenue', width: 3, rows: 2 },
      { type: 'charts', width: 6, rows: 1 },
      { type: 'subscribers', width: 3, rows: 3 },
      { type: 'watchTime', width: 3, rows: 2 },
      { type: 'numbersTable', width: 6, rows: 1 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['revenue', 4, 1],
      ['charts', 1, 4],
      ['subscribers', 1, 5],
      ['watchTime', 4, 5],
      ['numbersTable', 1, 8],
    ])
  })
  test('"Get more views" after metric cards of its height starts its own row', () => {
    const placed = placementsOf([
      { type: 'views', width: 4, rows: 1 },
      { type: 'revenue', width: 4, rows: 1 },
      { type: 'getMoreViews', width: 4, rows: 1 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['revenue', 5, 1],
      ['getMoreViews', 1, 2],
    ])
  })

  test('a metric card after "Get more views" of its height starts its own row', () => {
    const placed = placementsOf([
      { type: 'getMoreViews', width: 4, rows: 1 },
      { type: 'subscribers', width: 4, rows: 1 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['getMoreViews', 1, 1],
      ['subscribers', 1, 2],
    ])
  })

  test('the charts after a metric card of their height start their own row', () => {
    const placed = placementsOf([
      { type: 'views', width: 4, rows: 1 },
      { type: 'charts', width: 8, rows: 1 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['charts', 1, 2],
    ])
  })

  test('"Get more views" and the charts of one height still share a row', () => {
    const placed = placementsOf([
      { type: 'getMoreViews', width: 4, rows: 1 },
      { type: 'charts', width: 8, rows: 1 },
    ])

    expect(placed.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['getMoreViews', 1, 1],
      ['charts', 5, 1],
    ])
  })

  test("each item carries its row's height, so a card shorter than its row is drawn the row's height", () => {
    const placed = placementsOf([
      { type: 'views', width: 4, rows: 3 },
      { type: 'revenue', width: 4, rows: 2 },
      { type: 'getMoreViews', width: 3, rows: 1 },
    ])

    expect(placed.map(({ type, rows, rowRows }) => [type, rows, rowRows])).toEqual([
      ['views', 3, 3],
      ['revenue', 2, 3],
      ['getMoreViews', 1, 1],
    ])
  })
})

/** A summary view with a card for every metric card and no notes, as `summaryGridOf` reads one. */
const fullView = {
  cards: (Object.keys(cardTypes) as (keyof typeof cardTypes)[])
    .filter((type): type is MetricCardType => isMetricCard(type))
    .map((type) => ({ type, label: type, text: '1' })),
  subscribersCard: { label: 'Subscribers', text: '1' },
  currencyNote: null,
  noFormatNote: null,
  historyNote: null,
  purgeNote: null,
}

/** A built-in layout as applying it stores it. */
const layoutOf = (key: BuiltInLayoutKey): Layout => appliedCopyOf(key)

/** Each place's type, start row and height in rows, and its row's height. */
const rowsOf = (places: { type: string; row: number; rows: number; rowRows: number }[]) =>
  places.map(({ type, row, rows, rowRows }) => [type, row, rows, rowRows])

describe('the summary grid', () => {
  test('Everything puts each three cards in a row of their own, one row high, then "Get more views", the charts and the numbers table each in theirs', () => {
    const places = summaryGridOf(layoutOf('everything'), fullView)

    expect(rowsOf(places)).toEqual([
      ['engagedViews', 1, 1, 1],
      ['watchTime', 1, 1, 1],
      ['revenue', 1, 1, 1],
      ['views', 2, 1, 1],
      ['subscribersGained', 2, 1, 1],
      ['averageViewDuration', 2, 1, 1],
      ['averageViewPercentage', 3, 1, 1],
      ['impressions', 3, 1, 1],
      ['ctr', 3, 1, 1],
      ['subscribers', 4, 1, 1],
      ['getMoreViews', 5, 1, 1],
      ['charts', 6, 1, 1],
      ['numbersTable', 7, 1, 1],
    ])
  })

  test('Revenue only puts "Get more views" under the revenue card', () => {
    const places = summaryGridOf(layoutOf('revenue_only'), fullView)

    expect(places.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['revenue', 1, 1],
      ['getMoreViews', 1, 2],
      ['charts', 1, 3],
      ['numbersTable', 1, 4],
    ])
  })

  test.each(['everything', 'revenue_only'] as const)(
    "the placeholder's places in %s are the landed grid's",
    (key) => {
      const landed = summaryGridOf(layoutOf(key), fullView)

      expect(summaryPlacesOf(layoutOf(key))).toEqual(landed.map(({ card: _, ...place }) => place))
    },
  )
})

describe('SummaryGrid', () => {
  test("draws a card shorter than its row at the row's height", () => {
    const items = placementsOf([
      { key: '0', index: 0, type: 'views' as const, width: 4, rows: 3 },
      { key: '1', index: 1, type: 'revenue' as const, width: 4, rows: 2 },
    ])

    // Each child holds its card type.
    const grid: ComponentProps<typeof SummaryGrid> = { items, children: ({ type }) => type }
    const markup = renderToStaticMarkup(createElement(SummaryGrid, grid))

    expect(markup).toContain(
      '<div data-card-type="revenue" style="--card-width:4;--card-rows:3;--card-column:5;--card-row:1">',
    )
  })

  test("marks each child of a row after the first that holds a section's start, so the cards beside it move down with it", () => {
    const items = summaryGridOf(
      {
        cards: [
          { type: 'views', width: 4 },
          { type: 'charts', width: 8 },
          { type: 'getMoreViews', width: 4 },
          { type: 'revenue', width: 4 },
        ],
      } as Layout,
      fullView,
    )
    // "Get more views" sits beside the charts, and revenue starts the row after them.
    expect(items.map(({ type, column, row }) => [type, column, row])).toEqual([
      ['views', 1, 1],
      ['charts', 1, 2],
      ['getMoreViews', 9, 2],
      ['revenue', 1, 3],
    ])

    const grid: ComponentProps<typeof SummaryGrid> = { items, children: ({ type }) => type }
    const markup = renderToStaticMarkup(createElement(SummaryGrid, grid))

    expect(markup).toContain('<div class="summary-grid">')
    expect(markup).toContain('<div data-card-type="charts" data-section-row=""')
    expect(markup).toContain('<div data-card-type="getMoreViews" data-section-row=""')
    expect(markup).toContain('<dl data-card-type="views" style=')
    expect(markup).toContain('<dl data-card-type="revenue" style=')
  })
})

describe('chartFirstOrderOf (stillstats#571)', () => {
  const typesOf = (order: ReturnType<typeof chartFirstOrderOf<{ type: CardType; key: string }>>) =>
    order?.items.map(({ type }) => type) ?? null
  const itemsOf = (types: CardType[]) => types.map((type, index) => ({ type, key: String(index) }))
  const everything = itemsOf(appliedCopyOf('everything').cards.map(({ type }) => type))

  test('in Everything with engaged views charted, its card and the charts lead, the other metric cards follow, then the Subscribers total, "Get more views" and the numbers table', () => {
    const order = chartFirstOrderOf(everything, ['engagedViews'], chartCards)

    expect(typesOf(order)).toEqual([
      'engagedViews',
      'charts',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
      'ctr',
      'subscribers',
      'getMoreViews',
      'numbersTable',
    ])
    // "Add a chart" heads the first metric card after the charts: watch hours, the layout's second.
    expect(order?.addChartKey).toBe('1')
  })

  test('several charted figures keep the layout order, whatever order the charts were chosen in', () => {
    const order = chartFirstOrderOf(everything, ['views', 'watchTime'], chartCards)

    expect(typesOf(order)?.slice(0, 4)).toEqual(['watchTime', 'views', 'charts', 'engagedViews'])
    expect(order?.addChartKey).toBe('0')
  })

  test('the RPM chart charts the revenue card, and the net subscribers chart the Subscribers card', () => {
    expect(typesOf(chartFirstOrderOf(everything, ['rpm'], chartCards))?.slice(0, 2)).toEqual([
      'revenue',
      'charts',
    ])
    expect(
      typesOf(chartFirstOrderOf(everything, ['subscribers'], chartCards))?.slice(0, 3),
    ).toEqual(['subscribers', 'charts', 'engagedViews'])
  })

  test('in a custom layout the trailing cards keep their saved order among themselves', () => {
    const order = chartFirstOrderOf(
      itemsOf(['numbersTable', 'getMoreViews', 'watchTime', 'subscribers', 'charts', 'revenue']),
      ['revenue'],
      chartCards,
    )

    expect(typesOf(order)).toEqual([
      'revenue',
      'charts',
      'watchTime',
      'numbersTable',
      'getMoreViews',
      'subscribers',
    ])
  })

  test('with no other metric card there is no "Add a chart"', () => {
    const order = chartFirstOrderOf(
      itemsOf(appliedCopyOf('revenue_only').cards.map(({ type }) => type)),
      ['revenue'],
      chartCards,
    )

    expect(typesOf(order)).toEqual(['revenue', 'charts', 'getMoreViews', 'numbersTable'])
    expect(order?.addChartKey).toBeNull()
  })

  test('a chart shown with no card of its own in the layout puts the charts first', () => {
    const order = chartFirstOrderOf(
      itemsOf(['watchTime', 'charts', 'numbersTable']),
      ['views'],
      chartCards,
    )

    expect(typesOf(order)).toEqual(['charts', 'watchTime', 'numbersTable'])
    expect(order?.addChartKey).toBe('0')
  })

  test('with no other metric card able to add a chart, the order holds and there is no "Add a chart"', () => {
    const order = chartFirstOrderOf(
      itemsOf(['engagedViews', 'charts', 'revenue', 'impressions', 'ctr']),
      ['engagedViews'],
      ['engagedViews', 'views'],
    )

    expect(typesOf(order)).toEqual(['engagedViews', 'charts', 'revenue', 'impressions', 'ctr'])
    expect(order?.addChartKey).toBeNull()

    // When any one of them can, "Add a chart" heads the first, which need not be the one that can.
    const some = chartFirstOrderOf(
      itemsOf(['engagedViews', 'charts', 'revenue', 'watchTime']),
      ['engagedViews'],
      ['engagedViews', 'watchTime'],
    )

    expect(typesOf(some)).toEqual(['engagedViews', 'charts', 'revenue', 'watchTime'])
    expect(some?.addChartKey).toBe('2')
  })

  test('a layout with no charts card, or with every chart off, keeps its saved order', () => {
    const noCharts = everything.filter(({ type }) => type !== 'charts')

    expect(chartFirstOrderOf(noCharts, ['engagedViews'], chartCards)).toBeNull()
    expect(chartFirstOrderOf(everything, [], chartCards)).toBeNull()
  })
})

describe('SummaryGrid with "Add a chart" (stillstats#571)', () => {
  test('draws the heading as its own child before the item it names, and nowhere else', () => {
    const items = placementsOf([
      { key: '0', index: 0, type: 'views' as const, width: 4, rows: 1 },
      { key: '1', index: 1, type: 'revenue' as const, width: 4, rows: 1 },
    ])

    const grid: ComponentProps<typeof SummaryGrid> = {
      items,
      children: ({ type }) => type,
      addChart: { before: '1', heading: 'Add a chart' },
    }
    const markup = renderToStaticMarkup(createElement(SummaryGrid, grid))

    expect(markup).toMatch(
      /^<div class="summary-grid"><div data-card-type="views"[^>]*>views<\/div><h2 class="summary-add-chart">Add a chart<\/h2><div data-card-type="revenue"/,
    )
  })
})
