import {
  builtInLayouts,
  builtInSourceOf,
  type CardGroup,
  type CardType,
  cardGroups,
  cardTypes,
  gridColumns,
  type Layout,
  savedSourceOf,
} from '@creator-analytics/api-types'
import { cardLabels } from './cards.ts'
import { historyText } from './history.ts'
import { audienceLinkText, retentionLinkText } from './sidebar.ts'
import { getMoreViewsText } from './studio-links.ts'

// Edit mode (stillstats#129): the channel summary's state in which the creator adds, removes,
// moves and resizes the layout's cards, and sets the Audience and Retention switches. "Add card"
// and "Done" are the spec's own words (stillstats#122). The rest of this copy is drafted for
// stillstats#129, for Nick's word-for-word approval: the names a card type has in "Add card" and on
// its remove control, beyond the cards' own labels, the group labels, the bar's name, the cards'
// keyboard instructions and the live region's sentences.
export const addCardText = 'Add card'
export const editDoneText = 'Done'
// The spec's words for the bar's two saves (stillstats#122, stillstats#131).
export const saveLayoutText = 'Save layout'
export const saveAsNewLayoutText = 'Save as new layout'
export const editBarLabel = 'Editing layout'
export const editInstructions =
  'Arrow keys move the card. Shift and the left or right arrow change its width.'
export const cardGroupLabels: Record<CardGroup, string> = {
  metric: 'Metric cards',
  // Drafted for stillstats#152, for Nick's approval word for word: named after the Subscribers
  // card, as the other groups outside the metric cards are named after theirs.
  subscribers: 'Subscribers',
  charts: 'Charts',
  numbersTable: 'Numbers table',
  getMoreViews: 'Get more views',
}
// The metric cards' names are their own labels, approved with the cards; "Get more views" is the
// link's own text.
const cardNames: Record<CardType, string> = {
  engagedViews: cardLabels.engagedViews,
  watchTime: cardLabels.watchHours,
  revenue: cardLabels.estimatedRevenue,
  views: cardLabels.views,
  subscribersGained: cardLabels.subscribersGained,
  averageViewDuration: cardLabels.averageViewDuration,
  averageViewPercentage: cardLabels.averageViewPercentage,
  impressions: historyText.impressions,
  ctr: historyText.ctr,
  subscribers: cardLabels.subscribers,
  getMoreViews: getMoreViewsText,
  charts: 'Charts',
  numbersTable: 'Numbers table',
}
// The nav's own link texts name the switches, as they take those links out of it and back.
export const editScreenNames = { audience: audienceLinkText, retention: retentionLinkText }

/** The name a card type has in "Add card", on its remove control and in the live region. */
export function cardNameOf(type: CardType): string {
  return cardNames[type]
}

/** The name of a card's remove control. */
export function removeCardLabelOf(type: CardType): string {
  return `Remove ${cardNameOf(type)}`
}

/** The name a focusable card has in edit mode: its card name and its place. */
export function editCardLabelOf(type: CardType, place: number, count: number): string {
  return `${cardNameOf(type)}, place ${place} of ${count}`
}

/**
 * The window width edit mode is offered from, where the summary's grid has its 12 columns
 * (stillstats#129, #194): 48rem, and 60rem beside the open sidebar. There the screen is the 40rem the
 * columns take (app.css) from a window about 58.7rem wide, or 59.9rem with a 17px scrollbar.
 */
export const editOfferedQueryOf = (besideOpenSidebar: boolean): string =>
  `(min-width: ${besideOpenSidebar ? 60 : 48}rem)`

/**
 * The layout being edited, and one stable key per card, in the layout's order, so a moved card
 * keeps its React key and its focus. `nextKey` is the key the next added card takes.
 */
export interface EditDraft {
  layout: Layout
  keys: string[]
  nextKey: number
}

/** A draft after one edit, the sentence the live region says, and the card focus goes to. */
export interface Edited {
  draft: EditDraft
  announcement: string
  /** The key of the card focus goes to, or null for "Add card". */
  focus: string | null
}

