/**
 * A metric the screens can show, under the key the code already gives it: the chart card and the
 * video list's column name watch time `watchTime`. `averageViewPercentage` is the channel
 * summary's Average viewed card's alone (stillstats#634): the video list and one video's screen
 * show their own "Average viewed" by `averageViewDuration`, never by it, and Retention shows each
 * video's own whatever the metric set.
 */
export type Metric =
  | 'engagedViews'
  | 'views'
  | 'watchTime'
  | 'revenue'
  | 'subscribersGained'
  | 'impressions'
  | 'ctr'
  | 'averageViewDuration'
  | 'averageViewPercentage'

/** The columns of the channel summary's grid on a wide screen, the widest any card can be. */
export const gridColumns = 12

/** The format of a stored layout. A later change to the shape gets a new version and a reader. */
export const layoutFormatVersion = 1

/**
 * The groups "Add card" offers the card types in. The analysis group joins with its first card.
 * The Subscribers group, after the `metric` group, is named for the Subscribers card
 * (stillstats#152). A card's group places it in "Add card" alone: a metric card is one that
 * declares a metric, whatever its group (stillstats#243).
 */
export const cardGroups = [
  'metric',
  'subscribers',
  'charts',
  'numbersTable',
  'getMoreViews',
] as const
export type CardGroup = (typeof cardGroups)[number]

/**
 * What one card type is: the metrics it puts in the metric set, none for a card that shows no
 * metric of its own, its group for "Add card", its minimum width in columns, and its fixed height
 * in the grid's rows. Its widest is the whole row. A metric card, one that declares a metric,
 * shows the first of its `metrics`.
 */
export interface CardTypeDefinition {
  readonly metrics: readonly Metric[]
  readonly group: CardGroup
  readonly minWidth: number
  readonly rows: number
}

/**
 * The card catalog: every card a layout can hold, under its key. Each metric card puts its own
 * metric alone in the set and shows it (stillstats#133). Every card is 1 row high, a row the grid
 * grows to its content (stillstats#127): the stylesheet sets a metric card's and the Subscribers
 * card's height by its type, and the row is as tall as its tallest card (stillstats#257). "Get more views" is at least 3 columns wide, so its one line never wraps. The
 * Subscribers card shows the channel's subscriber total and declares no metric, so it changes no
 * metric set; it is as small and as high as a metric card (stillstats#152). "Add card" lists each
 * group's cards in this order.
 */
export const cardTypes = {
  engagedViews: { metrics: ['engagedViews'], group: 'metric', minWidth: 3, rows: 1 },
  watchTime: { metrics: ['watchTime'], group: 'metric', minWidth: 3, rows: 1 },
  revenue: { metrics: ['revenue'], group: 'metric', minWidth: 3, rows: 1 },
  views: { metrics: ['views'], group: 'metric', minWidth: 3, rows: 1 },
  averageViewDuration: { metrics: ['averageViewDuration'], group: 'metric', minWidth: 3, rows: 1 },
  // YouTube's own average view percentage for the channel, Average viewed (stillstats#634).
  averageViewPercentage: {
    metrics: ['averageViewPercentage'],
    group: 'metric',
    minWidth: 3,
    rows: 1,
  },
  impressions: { metrics: ['impressions'], group: 'metric', minWidth: 3, rows: 1 },
  ctr: { metrics: ['ctr'], group: 'metric', minWidth: 3, rows: 1 },
  subscribers: { metrics: [], group: 'subscribers', minWidth: 3, rows: 1 },
  subscribersGained: {
    metrics: ['subscribersGained'],
    group: 'subscribers',
    minWidth: 3,
    rows: 1,
  },
  getMoreViews: { metrics: [], group: 'getMoreViews', minWidth: 3, rows: 1 },
  charts: { metrics: [], group: 'charts', minWidth: 6, rows: 1 },
  numbersTable: { metrics: [], group: 'numbersTable', minWidth: 6, rows: 1 },
} as const satisfies Record<string, CardTypeDefinition>
export type CardType = keyof typeof cardTypes

/** The metric cards: the card types that declare a metric, each named by the metric it shows. */
export type MetricCardType = {
  [Type in CardType]: (typeof cardTypes)[Type]['metrics'] extends readonly [] ? never : Type
}[CardType]

/** Whether a card type is a metric card: one that declares a metric, whatever its group. */
export function isMetricCard(type: CardType): type is MetricCardType {
  return cardTypes[type].metrics.length > 0
}

/** The keys of the built-in layouts, the ones the app defines in code. */
export const builtInLayoutKeys = ['everything', 'revenue_only'] as const
export type BuiltInLayoutKey = (typeof builtInLayoutKeys)[number]

/** One card of a layout: its type and its width in columns, from the type's minimum to the row. */
export interface LayoutCard {
  type: CardType
  width: number
}

/**
 * Where a layout came from: a built-in layout's key, or the id of a saved layout the creator
 * applied or saved it as (stillstats#131). The id may name a saved layout since deleted.
 */
export type LayoutSource = { builtIn: BuiltInLayoutKey } | { saved: string }

/**
 * A layout: the channel summary's cards in order, the Audience and Retention switches, the format
 * version, and where it came from, a built-in layout or a saved layout, or none for one built from
 * nothing. The metric set is never stored: it is read from the metric cards the layout holds.
 */
