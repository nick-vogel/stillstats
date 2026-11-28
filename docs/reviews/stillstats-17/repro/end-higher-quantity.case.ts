// Pre-PR review 2 of stillstats#17, finding 1: the subscription end path of
// record_user_subscription (packages/database/drizzle/0046_end_replaces_stale_purge_dates.sql, the
// `ELSIF ends_purge_after IS NOT NULL` branch) replaces the purge date of picks that were not Pro
// when the end event carries a higher quantity than the stored row.
// Not a test file where it stands. Copy it into packages/database/test/ as a .test.ts, then run
// from the repo root:
//   cp docs/reviews/stillstats-17/repro/end-higher-quantity.case.ts packages/database/test/end-higher-quantity.test.ts
//   pnpm exec vitest run packages/database/test/end-higher-quantity.test.ts
// Red at HEAD a2bb4a45: picks 5 to 8 receive the end's 2027-01-16 where the grant end's 2026-12-01
// is expected. Green with 0045's guard restored, and green with the recommended fix. Delete the copy
// afterwards; the remediation writes its own test in packages/database/test/subscriptions.test.ts.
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

describe('review stillstats-17 round 2 #1: an end at a higher quantity moves the dates of free picks', () => {
  test('an end recorded at quantity 2 over a stored quantity 1 keeps the grant end date of picks 5 to 8', async ({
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
    const before = await web.asUser(ownerId, (s) => Promise.all(ids.map((id) => proOf(id)(s))))
    expect(before).toEqual([true, true, true, true, false, false, false, false])

    const endPurge = new Date('2027-01-16T12:00:00.000Z')
    await web.asAnonymous(
      record({ status: 'canceled', quantity: 2, purgeAfter: endPurge, eventCreated: later(5) }),
    )

    const purges = await web.asUser(ownerId, (s) => Promise.all(ids.map((id) => purgeOf(id)(s))))
    expect(purges).toEqual([
      ...ids.slice(0, 4).map(() => endPurge),
      ...ids.slice(4).map(() => grantEndPurge),
    ])
  })
})