/** A draft of `layout`, a copy of it, so nothing in it is shared with the saved preferences. */
export function editDraftOf(layout: Readonly<Layout>): EditDraft {
  const copy = structuredClone(layout) as Layout
  return {
    layout: copy,
    keys: copy.cards.map((_, index) => `card-${index}`),
    nextKey: copy.cards.length,
  }
}

/** What a move and a resize both say: the card's place and its width (stillstats#174). */
function placeAndWidthOf(draft: EditDraft, index: number): string {
  const { cards } = draft.layout
  const card = cards[index]
  if (!card) return ''
  return `${cardNameOf(card.type)}, place ${index + 1} of ${cards.length}, ${card.width} of ${gridColumns} columns wide.`
}

function withCards(draft: EditDraft, cards: Layout['cards'], keys: string[]): EditDraft {
  return { ...draft, layout: { ...draft.layout, cards }, keys }
}

/**
 * The card at `index` taken out of its place and put at place `to` (stillstats#130), the cards
 * between shifting one place toward the one it left, each key travelling with its card. A drag drops
 * a card this way, so a drag from place 1 to place 3 makes the layout two moves later make. A place
 * past either end, or its own place, moves nothing, and the live region says its place and width again.
 */
export function movedTo(draft: EditDraft, index: number, to: number): Edited {
  const key = draft.keys[index] ?? null
  const count = draft.layout.cards.length
  if (index < 0 || index >= count || to < 0 || to >= count || to === index) {
    return { draft, announcement: placeAndWidthOf(draft, index), focus: key }
  }
  const cards = [...draft.layout.cards]
  const keys = [...draft.keys]
  cards.splice(to, 0, ...cards.splice(index, 1))
  keys.splice(to, 0, ...keys.splice(index, 1))
  const moved = withCards(draft, cards, keys)
  return { draft: moved, announcement: placeAndWidthOf(moved, to), focus: key }
}

/**
 * The card at `index` one place earlier (`step` -1) or later (+1), never past either end, where it
 * stays and the live region says its place and width again.
 */
export function movedIn(draft: EditDraft, index: number, step: -1 | 1): Edited {
  return movedTo(draft, index, index + step)
}

/**
 * The card at `index` at `width` columns (stillstats#130), held between its type's minimum and the
 * full row; the live region says its place and the width it takes, its old one again at either end.
 */
export function resizedTo(draft: EditDraft, index: number, width: number): Edited {
  const card = draft.layout.cards[index]
  const key = draft.keys[index] ?? null
  if (!card) return { draft, announcement: '', focus: key }
  const held = widthHeldOf(card.type, width)
  if (held === card.width) return { draft, announcement: placeAndWidthOf(draft, index), focus: key }
  const cards = draft.layout.cards.map((each, at) =>
    at === index ? { ...each, width: held } : each,
  )
  const resized = withCards(draft, cards, draft.keys)
  return { draft: resized, announcement: placeAndWidthOf(resized, index), focus: key }
}

/**
 * The card at `index` one column narrower (`step` -1) or wider (+1), never below its type's
 * minimum or past the full row, where it stays and the live region says its place and width again.
 */
export function resizedIn(draft: EditDraft, index: number, step: -1 | 1): Edited {
  const card = draft.layout.cards[index]
  return resizedTo(draft, index, (card?.width ?? 0) + step)
}

function widthHeldOf(type: CardType, width: number): number {
  return Math.min(Math.max(width, cardTypes[type].minWidth), gridColumns)
}

/**
 * The width a drag on a card's edge gives it (stillstats#130): the width it started at, plus the
 * pointer's travel in whole columns, rounded to the nearest, where `pitch` is one column and one gap
 * in pixels; never below its type's minimum or past the full row. A grid with no width, laid out
 * nowhere, keeps the width it started at.
 */
export function widthAfterDragOf(
  start: number,
  travel: number,
  pitch: number,
  type: CardType,
): number {
  if (!(pitch > 0) || !Number.isFinite(travel)) return start
  return widthHeldOf(type, start + Math.round(travel / pitch))
}

