// Limits: these tests place items of made-up heights, as every metric card and the Subscribers card
// is 1 row in the card catalog (stillstats#257, #259), whose heights by type the stylesheet sets, so
// no real layout shows a row of two heights. The heights Chrome draws are held in the browser walk.
// The grid's test renders its first markup through React's server renderer, so it shows the custom
// properties the stylesheet places a card by, not where Chrome draws it.

import {
  appliedCopyOf,
  type BuiltInLayoutKey,
  cardTypes,
  isMetricCard,
  type Layout,
  type MetricCardType,
} from '@creator-analytics/api-types'
import { type ComponentProps, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { SummaryGrid } from './SummaryGrid.tsx'
import { placementsOf, summaryGridOf, summaryPlacesOf } from './summary-grid.ts'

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
      ['impressions', 3, 1, 1],
      ['ctr', 3, 1, 1],
      ['subscribers', 3, 1, 1],
      ['getMoreViews', 4, 1, 1],
      ['charts', 5, 1, 1],
      ['numbersTable', 6, 1, 1],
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
