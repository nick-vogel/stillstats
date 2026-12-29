import {
  appliedCopyOf,
  type BuiltInLayoutKey,
  builtInLayoutKeys,
  builtInSourceOf,
  type Layout,
  type Preferences,
  type SavedLayout,
  savedSourceOf,
} from '@creator-analytics/api-types'
import type { ProductEvent } from './landing.ts'
import { sameLayout } from './layout-edit.ts'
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

// Drafted for stillstats#131, for Nick's word-for-word approval: the saved layouts' list label, each
// row's "Rename" and "Delete" and their names, the name dialog's titles, field, buttons and
// taken-name message, and the question a delete asks first. "Save as new layout" is the spec's.
export const savedLayoutsLabel = 'Your layouts'
export const renameLayoutText = 'Rename'
export const deleteLayoutText = 'Delete'
export const renameLayoutTitle = 'Rename layout'
export const layoutNameLabel = 'Name'
export const layoutNameSaveText = 'Save'
export const layoutNameCancelText = 'Cancel'
export const layoutNameTakenMessage = 'You already have a layout with this name.'

// Drafted for stillstats#122, for Nick's word-for-word approval: what the name dialog says when the
// creator holds the most saved layouts the API keeps.
export const layoutLimitMessage = 'You can save at most 100 layouts.'

/** The accessible name of a saved layout's "Rename" button. */
export function renameLayoutLabelOf(name: string): string {
  return `${renameLayoutText} ${name}`
}

/** The accessible name of a saved layout's "Delete" button. */
export function deleteLayoutLabelOf(name: string): string {
  return `${deleteLayoutText} ${name}`
}

/** The question a saved layout's "Delete" asks before it deletes it. */
export function deleteLayoutQuestionOf(name: string): string {
  return `Delete ${name}? You cannot undo this.`
}

// Approved word for word in stillstats#99/#101, as Settings' help line under the view. Change it
// only with Nick. The layout dialog describes Revenue only with it.
const revenueOnlyDescription =
  'Revenue only shows your estimated revenue and hides the other numbers.'

/** Which layout a choice in the layout dialog applies: a built-in layout, or a saved layout. */
export type LayoutPick = { kind: 'builtIn'; key: BuiltInLayoutKey } | { kind: 'saved'; id: string }

/** What the layout dialog lists for one layout. */
export type LayoutChoice = LayoutPick & {
  name: string
  /** The line that describes it, or null for none. */
  description: string | null
  /** Whether the current layout came from it. */
  current: boolean
  /** Whether it is current and the current layout holds other cards or switches than it does. */
  edited: boolean
}

/**
 * The layouts the layout dialog lists: the built-in layouts in `builtInLayoutKeys` order, then the
 * creator's saved layouts in the order they were saved (stillstats#131), each marked current when
 * the current layout came from it (`layoutOf`). A saved layout since deleted marks none, and so
 * does a creator with no layout known (`noLayout`): a first run (stillstats#132), whose summary shows
 * the first-run choice, not Everything, or the first preferences read still out (stillstats#169).
 */
export function layoutChoicesOf(
  saved: Preferences,
  savedLayouts: readonly SavedLayout[],
  noLayout = false,
): LayoutChoice[] {
  const layout = noLayout ? undefined : layoutOf(saved)
  const editedFrom = (source: Layout) => layout !== undefined && !sameLayout(layout, source)
  const builtIn = builtInSourceOf(layout)
  const savedId = savedSourceOf(layout)
  return [
    ...builtInLayoutKeys.map((key) => ({
      kind: 'builtIn' as const,
      key,
      name: builtInLayoutNames[key],
      description: key === 'revenue_only' ? revenueOnlyDescription : null,
      current: builtIn === key,
      edited: builtIn === key && editedFrom(appliedCopyOf(key)),
    })),
    ...savedLayouts.map((each) => ({
      kind: 'saved' as const,
      id: each.id,
      name: each.name,
      description: null,
      current: savedId === each.id,
      edited: savedId === each.id && editedFrom(appliedSavedCopyOf(each)),
    })),
  ]
}

/**
 * The saved layout the current layout came from, while the creator still holds it: "Save layout"
 * updates it, and shows only then. None for a built-in source, no source, or a deleted one.
 */
export function savedLayoutSourceOf(
  saved: Preferences,
  savedLayouts: readonly SavedLayout[],
): SavedLayout | undefined {
  const id = savedSourceOf(layoutOf(saved))
  return id === undefined ? undefined : savedLayouts.find((each) => each.id === id)
}

/**
 * The current layout a saved layout's apply stores: a copy of its layout, nothing in it shared
 * with the list, its source the saved layout, so a later edit changes the copy alone.
 */
export function appliedSavedCopyOf({ id, layout }: SavedLayout): Layout {
  return { ...(structuredClone(layout) as Layout), from: { saved: id } }
}

/** A layout as a saved layout stores it: the same cards and switches, with no source. */
export function savedLayoutBodyOf({ from: _from, ...layout }: Readonly<Layout>): Layout {
  return structuredClone(layout) as Layout
}

/**
 * The event an apply sends, confirmed in the layout dialog or, with no confirmation, from the
 * first-run choice and "Choose default layout" (stillstats#132): a built-in layout's key, or
 * `saved` for a saved layout, never its name.
 */
export function layoutAppliedEvent(layout: BuiltInLayoutKey | 'saved'): ProductEvent {
  return { name: 'layout_applied', layout }
}

/** The event "Save layout" sends once its save lands: no name, nothing else. */
export const layoutSavedEvent: ProductEvent = { name: 'layout_saved' }

/** The event "Save as new layout" sends once its save lands: no name, nothing else. */
export const layoutSavedAsNewEvent: ProductEvent = { name: 'layout_saved_as_new' }