/** The width an added card takes: the one Everything gives its type, else its minimum. */
function addedWidthOf(type: CardType): number {
  const everything = builtInLayouts.everything.cards.find((card) => card.type === type)
  return everything?.width ?? cardTypes[type].minWidth
}

/** The draft with a card of `type` added last, focus on it. */
export function addedTo(draft: EditDraft, type: CardType): Edited {
  const key = `card-${draft.nextKey}`
  const added = {
    ...withCards(
      draft,
      [...draft.layout.cards, { type, width: addedWidthOf(type) }],
      [...draft.keys, key],
    ),
    nextKey: draft.nextKey + 1,
  }
  const places = added.layout.cards.length
  return {
    draft: added,
    announcement: `${cardNameOf(type)} added, place ${places} of ${places}.`,
    focus: key,
  }
}

/**
 * The draft with the card at `index` taken out, focus on the card now in its place, else the one
 * before, else "Add card".
 */
export function removedFrom(draft: EditDraft, index: number): Edited {
  const card = draft.layout.cards[index]
  if (!card) return { draft, announcement: '', focus: null }
  const removed = withCards(
    draft,
    draft.layout.cards.filter((_, at) => at !== index),
    draft.keys.filter((_, at) => at !== index),
  )
  const focus = removed.keys[index] ?? removed.keys[index - 1] ?? null
  return { draft: removed, announcement: `${cardNameOf(card.type)} removed.`, focus }
}

/** The draft with the Audience or Retention switch set. */
export function withScreen(
  draft: EditDraft,
  screen: 'audience' | 'retention',
  on: boolean,
): EditDraft {
  return { ...draft, layout: { ...draft.layout, [screen]: on } }
}

/** What a key on a focused card does in edit mode: a move or a resize by one, or nothing. */
export type EditKey = { kind: 'move' | 'resize'; step: -1 | 1 }

/**
 * The edit a key does: the left and up arrows move a card one place earlier, the right and down
 * arrows one place later; Shift with the left or right arrow makes it one column narrower or
 * wider. Any other key, or any other modifier, does nothing.
 */
export function editKeyOf(event: {
  key: string
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}): EditKey | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null
  if (event.shiftKey) {
    if (event.key === 'ArrowLeft') return { kind: 'resize', step: -1 }
    if (event.key === 'ArrowRight') return { kind: 'resize', step: 1 }
    return null
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') return { kind: 'move', step: -1 }
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') return { kind: 'move', step: 1 }
  return null
}

/** One group "Add card" offers: its label, and each card type with its name and whether it is held. */
export interface AddCardGroup {
  group: CardGroup
  label: string
  cards: { type: CardType; name: string; held: boolean }[]
}

/**
 * The card types "Add card" offers, grouped in `cardGroups` order, each marked held when the layout
 * already holds it. A group with no card type is left out.
 */
export function addCardGroupsOf(layout: Readonly<Layout>): AddCardGroup[] {
  const held = new Set(layout.cards.map(({ type }) => type))
  const types = Object.keys(cardTypes) as CardType[]
  return cardGroups.flatMap((group) => {
    const cards = types
      .filter((type) => cardTypes[type].group === group)
      .map((type) => ({ type, name: cardNameOf(type), held: held.has(type) }))
    return cards.length === 0 ? [] : [{ group, label: cardGroupLabels[group], cards }]
  })
}

/**
 * Whether two layouts hold the same cards at the same widths, the same switches and the same
 * source: the same built-in layout, the same saved layout, or none.
 */
export function sameLayout(a: Readonly<Layout>, b: Readonly<Layout>): boolean {
  return (
    a.audience === b.audience &&
    a.retention === b.retention &&
    builtInSourceOf(a) === builtInSourceOf(b) &&
    savedSourceOf(a) === savedSourceOf(b) &&
    a.cards.length === b.cards.length &&
    a.cards.every(
      (card, index) => card.type === b.cards[index]?.type && card.width === b.cards[index]?.width,
    )
  )
}
