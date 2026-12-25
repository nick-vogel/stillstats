import {
  type CardType,
  type ChartCard,
  cardTypes,
  gridColumns,
  isMetricCard,
  type Layout,
} from '@creator-analytics/api-types'
import type { Card } from './cards.ts'
import type { SummaryView } from './channel-summary.ts'
import { cardChartsOf } from './metric-charts.ts'

/**
 * One child of the channel summary's grid (stillstats#127): a card of the layout, its type, its
 * width in columns and its height in rows, with the built card a metric card or the Subscribers
 * card draws.
 */
export interface SummaryGridItem {
  /**
   * The layout card's index, so the same card type twice gives two items, or in edit mode the
   * draft's key for the card, which stays with it as it moves.
   */
  key: string
  type: CardType
  /** The card's index in the layout. */
  index: number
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

/**
 * The layout card of `type` as a grid item, at the catalog's height in rows. A metric card's or the
 * Subscribers card's height the stylesheet sets by its type, so its row, one track the grid grows
 * to its content, is as tall as its tallest card (stillstats#257).
 */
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
function sharesRowOf(type: CardType): boolean {
  return type === 'subscribers' || isMetricCard(type)
}

/**
 * Whether the charts and the numbers table draw anything outside edit mode, by their card type
 * (stillstats#163): the landed grid gives what its answer's days carry, and the placeholder what the
 * page expects of them. In Revenue only with no revenue, neither draws.
 */
export type SectionsDrawn = Partial<Record<CardType, boolean>>

/**
 * Each item at its place on the 12-column grid. The items flow in order and wrap: one starts a new
 * row when it does not fit in the columns left in the row, or when it does not join the row. A
 * metric card or the Subscribers card joins a row of those alone, whatever their heights
 * (stillstats#254); any other item, "Get more views", the charts or the numbers table, joins a row of those alone, and only at its height (stillstats#257). So "Get more views" sits under
 * a lone revenue card, not beside it, at any height, and beside the charts of its height. A row is
 * as tall as its tallest item, and its next row starts after it. #129 and #130 move a card by this
 * one rule. An item `drawn` says draws nothing is left out, so it takes no row (stillstats#163).
 */
export function placementsOf<Item extends { type: CardType; width: number; rows: number }>(
  items: readonly Item[],
  drawn: SectionsDrawn = {},
): Placed<Item>[] {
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
    if (drawn[item.type] === false) continue
    const width = Math.min(item.width, gridColumns)
    const joins = sharesRowOf(item.type)
      ? rowItems.every((each) => sharesRowOf(each.type))
      : rowItems.every((each) => !sharesRowOf(each.type) && each.rows === item.rows)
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
 * grid holds no notes: they are on their cards, and the purge note follows the grid (stillstats#255).
 * In edit mode (`edit`, stillstats#129) each card's key is the draft's, and the caller gives no
 * `drawn`, so the creator can move or remove a card that draws nothing.
 */
export function summaryGridOf(
  layout: Readonly<Layout>,
  view: Pick<FiguresView, 'cards' | 'subscribersCard'>,
  edit?: { keys: readonly string[] },
  drawn?: SectionsDrawn,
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
  return placementsOf(items, drawn)
}

/**
 * The places the summary's placeholder holds for the current layout, at the landed grid's places
 * and heights: every card of the layout, as the landed grid draws every one (stillstats#133, #257),
 * but one the page expects to draw nothing (`drawn`).
 */
export function summaryPlacesOf(
  layout: Readonly<Layout>,
  drawn?: SectionsDrawn,
): Placed<SummaryGridItem>[] {
  return placementsOf(
    layout.cards.map(({ type, width }, index) => itemOf(type, width, index)),
    drawn,
  )
}

/**
 * The heading over the metric cards whose chart a press adds, on a phone with the channel screen in
 * chart-first order (stillstats#571). Draft, for Nick's word-for-word approval on its pull request.
 */
export const addChartHeading = 'Add a chart'

/**
 * The channel summary's order on a phone with `release_phone_controls` on (stillstats#571, #568's
 * decision 3, `docs/research/filters-and-controls.md`, "C. Chart first"): the cards whose chart is
 * among `shown`, the charted figures, in the layout's order, then the charts card; then the other
 * metric cards, each in the layout's order, which "Add a chart" heads (`addChartKey`, the first of
 * them) when any one of them has a chart among `available`, the charts that can draw, and null when
 * none can, as revenue before consent or impressions before the stored history starts; then every other card, the Subscribers total, "Get more views" and
 * the numbers table, in the layout's order. A card is charted when any of its charts shows: the
 * revenue card with RPM, the Subscribers card with net subscribers. A chart shown with no card of
 * its own in the layout puts the charts card first. A layout with no charts card, or with every
 * chart off (`shown` empty), keeps its saved order: null. The items keep their placements, which
 * the stylesheet reads from 40rem alone, where this order never applies. No layout data changes.
 */
export function chartFirstOrderOf<Item extends { type: CardType; key: string }>(
  items: readonly Item[],
  shown: readonly ChartCard[],
  available: readonly ChartCard[],
): { items: Item[]; addChartKey: string | null } | null {
  if (shown.length === 0 || !items.some(({ type }) => type === 'charts')) return null
  const charted = ({ type }: Item) => cardChartsOf(type).some((chart) => shown.includes(chart))
  const lead = items.filter(charted)
  const charts = items.filter(({ type }) => type === 'charts')
  const add = items.filter((item) => !charted(item) && isMetricCard(item.type))
  const rest = items.filter(
    (item) => !charted(item) && item.type !== 'charts' && !isMetricCard(item.type),
  )
  const addable = add.some(({ type }) =>
    cardChartsOf(type).some((chart) => available.includes(chart)),
  )
  return {
    items: [...lead, ...charts, ...add, ...rest],
    addChartKey: addable ? (add[0]?.key ?? null) : null,
  }
}
