// Limits: these tests place items of made-up heights, as every metric card and the Subscribers card
// is 3 rows in the card catalog, so no real layout shows a row of two heights yet. The places the
// built-in layouts, the stub's saved layout and edit mode give are held in app.test.ts and the
// browser walk. The grid's test renders its first markup through React's server renderer, so it
// shows the custom properties the stylesheet places a card by, not where Chrome draws it.

import { type ComponentProps, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { SummaryGrid } from './SummaryGrid.tsx'
import { placementsOf } from './summary-grid.ts'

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

describe('SummaryGrid', () => {
  test("draws a card shorter than its row at the row's height", () => {
    const items = placementsOf([
      { key: '0', type: 'views' as const, width: 4, rows: 3 },
      { key: '1', type: 'revenue' as const, width: 4, rows: 2 },
    ])

    // Each child holds its card type.
    const grid: ComponentProps<typeof SummaryGrid> = { items, children: ({ type }) => type }
    const markup = renderToStaticMarkup(createElement(SummaryGrid, grid))

    expect(markup).toContain(
      '<div data-card-type="revenue" style="--card-width:4;--card-rows:3;--card-column:5;--card-row:1">',
    )
  })
})
