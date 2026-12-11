import { randomUUID } from 'node:crypto'
import type { RequestRead } from '@creator-analytics/reporter'
import { asc } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { requestTimings } from '../src/schema.ts'
import type { Scoped, ScopeKind, WebDatabase } from '../src/scopes.ts'
import { test } from './harness.ts'

const admin = 'timings-admin'
const dayMs = 24 * 60 * 60 * 1000
const pinnedNow = new Date('2026-12-11T12:00:00.000Z')
const expiredAt = new Date(pinnedNow.getTime() - 31 * dayMs)

const sampleReads: RequestRead[] = [
  { name: 'uploads', cache: 'hit', googleMs: 0, databaseMs: 4.2 },
  { name: 'videoMetrics', cache: 'miss', googleMs: 120.5, databaseMs: 3.1 },
]

function timingRow(finishedAt: Date, overrides: Partial<typeof requestTimings.$inferInsert> = {}) {
  return {
    finishedAt,
    method: 'GET',
    route: '/api/channels/:channelId/videos',
    status: 200,
    totalMs: 130.4,
    reads: sampleReads,
    ...overrides,
  }
}

async function recordTiming(
  web: WebDatabase,
  finishedAt: Date,
  overrides: Partial<typeof requestTimings.$inferInsert> = {},
) {
  await web.asAnonymous((scope) =>
    scope.sql.insert(requestTimings).values(timingRow(finishedAt, overrides)),
  )
}

function readAll(scope: Scoped<ScopeKind>) {
  return scope.sql
    .select({
      finishedAt: requestTimings.finishedAt,
      method: requestTimings.method,
      route: requestTimings.route,
      status: requestTimings.status,
      totalMs: requestTimings.totalMs,
      reads: requestTimings.reads,
    })
    .from(requestTimings)
    .orderBy(asc(requestTimings.finishedAt), asc(requestTimings.id))
}

/** The error a statement fails with, run in a savepoint so a refusal leaves the scope usable. */
function refusalOf(scope: Scoped<ScopeKind>, statement: (tx: Scoped<ScopeKind>['sql']) => unknown) {
  return scope.sql
    .transaction(async (attempt) => {
      await statement(attempt)
    })
    .then(
      () => undefined,
      (error: unknown) => error,
    )
}

const policyRefusal = {
  cause: { message: 'new row violates row-level security policy for table "request_timings"' },
}

describe('the request timings table', () => {
  test('the anonymous scope inserts a row and reads, updates and deletes none, while the admin scope reads it', async ({
    web,
    clock,
  }) => {
    clock.set(pinnedNow)
    const expired = timingRow(expiredAt, { route: '/api/expired' })
    const fresh = timingRow(pinnedNow)
    await recordTiming(web, expired.finishedAt, { route: expired.route })

    const anonymousReach = await web.asAnonymous(async (scope) => {
      await scope.sql.insert(requestTimings).values(fresh)
      const updated = await scope.sql.update(requestTimings).set({ status: 500 })
      const deleted = await scope.sql.delete(requestTimings)
      return {
        read: await readAll(scope),
        updated: updated.rowCount,
        deleted: deleted.rowCount,
      }
    })

    expect(anonymousReach).toEqual({ read: [], updated: 0, deleted: 0 })
    expect(await web.asAdmin(admin, readAll)).toEqual([expired, fresh])
  })

  test('the admin scope reads rows and inserts, updates and deletes none', async ({
    web,
    clock,
  }) => {
    clock.set(pinnedNow)
    const expired = timingRow(expiredAt, { route: '/api/expired' })
    const fresh = timingRow(pinnedNow)
    await recordTiming(web, expired.finishedAt, { route: expired.route })
    await recordTiming(web, fresh.finishedAt)

    const reach = await web.asAdmin(admin, async (scope) => ({
      read: await readAll(scope),
      inserted: await refusalOf(scope, (tx) =>
        tx.insert(requestTimings).values(timingRow(pinnedNow)),
      ),
      updated: (await scope.sql.update(requestTimings).set({ status: 500 })).rowCount,
      deleted: (await scope.sql.delete(requestTimings)).rowCount,
    }))

    expect(reach).toMatchObject({
      read: [expired, fresh],
      inserted: policyRefusal,
      updated: 0,
      deleted: 0,
    })
    expect(await web.asAdmin(admin, readAll)).toEqual([expired, fresh])
  })

  test('the user and channel scopes read, insert, update and delete no row', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(pinnedNow)
    const expired = timingRow(expiredAt, { route: '/api/expired' })
    const fresh = timingRow(pinnedNow)
    await recordTiming(web, expired.finishedAt, { route: expired.route })
    await recordTiming(web, fresh.finishedAt)
    const reachOf = async (scope: Scoped<ScopeKind>) => ({
      read: await readAll(scope),
      inserted: await refusalOf(scope, (tx) =>
        tx.insert(requestTimings).values(timingRow(pinnedNow)),
      ),
      updated: (await scope.sql.update(requestTimings).set({ status: 500 })).rowCount,
      deleted: (await scope.sql.delete(requestTimings)).rowCount,
    })

    const none = { read: [], inserted: policyRefusal, updated: 0, deleted: 0 }
    expect(await web.asUser('timings-user-a', reachOf)).toMatchObject(none)
    expect(await worker.forChannel(randomUUID(), reachOf)).toMatchObject(none)
    expect(await web.asAdmin(admin, readAll)).toEqual([expired, fresh])
  })

  test('the system scope deletes rows finished more than 30 days before the pinned clock, keeps younger ones, and reads, inserts and updates none', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(pinnedNow)
    const over30DaysAgo = new Date(pinnedNow.getTime() - 31 * dayMs)
    const exactly30DaysAgo = new Date(pinnedNow.getTime() - 30 * dayMs)
    const under30DaysAgo = new Date(pinnedNow.getTime() - 29 * dayMs)
    await recordTiming(web, over30DaysAgo, { route: '/api/over-30' })
    await recordTiming(web, exactly30DaysAgo, { route: '/api/exact-30' })
    await recordTiming(web, under30DaysAgo, { route: '/api/under-30' })

    const nonDeleteReach = await worker.asSystem(async (scope) => ({
      read: await readAll(scope),
      inserted: await refusalOf(scope, (tx) =>
        tx.insert(requestTimings).values(timingRow(pinnedNow)),
      ),
      updated: (await scope.sql.update(requestTimings).set({ status: 500 })).rowCount,
    }))
    expect(nonDeleteReach).toMatchObject({ read: [], inserted: policyRefusal, updated: 0 })

    const deleteAll = () =>
      worker.asSystem(async (scope) => (await scope.sql.delete(requestTimings)).rowCount)

    const deleted = await deleteAll()
    const kept = await web.asAdmin(admin, readAll)
    clock.advance(1)
    const deletedPastExact30 = await deleteAll()

    expect([deleted, deletedPastExact30]).toEqual([1, 1])
    expect(kept.map(({ route }) => route)).toEqual(['/api/exact-30', '/api/under-30'])
    expect((await web.asAdmin(admin, readAll)).map(({ route }) => route)).toEqual(['/api/under-30'])
  })

  test.for([
    ['negative totalMs', { totalMs: -1 }],
    ['non-array reads', { reads: {} as unknown as RequestRead[] }],
  ] as const)('a row with %s is refused by check constraint', async ([, change], { web }) => {
    const refusal = await web.asAnonymous((scope) =>
      refusalOf(scope, (tx) => tx.insert(requestTimings).values(timingRow(pinnedNow, change))),
    )

    expect(refusal).toMatchObject({ cause: { code: '23514' } })
  })
})
