/**
 * A metric the screens can show, under the key the code already gives it: the chart card and the
 * video list's column name watch time `watchTime`.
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

/** The columns of the channel summary's grid on a wide screen, the widest any card can be. */
export const gridColumns = 12

/** The format of a stored layout. A later change to the shape gets a new version and a reader. */
export const layoutFormatVersion = 1

/**
 * What one card type is: the metrics it puts in the metric set, none for a card that shows no
 * metric of its own, and its minimum width in columns. Its widest is the whole row.
 */
export interface CardTypeDefinition {
  readonly metrics: readonly Metric[]
  readonly minWidth: number
}

/**
 * The card catalog: every card a layout can hold, under its key. The engaged views card puts views,
 * subscribers gained and average view duration in the set beside engaged views, as the summary has
 * no card of their own yet (stillstats#126 assumptions). The minimum widths are provisional until
 * the grid is built (stillstats#127).
 */
export const cardTypes = {
  engagedViews: {
    metrics: ['engagedViews', 'views', 'subscribersGained', 'averageViewDuration'],
    minWidth: 3,
  },
  watchTime: { metrics: ['watchTime'], minWidth: 3 },
  revenue: { metrics: ['revenue'], minWidth: 3 },
  impressions: { metrics: ['impressions'], minWidth: 3 },
  ctr: { metrics: ['ctr'], minWidth: 3 },
  getMoreViews: { metrics: [], minWidth: 2 },
  charts: { metrics: [], minWidth: 6 },
  numbersTable: { metrics: [], minWidth: 6 },
} as const satisfies Record<string, CardTypeDefinition>
export type CardType = keyof typeof cardTypes

/** The keys of the built-in layouts, the ones the app defines in code. */
export const builtInLayoutKeys = ['everything', 'revenue_only'] as const
export type BuiltInLayoutKey = (typeof builtInLayoutKeys)[number]

/** One card of a layout: its type and its width in columns, from the type's minimum to the row. */
export interface LayoutCard {
  type: CardType
  width: number
}

/**
 * A layout: the channel summary's cards in order, the Audience and Retention switches, the format
 * version, and where it came from, a built-in layout's key, or none for one built from nothing.
 * The metric set is never stored: it is read from the metric cards the layout holds.
 */
export interface Layout {
  version: typeof layoutFormatVersion
  cards: LayoutCard[]
  audience: boolean
  retention: boolean
  from?: { builtIn: BuiltInLayoutKey }
}

/** The most cards a layout holds, which keeps a stored layout small. */
export const maxLayoutCards = 32

/**
 * The built-in layouts. Everything holds every card the summary shows today, with Audience and
 * Retention on; Revenue only holds the revenue card, "Get more views", the charts and the numbers
 * table, with both off. Each is applied by copying it (`appliedCopyOf`), so a later change here
 * moves no creator's cards. The widths are provisional until the grid is built (stillstats#127),
 * and migration 0051 writes the same layouts as JSON.
 */
export const builtInLayouts: Readonly<Record<BuiltInLayoutKey, Readonly<Layout>>> = {
  everything: {
    version: layoutFormatVersion,
    cards: [
      { type: 'engagedViews', width: 4 },
      { type: 'watchTime', width: 4 },
      { type: 'revenue', width: 4 },
      { type: 'impressions', width: 6 },
      { type: 'ctr', width: 6 },
      { type: 'getMoreViews', width: 3 },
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
      { type: 'getMoreViews', width: 3 },
      { type: 'charts', width: 12 },
      { type: 'numbersTable', width: 12 },
    ],
    audience: false,
    retention: false,
    from: { builtIn: 'revenue_only' },
  },
}

/** A copy of a built-in layout, as applying it stores one: nothing in it is shared with the definition. */
export function appliedCopyOf(key: BuiltInLayoutKey): Layout {
  return structuredClone(builtInLayouts[key]) as Layout
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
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

function isSource(value: unknown): value is Layout['from'] {
  return (
    isPlainObject(value) &&
    hasOnlyKeys(value, ['builtIn']) &&
    (builtInLayoutKeys as readonly unknown[]).includes(value.builtIn)
  )
}

/**
 * Whether `value` is a layout in exactly the stored shape: format version 1, at most 32 cards of
 * known types, each a whole number of columns from its type's minimum to the row, both switches
 * booleans, and either no source or a built-in layout's key. A key the shape does not name is
 * refused.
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
