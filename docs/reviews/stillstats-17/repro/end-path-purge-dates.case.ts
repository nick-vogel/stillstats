// Pre-PR review 1 of stillstats#17, findings 1 and 2: the subscription end path of
// record_user_subscription (packages/database/drizzle/0045_block_removal.sql, the
// `ELSIF ends_purge_after IS NOT NULL` branch) dates the wrong picks.
// Not a test file where it stands. Copy it into packages/database/test/ as a .test.ts, then run
// from the repo root:
//   cp docs/reviews/stillstats-17/repro/end-path-purge-dates.case.ts packages/database/test/end-path-purge-dates.test.ts
//   pnpm exec vitest run packages/database/test/end-path-purge-dates.test.ts
// Red at HEAD f5239069 on both tests: finding 1 receives the grant end's 2026-12-01 date where the
// subscription end's 2027-03-01 is expected; finding 2 receives null for picks 5 to 8. Delete the
// copy afterwards; the remediation writes its own tests in packages/database/test/subscriptions.test.ts.
import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { channels, memberships, proEnds } from '../src/schema.ts'
import type { Scoped, ScopeKind, WebDatabase, WorkerDatabase } from '../src/scopes.ts'
import { test } from './harness.ts'
import { endGrant, grantBlocks, recordUserSubscription } from './pro.ts'
import { seedUser } from './seed.ts'

const ownerId = 'review-end-owner'
const createdAt = new Date('2026-11-17T12:00:00.000Z')
const periodEnd = new Date('2026-12-17T12:00:00.000Z')
const later = (minutes: number) => new Date(createdAt.getTime() + minutes * 60_000)
const connected = (n: number) => new Date(createdAt.getTime() - (20 - n) * 3_600_000)

async function ownedChannels(web: WebDatabase, worker: WorkerDatabase, count: number) {
  await seedUser(web, ownerId)
  const ids: string[] = []
  for (let n = 1; n <= count; n++) {
    const channelId = randomUUID()
    await worker.forChannel(channelId, async (scope) => {
      await scope.sql.insert(channels).values({ id: channelId, youtubeChannelId: `UC${channelId}` })
      await scope.sql
        .insert(memberships)
        .values({ channelId, userId: ownerId, role: 'owner', createdAt: connected(n) })
    })
    ids.push(channelId)
  }
  return ids
}

const record =
  (fields: Partial<Parameters<typeof recordUserSubscription>[1]>) => (scope: Scoped<'anonymous'>) =>
    recordUserSubscription(scope, {
      customer: 'cus_review',
      subscription: 'sub_review',
      plan: 'monthly',
      status: 'active',
      periodEnd,
      quantity: 1,
      purgeAfter: null,
      userId: ownerId,
      legacyChannelId: null,
      eventCreated: createdAt,
      ...fields,
    })

const proOf = (id: string) => (scope: Scoped<ScopeKind>) =>
  scope.sql
    .execute<{ pro: boolean }>(sql`select pro_state(${id}::uuid) as pro`)
    .then(({ rows }) => rows[0]?.pro ?? false)

const purgeOf = (id: string) => (scope: Scoped<ScopeKind>) =>
  scope.sql
    .select({ purgeAfter: proEnds.purgeAfter })
    .from(proEnds)
    .where(eq(proEnds.channelId, id))
    .then(([row]) => row?.purgeAfter ?? null)

describe('review stillstats-17 #1: a pick a disconnect turns Pro keeps a stale purge date', () => {
  test('a subscription end gives the pick the disconnect turned Pro a purge date 30 days out', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(later(-1))
    const ids = await ownedChannels(web, worker, 8)
    const { grantId } = await grantBlocks(web, { email: `${ownerId}@example.com`, blocks: 1 })
    await web.asAnonymous(record({ plan: null, periodEnd: null }))
    const grantEndPurge = new Date('2026-12-01T12:00:00.000Z')
    await web.asAdmin('grants-admin', (scope) => endGrant(scope, grantId ?? '', grantEndPurge))
    const fifth = ids[4] ?? ''
    expect(await web.asUser(ownerId, purgeOf(fifth))).toEqual(grantEndPurge)

    await web.asUser(ownerId, (scope) =>
      scope.sql.delete(memberships).where(eq(memberships.channelId, ids[0] ?? '')),
    )
    expect(await web.asUser(ownerId, proOf(fifth))).toBe(true)

    const endPurge = new Date('2027-03-01T12:00:00.000Z')
    await web.asAnonymous(
      record({ status: 'canceled', purgeAfter: endPurge, eventCreated: later(5) }),
    )

    expect(await web.asUser(ownerId, proOf(fifth))).toBe(false)
    expect(await web.asUser(ownerId, purgeOf(fifth))).toEqual(endPurge)
  })
})

describe('review stillstats-17 #2: an end event that carries the lower quantity dates every rank that was Pro', () => {
  test('an end recorded at quantity 1 over a stored quantity 2 dates all 8 picks', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, 8)
    await web.asAnonymous(record({ plan: null, periodEnd: null }))
    await web.asAnonymous(record({ quantity: 2, eventCreated: later(1) }))
    const before = await web.asUser(ownerId, (s) => Promise.all(ids.map((id) => proOf(id)(s))))
    expect(before).toEqual(ids.map(() => true))

    const endPurge = new Date('2027-01-16T12:00:00.000Z')
    await web.asAnonymous(
      record({ status: 'canceled', quantity: 1, purgeAfter: endPurge, eventCreated: later(3) }),
    )

    const purges = await web.asUser(ownerId, (s) => Promise.all(ids.map((id) => purgeOf(id)(s))))
    expect(purges).toEqual(ids.map(() => endPurge))
  })
})
