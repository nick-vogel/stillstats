import { randomUUID } from 'node:crypto'
import {
  cleanLayoutName,
  feedbackLengthOf,
  isLayout,
  isPlainObject,
  type Layout,
  type SavedLayout,
  type SavedLayoutCreate,
  type SavedLayoutUpdate,
  savedLayoutLimit,
  savedLayoutNameLimit,
} from '@creator-analytics/api-types'
import { type Scoped, savedLayouts, setting } from '@creator-analytics/database'
import { asc, count, eq, or, sql } from 'drizzle-orm'

// The name as it is saved, or undefined when it is no string or is empty or too long once cleaned.
function nameOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const name = cleanLayoutName(value)
  // A character is one or two UTF-16 units, so a longer string is over the limit; it is refused
  // before the count, which builds one string per character.
  if (name.length > 2 * savedLayoutNameLimit) return undefined
  const length = feedbackLengthOf(name)
  return length >= 1 && length <= savedLayoutNameLimit ? name : undefined
}

// A saved layout's layout carries no source: its source is itself.
function layoutOf(value: unknown): Layout | undefined {
  return isLayout(value) && !Object.hasOwn(value, 'from') ? value : undefined
}

/**
 * The saved layout a POST body names, its name cleaned, or undefined when the body is not an
 * object holding exactly a name and a layout, the name is empty or longer than the limit once
 * cleaned, or the layout is not one the preferences would save, or carries a source.
 */
export function savedLayoutCreateOf(body: unknown): SavedLayoutCreate | undefined {
  if (!isPlainObject(body)) return undefined
  const keys = Object.keys(body)
  if (keys.length !== 2 || !Object.hasOwn(body, 'name') || !Object.hasOwn(body, 'layout')) {
    return undefined
  }
  const name = nameOf(body.name)
  const layout = layoutOf(body.layout)
  return name !== undefined && layout ? { name, layout } : undefined
}

/**
 * The change a PUT body names, a name, a layout or both, checked as a POST's are, or undefined
 * when it names neither, or a key that is neither.
 */
export function savedLayoutUpdateOf(body: unknown): SavedLayoutUpdate | undefined {
  if (!isPlainObject(body)) return undefined
  const keys = Object.keys(body)
  if (keys.length === 0 || !keys.every((key) => key === 'name' || key === 'layout')) {
    return undefined
  }
  const update: SavedLayoutUpdate = {}
  if (Object.hasOwn(body, 'name')) {
    const name = nameOf(body.name)
    if (name === undefined) return undefined
    update.name = name
  }
  if (Object.hasOwn(body, 'layout')) {
    const layout = layoutOf(body.layout)
    if (!layout) return undefined
    update.layout = layout
  }
  return update
}

const columns = { id: savedLayouts.id, name: savedLayouts.name, layout: savedLayouts.layout }

function savedLayoutOf(row: { id: string; name: string; layout: object }): SavedLayout {
  return { id: row.id, name: row.name, layout: row.layout as Layout }
}

/**
 * The scope's user's saved layouts, in the order they were saved, so a new one comes last and a
 * rename moves none. Row-level security admits no other user's.
 */
export async function readSavedLayouts(tx: Scoped<'user'>): Promise<SavedLayout[]> {
  const rows = await tx.sql
    .select(columns)
    .from(savedLayouts)
    .orderBy(asc(savedLayouts.createdAt), asc(savedLayouts.id))
  return rows.map(savedLayoutOf)
}

/** What a create did: the saved layout, or why it saved nothing. */
export type SavedLayoutCreated = SavedLayout | 'name_taken' | 'limit_reached'

/**
 * Saves the layout as the scope's user's at the scope's pinned time. Answers `limit_reached` when
 * they hold `savedLayoutLimit` saved layouts already, and `name_taken` when one of them holds the
 * name, in any case; either saves nothing.
 */
export async function createSavedLayout(
  tx: Scoped<'user'>,
  { name, layout }: SavedLayoutCreate,
): Promise<SavedLayoutCreated> {
  // Row-level security admits only the user's own rows, so this counts theirs alone.
  const [held] = await tx.sql.select({ count: count() }).from(savedLayouts)
  if ((held?.count ?? 0) >= savedLayoutLimit) return 'limit_reached'
  const [row] = await tx.sql
    .insert(savedLayouts)
    .values({ id: randomUUID(), userId: setting('app.user_id'), name, layout, createdAt: tx.now })
    .onConflictDoNothing()
    .returning(columns)
  return row ? savedLayoutOf(row) : 'name_taken'
}

/** What an update did: the saved layout as it now is, or why it changed nothing. */
export type SavedLayoutUpdated = SavedLayout | 'not_found' | 'name_taken'

/**
 * Changes the name, the layout or both of the scope's user's saved layout `id`. Answers
 * `not_found` when they hold no such layout (another user's is invisible to them), and
 * `name_taken` when another of their saved layouts holds the new name, in any case.
 */
export async function updateSavedLayout(
  tx: Scoped<'user'>,
  id: string,
  values: SavedLayoutUpdate,
): Promise<SavedLayoutUpdated> {
  // An UPDATE has no ON CONFLICT, so the name is checked first, beside the layout itself, since a
  // name in use says nothing of a layout they do not hold; a rename that races another to the same
  // name still breaks the unique index, which `isLayoutNameTaken` reads.
  if (values.name !== undefined) {
    const held = await tx.sql
      .select({ renamed: sql<boolean>`${savedLayouts.id} = ${id}` })
      .from(savedLayouts)
      .where(or(eq(savedLayouts.id, id), sql`lower(${savedLayouts.name}) = lower(${values.name})`))
    if (!held.some(({ renamed }) => renamed)) return 'not_found'
    if (held.length > 1) return 'name_taken'
  }
  const [row] = await tx.sql
    .update(savedLayouts)
    .set(values)
    .where(eq(savedLayouts.id, id))
    .returning(columns)
  return row ? savedLayoutOf(row) : 'not_found'
}

/** Deletes the scope's user's saved layout `id`, or answers false when they hold no such layout. */
export async function deleteSavedLayout(tx: Scoped<'user'>, id: string): Promise<boolean> {
  const deleted = await tx.sql
    .delete(savedLayouts)
    .where(eq(savedLayouts.id, id))
    .returning({ id: savedLayouts.id })
  return deleted.length > 0
}

// Postgres's unique_violation, which names the index as the constraint.
const uniqueViolation = '23505'
const nameIndex = 'saved_layouts_user_id_name_idx'

/**
 * Whether `error` is a write that broke the one-name-per-user index: Drizzle wraps the
 * node-postgres error, which carries Postgres's SQLSTATE in `code` and the index in `constraint`,
 * as its `cause`.
 */
export function isLayoutNameTaken(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined
  return isPlainObject(cause) && cause.code === uniqueViolation && cause.constraint === nameIndex
}
