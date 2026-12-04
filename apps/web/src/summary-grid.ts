import { type CardType, cardTypes, gridColumns, type Layout } from '@creator-analytics/api-types'
import type { Card } from './cards.ts'
import type { SummaryView } from './channel-summary.ts'

/**
 * One child of the channel summary's grid (stillstats#127): a card of the layout, its type, its
 * width in columns and its height in rows, with the built card a metric card or the Subscribers
 * card draws; or the notes under the cards, a whole row.
 */
export interface SummaryGridItem {
  /**
   * The layout card's index, so the same card type twice gives two items, or in edit mode the
   * draft's key for the card, which stays with it as it moves; `notes` for the notes.
   */
  key: string
  type: CardType | 'notes'
  /** The card's index in the layout; none for the notes. */
  index?: number
  width: number
  rows: number
  /** The card a metric card or the Subscribers card draws. */
  card?: Card
}

/** A grid item at its place: its start column and start row, from 1. */
export type Placed<Item> = Item & { column: number; row: number }

function isMetricCard(type: CardType): boolean {
  return cardTypes[type].group === 'metric'
}

function itemOf(
  type: CardType,
  width: number,
  index: number,
  key = String(index),
): SummaryGridItem {
  return { key, type, width, rows: cardTypes[type].rows, index }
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
 * type; the view builds one for every metric card the layout holds, the history cards on a channel
 * with no stored history included (stillstats#133), and one it has none for is left out. The
 * Subscribers card carries the view's Subscribers card, in every metric set (stillstats#152). The
 * notes under the cards, when any shows, are one whole row just before the first charts or numbers
 * table card, or last with neither, where the summary had them between "Get more views" and the
 * charts.
 * In edit mode (`edit`, stillstats#129) each card's key is the draft's.
 */
export function summaryGridOf(
  layout: Readonly<Layout>,
  view: Pick<
    FiguresView,
    'cards' | 'subscribersCard' | 'currencyNote' | 'noFormatNote' | 'historyNote' | 'purgeNote'
  >,
  edit?: { keys: readonly string[] },
): Placed<SummaryGridItem>[] {
  const items: SummaryGridItem[] = []
  layout.cards.forEach(({ type, width }, index) => {
    const item = itemOf(type, width, index, edit?.keys[index])
    if (type === 'subscribers') {
      items.push({ ...item, card: view.subscribersCard })
      return
    }
    if (!isMetricCard(type)) {
      items.push(item)
      return
    }
    const card = view.cards.find((each) => each.type === type)
    if (card) items.push({ ...item, card })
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
 * every card of the layout, as the landed grid draws every one (stillstats#133).
 */
export function summaryPlacesOf(layout: Readonly<Layout>): Placed<SummaryGridItem>[] {
  return placementsOf(layout.cards.map(({ type, width }, index) => itemOf(type, width, index)))
}
