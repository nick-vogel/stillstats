import { randomUUID } from 'node:crypto'
import {
  channels,
  freePeriods,
  type JobQueue,
  memberships,
  openWebDatabase,
  openWorkerDatabase,
  proEnds,
  proPicks,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { migrationDatabase } from '@creator-analytics/database/testing'
import {
  createProGrant,
  entitlementOf,
  pickProChannel,
  recordSubscription,
  removeProGrant,
} from '@creator-analytics/entitlements'
import { sql } from 'drizzle-orm'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const jobs: JobQueue = { send: async () => randomUUID(), count: async () => 0 }
const now = new Date('2027-01-01T12:00:00.000Z')
const clock = () => now
const dayMs = 24 * 60 * 60 * 1000
const purgeAfter = new Date(now.getTime() + 30 * dayMs)

async function connectChannel(worker: WorkerDatabase, ownerId: string, minutesAgo: number) {
  const channelId = randomUUID()
  await worker.forChannel(channelId, async (scope) => {
    await scope.sql.insert(channels).values({ id: channelId, youtubeChannelId: `UC${channelId}` })
    await scope.sql.insert(memberships).values({
      channelId,
      userId: ownerId,
      role: 'owner',
      createdAt: new Date(now.getTime() - minutesAgo * 60 * 1000),
    })
  })
  return channelId
}

async function seenWaiting(pool: pg.Pool, settled: () => boolean, call: string): Promise<boolean> {
  const deadline = Date.now() + 5_000
  while (!settled() && Date.now() < deadline) {
    const { rows } = await pool.query(
      `select 1 from pg_stat_activity
        where datname = current_database() and pid <> pg_backend_pid()
          and wait_event_type = 'Lock' and query like $1`,
      [call],
    )
    if (rows.length > 0) return true
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return false
}

describe('repro: end_pro_grant and pick_pro_channel skip the user_subscriptions advisory lock', () => {
  let db: Awaited<ReturnType<typeof migrationDatabase>>

  beforeAll(async () => {
    db = await migrationDatabase('repro_grant_end_first_sub')
  }, 60_000)

  afterAll(async () => {
    await db?.drop()
  })

  test('end_pro_grant racing a granted user first subscription keeps paid picks clean and dates the ended ones', async () => {
    const ownerId = `repro-end-${randomUUID()}`
    await db.asAdmin((setup) =>
      setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
        ownerId,
        `${ownerId}@example.com`,
      ]),
    )

    await db.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs, clock })
      const ids: string[] = []
      for (let n = 1; n <= 8; n++) ids.push(await connectChannel(worker, ownerId, 8 - n))

      const granted = await web.asAdmin('repro-admin', (tx) =>
        createProGrant(tx, { email: `${ownerId}@example.com`, blocks: 1, endsAt: null }),
      )
      expect(granted.ok).toBe(true)
      if (!granted.ok) return

      const recorded = Promise.withResolvers<void>()
      const release = Promise.withResolvers<void>()
      const firstSub = web.asAnonymous(async (tx) => {
        const outcome = await recordSubscription(tx, {
          userId: ownerId,
          legacyChannelId: null,
          customer: `cus_${ownerId}`,
          subscription: `sub_${ownerId}`,
          plan: 'monthly',
          status: 'active',
          periodEnd: null,
          quantity: 1,
          purgeAfter: null,
          eventCreated: now,
        })
        recorded.resolve()
        await release.promise
        return outcome
      })
      await recorded.promise

      let settled = false
      const ending = web
        .asAdmin('repro-admin', (tx) => removeProGrant(tx, granted.grantId))
        .finally(() => {
          settled = true
        })
      const waited = await seenWaiting(pool, () => settled, '%end_pro_grant(%')
      release.resolve()
      const [subOutcome, removed] = await Promise.all([firstSub, ending])

      expect({ waited, subOutcome, removed }).toEqual({
        waited: true,
        subOutcome: 'recorded',
        removed: true,
      })

      const picks = await web.asUser(ownerId, (tx) =>
        tx.sql.select({ channelId: proPicks.channelId }).from(proPicks),
      )
      const ends = await web.asUser(ownerId, (tx) =>
        tx.sql
          .select({ channelId: proEnds.channelId, purgeAfter: proEnds.purgeAfter })
          .from(proEnds),
      )
      const free = await web.asUser(ownerId, (tx) =>
        tx.sql.select({ channelId: freePeriods.channelId }).from(freePeriods),
      )
      const ent5 = await web.asUser(ownerId, (tx) => entitlementOf(tx, ids[4] ?? ''))

      expect(picks.map((row) => row.channelId).sort()).toEqual(ids.slice(0, 4).sort())
      expect(ends.map((row) => row.channelId).sort()).toEqual(ids.slice(4, 8).sort())
      expect(free.map((row) => row.channelId).sort()).toEqual(ids.slice(4, 8).sort())
      expect(ent5).toEqual({ tier: 'free', purgeDate: purgeAfter })
    })
  })

  test('pick_pro_channel racing a granted user first subscription sees the new paid slots', async () => {
    const ownerId = `repro-pick-${randomUUID()}`
    await db.asAdmin((setup) =>
      setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
        ownerId,
        `${ownerId}@example.com`,
      ]),
    )

    await db.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs, clock })
      for (let n = 1; n <= 4; n++) await connectChannel(worker, ownerId, 10 - n)
      await web.asAdmin('repro-admin', (tx) =>
        createProGrant(tx, { email: `${ownerId}@example.com`, blocks: 1, endsAt: null }),
      )

      let fifth = ''
      const recorded = Promise.withResolvers<void>()
      const release = Promise.withResolvers<void>()
      const firstSub = web.asAnonymous(async (tx) => {
        const outcome = await recordSubscription(tx, {
          userId: ownerId,
          legacyChannelId: null,
          customer: `cus_${ownerId}`,
          subscription: `sub_${ownerId}`,
          plan: 'monthly',
          status: 'active',
          periodEnd: null,
          quantity: 1,
          purgeAfter: null,
          eventCreated: now,
        })
        fifth = await connectChannel(worker, ownerId, 0)
        recorded.resolve()
        await release.promise
        return outcome
      })
      await recorded.promise

      let settled = false
      const picking = web
        .asUser(ownerId, (tx) => pickProChannel(tx, fifth))
        .finally(() => {
          settled = true
        })
      const waited = await seenWaiting(pool, () => settled, '%pick_pro_channel(%')
      release.resolve()
      const [, pickAnswer] = await Promise.all([firstSub, picking])

      expect(waited).toBe(true)
      expect(pickAnswer).toEqual({ ok: true, changed: true })
      const { rows } = await web.asUser(ownerId, (tx) =>
        tx.sql.execute<{ pro: boolean }>(sql`select pro_state(${fifth}::uuid) as pro`),
      )
      expect(rows[0]?.pro).toBe(true)
    })
  })
})