export interface Layout {
  version: typeof layoutFormatVersion
  cards: LayoutCard[]
  audience: boolean
  retention: boolean
  from?: LayoutSource
}

/** The built-in layout's key the layout came from, or undefined for any other source or none. */
export function builtInSourceOf(layout: Layout | undefined): BuiltInLayoutKey | undefined {
  const from = layout?.from
  return from && 'builtIn' in from ? from.builtIn : undefined
}

/** The id of the saved layout the layout came from, or undefined for any other source or none. */
export function savedSourceOf(layout: Layout | undefined): string | undefined {
  const from = layout?.from
  return from && 'saved' in from ? from.saved : undefined
}

/** The most cards a layout holds, which keeps a stored layout small. */
export const maxLayoutCards = 32

/**
 * The built-in layouts. Everything holds every card, so every metric, with Audience and Retention
 * on; Revenue only holds the revenue card, "Get more views", the charts and the numbers table, with
 * both off. Each is applied by copying it (`appliedCopyOf`), so a later change here moves no
 * creator's cards. The widths draw the summary the "Get more views" fix left (stillstats#123,
 * stillstats#127), with a row of the views, subscribers gained and average view duration cards
 * under its first (stillstats#133): those six and "Get more views" a third of the row each, and the
 * charts and the numbers table the whole row. Impressions, CTR and the Subscribers card
 * (stillstats#152) make a row of thirds. The Average viewed card (stillstats#634) follows average
 * view duration at a third, so impressions and CTR share its row and the Subscribers card takes
 * one of its own. Migration 0051 wrote these layouts as JSON before the Subscribers card, with
 * impressions and CTR half each; a stored copy keeps what it was given.
 */
export const builtInLayouts: Readonly<Record<BuiltInLayoutKey, Readonly<Layout>>> = {
  everything: {
    version: layoutFormatVersion,
    cards: [
      { type: 'engagedViews', width: 4 },
      { type: 'watchTime', width: 4 },
      { type: 'revenue', width: 4 },
      { type: 'views', width: 4 },
      { type: 'subscribersGained', width: 4 },
      { type: 'averageViewDuration', width: 4 },
      { type: 'averageViewPercentage', width: 4 },
      { type: 'impressions', width: 4 },
      { type: 'ctr', width: 4 },
      { type: 'subscribers', width: 4 },
      { type: 'getMoreViews', width: 4 },
      { type: 'charts', width: 12 },
      { type: 'numbersTable', width: 12 },
    ],
    audience: true,
    retention: true,
    from: { builtIn: 'everything' },
  },
  revenue_only: {
    version: layoutFormatVersion,
    cards: [
      { type: 'revenue', width: 4 },
      { type: 'getMoreViews', width: 4 },
      { type: 'charts', width: 12 },
      { type: 'numbersTable', width: 12 },
    ],
    audience: false,
    retention: false,
    from: { builtIn: 'revenue_only' },
  },
}

/**
 * A copy of a built-in layout, as applying it or a reset stores one: nothing in it is shared with
 * the definition.
 */
export function appliedCopyOf(key: BuiltInLayoutKey): Layout {
  return structuredClone(builtInLayouts[key]) as Layout
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasOnlyKeys(value: Record<string, unknown>, required: string[], optional: string[] = []) {
  const keys = Object.keys(value)
  return (
    required.every((key) => Object.hasOwn(value, key)) &&
    keys.every((key) => required.includes(key) || optional.includes(key))
  )
}

function isCardType(value: unknown): value is CardType {
  return typeof value === 'string' && Object.hasOwn(cardTypes, value)
}

function isLayoutCard(value: unknown): value is LayoutCard {
  if (!isPlainObject(value) || !hasOnlyKeys(value, ['type', 'width'])) return false
  const { type, width } = value
  return (
    isCardType(type) &&
    typeof width === 'number' &&
    Number.isInteger(width) &&
    width >= cardTypes[type].minWidth &&
    width <= gridColumns
  )
}

// A saved layout's id as the API gives it: a UUID in lower case.
const savedLayoutIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function isSource(value: unknown): value is LayoutSource {
  if (!isPlainObject(value)) return false
  if (hasOnlyKeys(value, ['builtIn'])) {
    return (builtInLayoutKeys as readonly unknown[]).includes(value.builtIn)
  }
  return (
    hasOnlyKeys(value, ['saved']) &&
    typeof value.saved === 'string' &&
    savedLayoutIdPattern.test(value.saved)
  )
}

/**
 * Whether `value` is a layout in exactly the stored shape: format version 1, at most 32 cards of
 * known types, each a whole number of columns from its type's minimum to the row, both switches
 * booleans, and either no source, a built-in layout's key, or a saved layout's id. A key the shape
 * does not name is refused.
 */
export function isLayout(value: unknown): value is Layout {
  if (!isPlainObject(value)) return false
  if (!hasOnlyKeys(value, ['version', 'cards', 'audience', 'retention'], ['from'])) return false
  const { version, cards, audience, retention, from } = value
  return (
    version === layoutFormatVersion &&
    Array.isArray(cards) &&
    cards.length <= maxLayoutCards &&
    cards.every(isLayoutCard) &&
    typeof audience === 'boolean' &&
    typeof retention === 'boolean' &&
    (!Object.hasOwn(value, 'from') || isSource(from))
  )
}
