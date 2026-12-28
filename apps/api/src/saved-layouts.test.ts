// Limits: these tests sign in through the fake Google server that start-api.ts starts, so they
// cannot show Google's real consent screen or the account it signs in. The human step is Nick
// signing in on the deployed product and saving a layout on his own channel.
import { randomUUID } from 'node:crypto'
import {
  appliedCopyOf,
  type Layout,
  type SavedLayout,
  type SavedLayoutCreate,
  type SavedLayoutsAnswer,
  type SavedLayoutUpdate,
} from '@creator-analytics/api-types'
import { savedLayouts, type WebDatabase } from '@creator-analytics/database'
import { seedUser, test } from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { Browser } from '../test/browser.ts'
import { signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { createSavedLayout } from './saved-layouts.ts'

const creator = { sub: '517391', email: 'saved-layouts@example.com', name: 'A Creator' }
const otherCreator = { sub: '617391', email: 'saved-layouts-other@example.com', name: 'Another' }

interface Answer<T = unknown> {
  status: number
  body: T
}

async function answerOf<T>(response: Response): Promise<Answer<T>> {
  return { status: response.status, body: (await response.json()) as T }
}

function list(browser: Browser): Promise<Answer<SavedLayoutsAnswer>> {
  return browser.fetch('/api/me/layouts').then((response) => answerOf(response))
}

// A raw body, for the ones the web app never sends: malformed JSON, or values outside the types.
function postRaw(browser: Browser, body: string): Promise<Answer> {
  return browser
    .fetch('/api/me/layouts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    })
    .then((response) => answerOf(response))
}

function create(browser: Browser, values: SavedLayoutCreate): Promise<Answer<SavedLayout>> {
  return postRaw(browser, JSON.stringify(values)) as Promise<Answer<SavedLayout>>
}

function putRaw(browser: Browser, id: string, body: string): Promise<Answer> {
  return browser
    .fetch(`/api/me/layouts/${id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
    })
    .then((response) => answerOf(response))
}

function update(browser: Browser, id: string, values: SavedLayoutUpdate): Promise<Answer> {
  return putRaw(browser, id, JSON.stringify(values))
}

function remove(browser: Browser, id: string): Promise<Answer> {
  return browser
    .fetch(`/api/me/layouts/${id}`, { method: 'DELETE' })
    .then((response) => answerOf(response))
}

// A saved layout carries no source: its source is itself.
function withoutSource({ from: _from, ...layout }: Layout): Layout {
  return layout
}

const everything = withoutSource(appliedCopyOf('everything'))
const revenueOnly = withoutSource(appliedCopyOf('revenue_only'))

// A layout of the creator's own: the revenue card and the charts, both switches off.
const ownLayout: Layout = {
  version: 1,
  cards: [
    { type: 'revenue', width: 6 },
    { type: 'charts', width: 12 },
  ],
  audience: false,
  retention: false,
}

// The id of a layout no creator holds, in the form the API gives.
const unknownId = '00000000-0000-4000-8000-000000000000'

async function created(browser: Browser, values: SavedLayoutCreate): Promise<SavedLayout> {
  const answer = await create(browser, values)
  expect(answer.status).toBe(201)
  return answer.body
}

describe('seam 1: the signed-in user’s saved layouts (stillstats#131)', () => {
  test('GET with no saved layout answers an empty list', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)

    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [] } })
  })

  test('POST saves a named layout, and GET lists the layouts in the order they were saved', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)

    const first = await create(browser, { name: 'Weekly check', layout: everything })
    const second = await create(browser, { name: 'Money', layout: ownLayout })

    expect(first).toEqual({
      status: 201,
      body: { id: expect.any(String), name: 'Weekly check', layout: everything },
    })
    expect(second).toEqual({
      status: 201,
      body: { id: expect.any(String), name: 'Money', layout: ownLayout },
    })
    expect(first.body.id).not.toBe(second.body.id)
    expect(await list(browser)).toEqual({
      status: 200,
      body: { layouts: [first.body, second.body] },
    })
  })

  test('PUT of a name renames it and keeps its layout', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    const renamed = await update(browser, saved.id, { name: 'Monday check' })

    const expected = { ...saved, name: 'Monday check' }
    expect(renamed).toEqual({ status: 200, body: expected })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [expected] } })
  })

  test('PUT of a layout changes its cards and keeps its name', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    const changed = await update(browser, saved.id, { layout: ownLayout })

    const expected = { ...saved, layout: ownLayout }
    expect(changed).toEqual({ status: 200, body: expected })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [expected] } })
  })

  test('PUT of a name and a layout changes both', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    const changed = await update(browser, saved.id, { name: 'Money', layout: revenueOnly })

    const expected = { id: saved.id, name: 'Money', layout: revenueOnly }
    expect(changed).toEqual({ status: 200, body: expected })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [expected] } })
  })

  test('PUT of the same name in another case renames it', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    expect(await update(browser, saved.id, { name: 'Weekly Check' })).toEqual({
      status: 200,
      body: { ...saved, name: 'Weekly Check' },
    })
  })

  test('DELETE removes it and answers the layouts left', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const kept = await created(browser, { name: 'Money', layout: ownLayout })
    const deleted = await created(browser, { name: 'Weekly check', layout: everything })

    expect(await remove(browser, deleted.id)).toEqual({
      status: 200,
      body: { layouts: [kept] },
    })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [kept] } })
    expect(await remove(browser, deleted.id)).toEqual({
      status: 404,
      body: { error: 'not_found' },
    })
  })

  test('a name is trimmed and loses its control characters', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)

    const saved = await create(browser, { name: '  Weekly\u0007 check\n ', layout: everything })

    expect(saved.body.name).toBe('Weekly check')
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved.body] } })
  })

  test('a rename is trimmed too', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    expect((await update(browser, saved.id, { name: '  Money  ' })).body).toEqual({
      ...saved,
      name: 'Money',
    })
  })

  // 50 code points, the emoji counting as one, as the name dialog counts them.
  test('a name of 50 characters is kept, an emoji counted as one', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const name = `${'a'.repeat(49)}📈`

    expect((await create(browser, { name, layout: everything })).body.name).toBe(name)
  })

  test.for([
    ['an empty name', JSON.stringify({ name: '', layout: everything })],
    ['a name of spaces only', JSON.stringify({ name: '   ', layout: everything })],
    ['a name of control characters only', JSON.stringify({ name: '\u0007\n', layout: everything })],
    ['a name of 51 characters', JSON.stringify({ name: 'a'.repeat(51), layout: everything })],
    ['a number for the name', JSON.stringify({ name: 7, layout: everything })],
    ['no name', JSON.stringify({ layout: everything })],
    ['no layout', JSON.stringify({ name: 'Weekly check' })],
    [
      'a layout with a source',
      JSON.stringify({ name: 'Weekly check', layout: appliedCopyOf('everything') }),
    ],
    [
      'a layout with an unknown card type',
      JSON.stringify({
        name: 'Weekly check',
        layout: { ...everything, cards: [{ type: 'notACard', width: 4 }] },
      }),
    ],
    [
      'a layout of an unknown format version',
      JSON.stringify({ name: 'Weekly check', layout: { ...everything, version: 2 } }),
    ],
    ['a null layout', JSON.stringify({ name: 'Weekly check', layout: null })],
    ['an unknown key', JSON.stringify({ name: 'Weekly check', layout: everything, current: true })],
    ['null', 'null'],
    ['an array', '[]'],
    ['malformed JSON', '{"name":'],
  ] as const)(
    'POST of %s is refused as invalid_saved_layout and saves nothing',
    async ([, body], { web }) => {
      const browser = await signIn(await startApi(web), creator)

      expect(await postRaw(browser, body)).toEqual({
        status: 400,
        body: { error: 'invalid_saved_layout' },
      })
      expect(await list(browser)).toEqual({ status: 200, body: { layouts: [] } })
    },
  )

  test.for([
    ['an empty name', JSON.stringify({ name: '' })],
    ['a name of spaces only', JSON.stringify({ name: '   ' })],
    ['a name of 51 characters', JSON.stringify({ name: 'a'.repeat(51) })],
    ['a null name', JSON.stringify({ name: null })],
    ['a layout with a source', JSON.stringify({ layout: appliedCopyOf('revenue_only') })],
    [
      'a layout with a card wider than the grid',
      JSON.stringify({ layout: { ...everything, cards: [{ type: 'revenue', width: 13 }] } }),
    ],
    ['neither a name nor a layout', '{}'],
    ['an unknown key', JSON.stringify({ name: 'Money', id: unknownId })],
    ['null', 'null'],
    ['malformed JSON', '{"name":'],
  ] as const)(
    'PUT of %s is refused as invalid_saved_layout and changes nothing',
    async ([, body], { web }) => {
      const browser = await signIn(await startApi(web), creator)
      const saved = await created(browser, { name: 'Weekly check', layout: everything })

      expect(await putRaw(browser, saved.id, body)).toEqual({
        status: 400,
        body: { error: 'invalid_saved_layout' },
      })
      expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })
    },
  )

  test('a second layout of a name already saved, in any case, is refused as layout_name_taken', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    expect(await create(browser, { name: ' weekly CHECK ', layout: ownLayout })).toEqual({
      status: 409,
      body: { error: 'layout_name_taken' },
    })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })
  })

  test('a rename to a name another layout holds, in any case, is refused as layout_name_taken', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)
    const kept = await created(browser, { name: 'Weekly check', layout: everything })
    const other = await created(browser, { name: 'Money', layout: ownLayout })

    expect(await update(browser, other.id, { name: 'weekly CHECK', layout: revenueOnly })).toEqual({
      status: 409,
      body: { error: 'layout_name_taken' },
    })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [kept, other] } })
  })

  test('a rename under the id in capitals, which names the same layout, is saved', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })

    expect(await update(browser, saved.id.toUpperCase(), { name: 'Money' })).toEqual({
      status: 200,
      body: { ...saved, name: 'Money' },
    })
  })

  // The ceiling keeps one account from growing the table, and the unpaged list, without bound.
  test('a creator holds at most 100 saved layouts: the 101st is refused as layout_limit_reached and saves nothing', async ({
    web,
  }) => {
    const browser = await signIn(await startApi(web), creator)
    const userId = await userIdOf(web, creator.email)
    await web.asUser(userId, (tx) =>
      tx.sql.insert(savedLayouts).values(
        Array.from({ length: 99 }, (_, index) => ({
          id: randomUUID(),
          userId,
          name: `Layout ${index + 1}`,
          layout: everything,
          createdAt: tx.now,
        })),
      ),
    )

    const hundredth = await create(browser, { name: 'Money', layout: ownLayout })
    expect(hundredth.status).toBe(201)

    expect(await create(browser, { name: 'One more', layout: ownLayout })).toEqual({
      status: 409,
      body: { error: 'layout_limit_reached' },
    })
    const { body } = await list(browser)
    expect(body.layouts).toHaveLength(100)
    expect(body.layouts.at(-1)).toEqual(hundredth.body)
  })

  test.for([
    ['PUT', 'an id no layout holds', unknownId],
    ['PUT', 'a malformed id', 'not-a-layout'],
    ['DELETE', 'an id no layout holds', unknownId],
    ['DELETE', 'a malformed id', 'not-a-layout'],
  ] as const)('%s of %s answers not_found', async ([method, , id], { web }) => {
    const browser = await signIn(await startApi(web), creator)

    const answer =
      method === 'PUT' ? await update(browser, id, { name: 'Money' }) : await remove(browser, id)

    expect(answer).toEqual({ status: 404, body: { error: 'not_found' } })
  })

  test("a rename of another creator's layout, or of an id no layout holds, to a name the creator already uses answers not_found for both", async ({
    web,
  }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const kept = await created(browser, { name: 'Weekly check', layout: everything })
    const other = await signIn(api, otherCreator)
    const theirs = await created(other, { name: 'Money', layout: ownLayout })

    const answers = [
      await update(browser, theirs.id, { name: 'weekly CHECK' }),
      await update(browser, unknownId, { name: 'weekly CHECK' }),
    ]

    expect(answers).toEqual(
      Array.from({ length: 2 }, () => ({ status: 404, body: { error: 'not_found' } })),
    )
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [kept] } })
    expect(await list(other)).toEqual({ status: 200, body: { layouts: [theirs] } })
  })

  test('a signed-out GET, POST, PUT and DELETE are refused as unauthenticated', async ({ web }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })
    const signedOut = new Browser(api.origin)

    const answers = [
      await list(signedOut),
      await create(signedOut, { name: 'Money', layout: ownLayout }),
      await update(signedOut, saved.id, { name: 'Money' }),
      await remove(signedOut, saved.id),
    ]

    expect(answers).toEqual(
      Array.from({ length: 4 }, () => ({ status: 401, body: { error: 'unauthenticated' } })),
    )
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })
  })

  test("one creator cannot read, change or delete another creator's saved layout", async ({
    web,
  }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })
    // An absence proves nothing unless the layout was saved first.
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })

    const other = await signIn(api, otherCreator)

    expect(await list(other)).toEqual({ status: 200, body: { layouts: [] } })
    expect(await update(other, saved.id, { name: 'Taken over', layout: ownLayout })).toEqual({
      status: 404,
      body: { error: 'not_found' },
    })
    expect(await remove(other, saved.id)).toEqual({ status: 404, body: { error: 'not_found' } })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })
  })

  test('another creator may save a layout under the same name', async ({ web }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const saved = await created(browser, { name: 'Weekly check', layout: everything })
    const other = await signIn(api, otherCreator)

    const theirs = await create(other, { name: 'Weekly check', layout: ownLayout })

    expect(theirs).toEqual({
      status: 201,
      body: { id: expect.any(String), name: 'Weekly check', layout: ownLayout },
    })
    expect(await list(other)).toEqual({ status: 200, body: { layouts: [theirs.body] } })
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })
  })

  test('"Reset preferences" keeps every saved layout', async ({ web }) => {
    const browser = await signIn(await startApi(web), creator)
    const first = await created(browser, { name: 'Weekly check', layout: everything })
    const second = await created(browser, { name: 'Money', layout: ownLayout })

    const reset = await browser.fetch('/api/me/preferences', { method: 'DELETE' })

    expect(reset.status).toBe(200)
    expect(await list(browser)).toEqual({ status: 200, body: { layouts: [first, second] } })
  })
})

// Two renames racing to one name both pass the name check, and the second breaks the unique index
// as it commits. The one-transaction harness cannot stage the race, so each test breaks the index,
// or another constraint, with a direct update in the user's scope and keeps the error Postgres gives.
describe('a rename that breaks the one-name index (stillstats#131)', () => {
  const userId = 'saved-layouts-race'

  /**
   * The error a direct update of the user's second saved layout fails with: to the first one's
   * name in another case, which breaks the name index, or to the first one's id, which breaks the
   * primary key, another unique violation.
   */
  async function failedUpdateOf(web: WebDatabase, breaks: 'name' | 'id'): Promise<unknown> {
    await seedUser(web, userId)
    return web.asUser(userId, async (tx) => {
      const first = await createSavedLayout(tx, { name: 'Weekly check', layout: everything })
      const second = await createSavedLayout(tx, { name: 'Money', layout: ownLayout })
      if (typeof first === 'string' || typeof second === 'string')
        throw new Error('A seed was refused')
      const change = breaks === 'name' ? { name: 'weekly CHECK' } : { id: first.id }
      // A refused statement aborts its transaction, so the attempt runs in a savepoint of its own.
      return tx.sql
        .transaction((attempt) =>
          attempt.update(savedLayouts).set(change).where(eq(savedLayouts.id, second.id)),
        )
        .then(
          () => {
            throw new Error('The update broke nothing')
          },
          (error: unknown) => error,
        )
    })
  }

  // The route's write fails with the kept error, as the second of two racing renames would.
  test.for([
    ['the name index', 'name', { status: 409, body: { error: 'layout_name_taken' } }],
    ['another constraint', 'id', { status: 500, body: { error: 'internal' } }],
  ] as const)(
    'a PUT whose write breaks %s answers as the error says',
    async ([, breaks, expected], { web }) => {
      const error = await failedUpdateOf(web, breaks)
      let failing = false
      const database: WebDatabase = {
        ...web,
        asUser: (id, work) => (failing ? Promise.reject(error) : web.asUser(id, work)),
      }
      const browser = await signIn(await startApi(database), creator)
      const saved = await created(browser, { name: 'Weekly check', layout: everything })

      failing = true
      const answer = await update(browser, saved.id, { name: 'Money' })
      failing = false

      expect(answer).toEqual(expected)
      expect(await list(browser)).toEqual({ status: 200, body: { layouts: [saved] } })
    },
  )
})
