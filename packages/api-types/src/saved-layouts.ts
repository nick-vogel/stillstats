import type { Layout } from './layouts.ts'

/** The most characters a saved layout's name holds, counted by `layoutNameLengthOf`. */
export const savedLayoutNameLimit = 50

/**
 * The most saved layouts one creator holds, so no account grows the table, or the unpaged list,
 * without bound.
 */
export const savedLayoutLimit = 100

/**
 * A layout the creator saved under a name (stillstats#131): its id, its name, unique among the
 * creator's own regardless of case, and its layout, which carries no source, as its source is
 * itself. The current layout's `from: { saved: id }` names the one it came from.
 */
export interface SavedLayout {
  id: string
  name: string
  layout: Layout
}

/**
 * GET /api/me/layouts, and DELETE /api/me/layouts/:id: the creator's saved layouts, in the order
 * they were saved. A DELETE answers the ones left.
 */
export interface SavedLayoutsAnswer {
  layouts: SavedLayout[]
}

/**
 * The body of POST /api/me/layouts, which answers 201 with the `SavedLayout`. A name already saved
 * is refused as `layout_name_taken`, a creator who holds `savedLayoutLimit` already as
 * `layout_limit_reached`, both a 409, and a bad name or layout as `invalid_saved_layout`.
 */
export interface SavedLayoutCreate {
  name: string
  layout: Layout
}

/**
 * The body of PUT /api/me/layouts/:id, which answers the `SavedLayout`: a new name, a new layout,
 * or both. A key left out keeps its value.
 */
export interface SavedLayoutUpdate {
  name?: string
  layout?: Layout
}

/**
 * The name as it is checked and saved: every control character removed, then trimmed, so a name
 * of only control characters and spaces is empty.
 */
export function cleanLayoutName(text: string): string {
  return text.replace(/\p{Cc}/gu, '').trim()
}

/**
 * The name's length in code points, so an emoji counts as one, and the API's limit and the name
 * dialog never disagree.
 */
export function layoutNameLengthOf(text: string): number {
  return [...text].length
}
