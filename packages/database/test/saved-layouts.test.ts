import { randomUUID } from 'node:crypto'
import { describe, expect } from 'vitest'
import { savedLayouts } from '../src/schema.ts'
import type { Scoped, ScopeKind, WebDatabase } from '../src/scopes.ts'
import { test } from './harness.ts'
import { seedUser } from './seed.ts'

const layout = { version: 1, cards: [], audience: true, retention: true }

/** Seeds the user and one saved layout of theirs, named `name`. */
async function seedSavedLayout(web: WebDatabase, userId: string, name: string): Promise<void> {
  await seedUser(web, userId)
  await web.asUser(userId, (scope) =>
    scope.sql
      .insert(savedLayouts)
      .values({ id: randomUUID(), userId, name, layout, createdAt: scope.now }),
  )
}

function readSavedLayouts(scope: Scoped<ScopeKind>) {
  return scope.sql
    .select({ userId: savedLayouts.userId, name: savedLayouts.name })
    .from(savedLayouts)
}

/**
 * The error `write` failed with, or undefined when it succeeded. A refused statement aborts its
 * transaction, so the attempt runs in a savepoint of its own.
 */
function refusalOf(
  scope: Scoped<ScopeKind>,
  write: (tx: Scoped<ScopeKind>['sql']) => Promise<unknown>,
) {
  return scope.sql
    .transaction((attempt) => write(attempt))
    .then(
      () => undefined,
      (error: unknown) => error,
    )
}

const policyRefusal = {
  cause: { message: 'new row violates row-level security policy for table "saved_layouts"' },
}

describe('the saved_layouts table, as app_web', () => {
  test('a user scope reads only its own saved layouts', async ({ web }) => {
    await seedSavedLayout(web, 'saved-layouts-user-a', 'Weekly check')
    await seedSavedLayout(web, 'saved-layouts-user-b', 'Money')

    expect(await web.asUser('saved-layouts-user-a', readSavedLayouts)).toEqual([
      { userId: 'saved-layouts-user-a', name: 'Weekly check' },
    ])
  })

  test('a user scope cannot insert a saved layout for another user', async ({ web }) => {
    await seedUser(web, 'saved-layouts-user-a')
    await seedUser(web, 'saved-layouts-user-b')

    const stored = await web.asUser('saved-layouts-user-a', async (scope) => {
      const refusal = await refusalOf(scope, (tx) =>
        tx.insert(savedLayouts).values({
          id: randomUUID(),
          userId: 'saved-layouts-user-b',
          name: 'Taken over',
          layout,
          createdAt: scope.now,
        }),
      )
      expect(refusal).toMatchObject(policyRefusal)
      return readSavedLayouts(scope)
    })

    expect(stored).toEqual([])
    expect(await web.asUser('saved-layouts-user-b', readSavedLayouts)).toEqual([])
  })

  // No WHERE clause, so the update reads no column and only the policy's check of the new row
  // stops it.
  test('a user scope cannot hand its own saved layout to another user', async ({ web }) => {
    await seedSavedLayout(web, 'saved-layouts-user-a', 'Weekly check')
    await seedUser(web, 'saved-layouts-user-b')

    const stored = await web.asUser('saved-layouts-user-a', async (scope) => {
      const refusal = await refusalOf(scope, (tx) =>
        tx.update(savedLayouts).set({ userId: 'saved-layouts-user-b' }),
      )
      expect(refusal).toMatchObject(policyRefusal)
      return readSavedLayouts(scope)
    })

    expect(stored).toEqual([{ userId: 'saved-layouts-user-a', name: 'Weekly check' }])
    expect(await web.asUser('saved-layouts-user-b', readSavedLayouts)).toEqual([])
  })

  // No WHERE clause, so only the policy limits the update and the delete to the scope's own rows.
  test("a user scope's update and delete change only its own rows", async ({ web }) => {
    await seedSavedLayout(web, 'saved-layouts-user-a', 'Weekly check')
    await seedSavedLayout(web, 'saved-layouts-user-b', 'Money')

    await web.asUser('saved-layouts-user-a', (scope) =>
      scope.sql.update(savedLayouts).set({ name: 'Renamed' }),
    )
    expect(await web.asUser('saved-layouts-user-a', readSavedLayouts)).toEqual([
      { userId: 'saved-layouts-user-a', name: 'Renamed' },
    ])
    await web.asUser('saved-layouts-user-a', (scope) => scope.sql.delete(savedLayouts))

    expect(await web.asUser('saved-layouts-user-a', readSavedLayouts)).toEqual([])
    expect(await web.asUser('saved-layouts-user-b', readSavedLayouts)).toEqual([
      { userId: 'saved-layouts-user-b', name: 'Money' },
    ])
  })

  // Seeding through a user scope leaves app.user_id set in the test transaction, because SET
  // LOCAL survives RELEASE SAVEPOINT, so these scopes would admit a row a user check alone admits.
  test('the anonymous, channel and system scopes read no saved layout', async ({ web, worker }) => {
    await seedSavedLayout(web, 'saved-layouts-user-a', 'Weekly check')
    expect(await web.asUser('saved-layouts-user-a', readSavedLayouts)).toHaveLength(1)

    expect(await web.asAnonymous(readSavedLayouts)).toEqual([])
    expect(await worker.forChannel(randomUUID(), readSavedLayouts)).toEqual([])
    expect(await worker.asSystem(readSavedLayouts)).toEqual([])
  })

  test('the anonymous, channel and system scopes cannot insert a saved layout, even one carrying the user a seed left set', async ({
    web,
    worker,
  }) => {
    await seedSavedLayout(web, 'saved-layouts-user-a', 'Weekly check')
    const insert = (scope: Scoped<ScopeKind>, name: string) =>
      refusalOf(scope, (tx) =>
        tx.insert(savedLayouts).values({
          id: randomUUID(),
          userId: 'saved-layouts-user-a',
          name,
          layout,
          createdAt: scope.now,
        }),
      )

    const refusals = [
      await web.asAnonymous((scope) => insert(scope, 'Anonymous')),
      await worker.forChannel(randomUUID(), (scope) => insert(scope, 'Channel')),
      await worker.asSystem((scope) => insert(scope, 'System')),
    ]

    expect(refusals).toMatchObject([policyRefusal, policyRefusal, policyRefusal])
    expect(await web.asUser('saved-layouts-user-a', readSavedLayouts)).toEqual([
      { userId: 'saved-layouts-user-a', name: 'Weekly check' },
    ])
  })
})
