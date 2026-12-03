import { type Layout, layoutFormatVersion, type Preferences } from '@creator-analytics/api-types'
import type { ProductEvent } from './landing.ts'
import { type LayoutChoice, layoutChoicesOf } from './layout-dialog.ts'

// The first run and the empty grid (stillstats#132): "Choose a layout", "Start blank" and "Choose
// default layout" are the spec's own words (stillstats#122). The built-in layouts' names and
// Revenue only's line are the layout dialog's.
export const chooseLayoutText = 'Choose a layout'
export const startBlankText = 'Start blank'
export const chooseDefaultLayoutText = 'Choose default layout'

type BuiltInChoice = Extract<LayoutChoice, { kind: 'builtIn' }>

/** The built-in layouts the choice offers, in the layout dialog's order, none marked current. */
export const startChoices: readonly BuiltInChoice[] = layoutChoicesOf({}, [], true).filter(
  (choice): choice is BuiltInChoice => choice.kind === 'builtIn',
)

/**
 * The layout "Start blank" drafts: no cards, Audience and Retention on, as Everything has them, and
 * no source, as it comes from no layout.
 */
export function blankLayout(): Layout {
  return { version: layoutFormatVersion, cards: [], audience: true, retention: true }
}

/** The event "Start blank" sends: nothing more. */
export const layoutStartBlankEvent: ProductEvent = { name: 'layout_start_blank' }

/**
 * Whether the channel summary shows the first-run choice: only once the server's preferences are
 * known (their read landed, or a reset cleared them), outside edit mode, and when they hold no
 * layout, as for a user created since layouts. A failed read cannot tell that user from one with a
 * layout, and the choice applies without asking, so it shows none then.
 */
export function firstRunOf(
  saved: Preferences | null,
  serverKnown: boolean,
  editing: boolean,
): boolean {
  return serverKnown && !editing && saved?.layout === undefined
}
