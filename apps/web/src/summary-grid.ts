import { type CardType, cardTypes, gridColumns, type Layout } from '@creator-analytics/api-types'
import type { SummaryCard, SummaryView } from './channel-summary.ts'

/**
 * One child of the channel summary's grid (stillstats#127): a card of the layout, its type, its
 * width in columns and its height in rows, with the built card a metric card draws; or the notes
 * under the cards, a whole row.
 */
export interface SummaryGridItem {
  /** The layout card's index, so the same card type twice gives two items; `notes` for the notes. */
  key: string
  type: CardType | 'notes'
  width: number
  rows: number
  /** The card a metric card draws. */
  card?: SummaryCard
}

/** A grid item at its place: its start column and start row, from 1. */
export type Placed<Item> = Item & { column: number; row: number }

/** The history cards, which show only for a channel whose answer carries a stored history. */
const historyCardTypes: readonly CardType[] = ['impressions', 'ctr']

function isMetricCard(type: CardType): boolean {
  return cardTypes[type].group === 'metric'
}

function itemOf(type: CardType, width: number, index: number): SummaryGridItem {
  return { key: String(index), type, width, rows: cardTypes[type].rows }
}

/**
 * Each item at its place on the 12-column grid. The items flow in order and wrap: one starts a new
 * row when it does not fit in the columns left in the row, or when its height in rows differs from
 * the row's items, so "Get more views", one row high, sits under a lone revenue card, not beside it.
 * A row's next row starts after its height. #129 and #130 move a card by this one rule.
 */
export function placementsOf<Item extends { width: number; rows: number }>(
  items: readonly Item[],
): Placed<Item>[] {
  let column = 1
  let row = 1
  // The height of the row's items, 0 while the row is empty.
  let rowRows = 0
  return items.map((item) => {
    const width = Math.min(item.width, gridColumns)
    if (rowRows !== 0 && (column + width - 1 > gridColumns || item.rows !== rowRows)) {
      row += rowRows
      column = 1
      rowRows = 0
    }
    const placed = { ...item, column, row }
    column += width
    rowRows = item.rows
    return placed
  })
}

type FiguresView = Extract<SummaryView, { kind: 'figures' }>

/**
 * The summary's grid for the current layout and the summary's view: the layout's cards in its
 * order, each at its stored width and at its place. A metric card carries the view's card of its
 * type, and one the view has none for, a history card on a channel with no stored history, is left
 * out. The notes under the cards, when any shows, are one whole row just before the first charts or
 * numbers table card, or last with neither, where the summary had them between "Get more views" and
 * the charts.
 */
export function summaryGridOf(
  layout: Readonly<Layout>,
  view: Pick<FiguresView, 'cards' | 'currencyNote' | 'noFormatNote' | 'historyNote' | 'purgeNote'>,
): Placed<SummaryGridItem>[] {
  const items: SummaryGridItem[] = []
  layout.cards.forEach(({ type, width }, index) => {
    if (!isMetricCard(type)) {
      items.push(itemOf(type, width, index))
      return
    }
    const card = view.cards.find((each) => each.type === type)
    if (card) items.push({ ...itemOf(type, width, index), card })
  })
  const { currencyNote, noFormatNote, historyNote, purgeNote } = view
  if (currencyNote || noFormatNote || historyNote || purgeNote) {
    const notes: SummaryGridItem = { key: 'notes', type: 'notes', width: gridColumns, rows: 1 }
    const charts = items.findIndex(({ type }) => type === 'charts' || type === 'numbersTable')
    items.splice(charts === -1 ? items.length : charts, 0, notes)
  }
  return placementsOf(items)
}

/**
 * The places the summary's placeholder holds for the current layout, at the landed grid's places:
 * every card of the layout but the history cards, as it cannot tell before the answer whether the
 * channel has a stored history.
 */
export function summaryPlacesOf(layout: Readonly<Layout>): Placed<SummaryGridItem>[] {
  return placementsOf(
    layout.cards.flatMap(({ type, width }, index) =>
      historyCardTypes.includes(type) ? [] : [itemOf(type, width, index)],
    ),
  )
}
