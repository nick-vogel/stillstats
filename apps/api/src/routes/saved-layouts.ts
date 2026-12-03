import type { ErrorAnswer, SavedLayout, SavedLayoutsAnswer } from '@creator-analytics/api-types'
import { isInternalId } from '@creator-analytics/database'
import type { Context, Hono } from 'hono'
import type { ApiDependencies } from '../app.ts'
import {
  createSavedLayout,
  deleteSavedLayout,
  isLayoutNameTaken,
  readSavedLayouts,
  savedLayoutCreateOf,
  savedLayoutUpdateOf,
  updateSavedLayout,
} from '../saved-layouts.ts'
import type { SignedIn } from '../signed-in.ts'

// Parsed here rather than by c.req.json(), whose error on malformed JSON would reach onError and
// answer 500 where the body is the client's mistake.
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function invalid(c: Context): Response {
  return c.json({ error: 'invalid_saved_layout' } satisfies ErrorAnswer, 400)
}

function nameTaken(c: Context): Response {
  return c.json({ error: 'layout_name_taken' } satisfies ErrorAnswer, 409)
}

function limitReached(c: Context): Response {
  return c.json({ error: 'layout_limit_reached' } satisfies ErrorAnswer, 409)
}

function notFound(c: Context): Response {
  return c.json({ error: 'not_found' } satisfies ErrorAnswer, 404)
}

// A malformed id names no saved layout, and Postgres would reject it as a uuid.
function idOf(c: Context): string | undefined {
  const id = c.req.param('id')
  return id && isInternalId(id) ? id : undefined
}

/**
 * GET and POST /api/me/layouts, PUT and DELETE /api/me/layouts/:id: the signed-in user's saved
 * layouts (stillstats#131), outside any channel. Every query runs in the user's scope, so another
 * user's saved layout answers `not_found`, as one that does not exist does.
 */
export function savedLayoutsRoute(
  signedIn: Hono<SignedIn>,
  { database }: Pick<ApiDependencies, 'database'>,
): void {
  signedIn.get('/me/layouts', async (c) => {
    const layouts = await database.asUser(c.get('user').id, readSavedLayouts)
    return c.json({ layouts } satisfies SavedLayoutsAnswer)
  })
  signedIn.post('/me/layouts', async (c) => {
    const values = savedLayoutCreateOf(jsonOf(await c.req.text()))
    if (!values) return invalid(c)
    const saved = await database.asUser(c.get('user').id, (tx) => createSavedLayout(tx, values))
    if (saved === 'name_taken') return nameTaken(c)
    if (saved === 'limit_reached') return limitReached(c)
    return c.json(saved satisfies SavedLayout, 201)
  })
  signedIn.put('/me/layouts/:id', async (c) => {
    const id = idOf(c)
    if (!id) return notFound(c)
    const values = savedLayoutUpdateOf(jsonOf(await c.req.text()))
    if (!values) return invalid(c)
    let updated: Awaited<ReturnType<typeof updateSavedLayout>>
    try {
      updated = await database.asUser(c.get('user').id, (tx) => updateSavedLayout(tx, id, values))
    } catch (error) {
      // A rename that raced another to the same name: the transaction rolled back, saving nothing.
      if (isLayoutNameTaken(error)) return nameTaken(c)
      throw error
    }
    if (updated === 'not_found') return notFound(c)
    if (updated === 'name_taken') return nameTaken(c)
    return c.json(updated satisfies SavedLayout)
  })
  signedIn.delete('/me/layouts/:id', async (c) => {
    const id = idOf(c)
    if (!id) return notFound(c)
    const layouts = await database.asUser(c.get('user').id, async (tx) =>
      (await deleteSavedLayout(tx, id)) ? readSavedLayouts(tx) : undefined,
    )
    return layouts ? c.json({ layouts } satisfies SavedLayoutsAnswer) : notFound(c)
  })
}
