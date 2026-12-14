import type { Card } from '../../../../apps/web/src/cards.ts'
import type { SummaryView } from '../../../../apps/web/src/channel-summary.ts'
import {
  type CardType,
  cardTypes,
  gridColumns,
  isMetricCard,
  type Layout,
} from '../../../../packages/api-types/src/index.ts'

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

/**
 * A grid item at its place: its start column and start row, from 1, and the height in rows of the
 * row it sits in, its tallest item's, which the item is drawn at (stillstats#254).
 */
export type Placed<Item> = Item & { column: number; row: number; rowRows: number }

function itemOf(
  type: CardType,
  width: number,
  index: number,
  key = String(index),
): SummaryGridItem {
  return { key, type, width, rows: cardTypes[type].rows, index }
}

/**
 * Whether a card of this type shares a row with cards of other heights: a metric card or the
 * Subscribers card (stillstats#254).
 */
function sharesRowOf(type: CardType | 'notes'): boolean {
  return type === 'subscribers' || (type !== 'notes' && isMetricCard(type))
}

/**
 * Each item at its place on the 12-column grid. The items flow in order and wrap: one starts a new
 * row when it does not fit in the columns left in the row, or when its height in rows differs from
 * a row item's, unless it and every item in the row are metric cards or the Subscribers card
 * (stillstats#254). So "Get more views", one row high, sits under a lone revenue card, not beside
 * it. A row is as tall as its tallest item, and its next row starts after it. #129 and #130 move a
 * card by this one rule.
 */
export function placementsOf<
  Item extends { type: CardType | 'notes'; width: number; rows: number },
>(items: readonly Item[]): Placed<Item>[] {
  const placed: Placed<Item>[] = []
  let column = 1
  let row = 1
  // The row's items at their places, empty before the first.
  let rowItems: Placed<Item>[] = []
  // Gives each of the row's items the row's height, its tallest item's, and returns it.
  const closeRow = () => {
    const rowRows = Math.max(...rowItems.map((each) => each.rows))
    for (const each of rowItems) each.rowRows = rowRows
    return rowRows
  }
  for (const item of items) {
    const width = Math.min(item.width, gridColumns)
    const joins =
      rowItems.every((each) => each.rows === item.rows) ||
      (sharesRowOf(item.type) && rowItems.every((each) => sharesRowOf(each.type)))
    if (rowItems.length > 0 && (column + width - 1 > gridColumns || !joins)) {
      row += closeRow()
      column = 1
      rowItems = []
    }
    const each = { ...item, column, row, rowRows: item.rows }
    placed.push(each)
    rowItems.push(each)
    column += width
  }
  if (rowItems.length > 0) closeRow()
  return placed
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
 * charts. With `notesRow` false, as with `release_summary_rhythm` on (stillstats#255), the grid
 * holds no notes item: the notes are on their cards and the purge note follows the grid.
 * In edit mode (`edit`, stillstats#129) each card's key is the draft's.
 */
export function summaryGridOf(
  layout: Readonly<Layout>,
  view: Pick<
    FiguresView,
    'cards' | 'subscribersCard' | 'currencyNote' | 'noFormatNote' | 'historyNote' | 'purgeNote'
  >,
  edit?: { keys: readonly string[] },
  { notesRow = true }: { notesRow?: boolean } = {},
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
  if (notesRow && (currencyNote || noFormatNote || historyNote || purgeNote)) {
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
