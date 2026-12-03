import {
  type BuiltInLayoutKey,
  builtInLayoutKeys,
  type Preferences,
} from '@creator-analytics/api-types'
import type { ProductEvent } from './landing.ts'
import { layoutOf } from './preferences.ts'

// The spec names the item and the dialog "Layout" (stillstats#122).
export const layoutItemText = 'Layout'

// The spec's words for the dialog's button that starts edit mode (stillstats#122, stillstats#129).
export const editLayoutText = 'Edit layout'

// Drafted for stillstats#128, for Nick's word-for-word approval: each built-in layout's name, the
// current layout's visible mark, the question a click on another layout asks first, and the
// dialog's close button.
export const builtInLayoutNames: Record<BuiltInLayoutKey, string> = {
  everything: 'Everything',
  revenue_only: 'Revenue only',
}
export const currentLayoutMark = 'Current'
export const layoutDialogCloseText = 'Close'

/** The question a click on a layout other than the current one asks before it applies it. */
export function applyLayoutQuestionOf(name: string): string {
  return `Use ${name}? It replaces your current layout.`
}

// Approved word for word in stillstats#99/#101, as Settings' help line under the view. Change it
// only with Nick. The layout dialog describes Revenue only with it.
const revenueOnlyDescription =
  'Revenue only shows your estimated revenue and hides the other numbers.'

/** What the layout dialog lists for one built-in layout. */
export interface LayoutChoice {
  key: BuiltInLayoutKey
  name: string
  /** The line that describes it, or null for none. */
  description: string | null
  /** Whether the current layout came from it. */
  current: boolean
}

/**
 * The built-in layouts the layout dialog lists, in `builtInLayoutKeys` order, each marked current
 * when the current layout came from it (`layoutOf`).
 */
export function layoutChoicesOf(saved: Preferences): LayoutChoice[] {
  const from = layoutOf(saved).from?.builtIn
  return builtInLayoutKeys.map((key) => ({
    key,
    name: builtInLayoutNames[key],
    description: key === 'revenue_only' ? revenueOnlyDescription : null,
    current: from === key,
  }))
}

/** The event a confirmed apply of a built-in layout sends: its key, and nothing else. */
export function layoutAppliedEvent(layout: BuiltInLayoutKey): ProductEvent {
  return { name: 'layout_applied', layout }
}
