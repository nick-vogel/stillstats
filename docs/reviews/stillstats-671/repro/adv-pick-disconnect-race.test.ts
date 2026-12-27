import { randomUUID } from 'node:crypto'
import {
  channels,
  memberships,
  openWebDatabase,
  openWorkerDatabase,
  proPicks,
} from '@creator-analytics/database'
import {
  type MigrationDatabase,
  migrationDatabase,
  noJobs,
  pickChannel,
  recordUserSubscription,
  seedUser,
  unpickChannel,
} from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const now = new Date('2027-01-01T12:00:00.000Z')
const clock = () => now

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

describe('pick_pro_channel racing with a concurrent channel disconnect under 0064_pick_insert_owner', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('adv_pick_disconnect_race')
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('picking a channel disconnected while waiting on user_subscriptions answers not_connected instead of throwing 42501', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: noJobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock })
      const ownerId = `adv-pick-disc-${randomUUID()}`
      await seedUser(web, ownerId)

      const connect = async (minutesAgo: number) => {
        const channelId = randomUUID()
        await worker.forChannel(channelId, async (scope) => {
          await scope.sql
            .insert(channels)
            .values({ id: channelId, youtubeChannelId: `UC${channelId}` })
          await scope.sql.insert(memberships).values({
            channelId,
            userId: ownerId,
            role: 'owner',
            createdAt: new Date(now.getTime() - minutesAgo * 60 * 1000),
          })
        })
        return channelId
      }

      const first = await connect(10)
      const second = await connect(5)
      await web.asAnonymous((scope) =>
        recordUserSubscription(scope, {
          userId: ownerId,
          customer: `cus_${ownerId}`,
          subscription: `sub_${ownerId}`,
          plan: 'monthly',
          status: 'active',
          periodEnd: null,
          quantity: 1,
          eventCreated: now,
        }),
      )
      await web.asUser(ownerId, (scope) =>
        unpickChannel(scope, second, new Date(now.getTime() + 30 * 86_400_000)),
      )

      let releaseUnpick = () => {}
      const released = new Promise<void>((resolve) => {
        releaseUnpick = resolve
      })
      let unpickLocked = () => {}
      const locked = new Promise<void>((resolve) => {
        unpickLocked = resolve
      })

      // unpick_pro_channel locks user_subscriptions FOR UPDATE without pg_advisory_xact_lock.
      const unpicking = web.asUser(ownerId, async (scope) => {
        const answer = await unpickChannel(scope, first, new Date(now.getTime() + 30 * 86_400_000))
        unpickLocked()
        await released
        return answer
      })
      await locked

      let pickDone = false
      const picking = web
        .asUser(ownerId, (scope) => pickChannel(scope, second))
        .finally(() => {
          pickDone = true
        })

      // Wait until pick_pro_channel has read memberships ('owner') and blocked on user_subscriptions.
      const waited = await database.asAdmin((admin) =>
        seenWaiting(admin, () => pickDone, '%pick_pro_channel%'),
      )
      expect(waited).toBe(true)

      // Concurrent disconnect ends the owner's membership (retention-engine.ts:108).
      await web.asUser(ownerId, (scope) =>
        scope.sql.delete(memberships).where(eq(memberships.channelId, second)),
      )

      releaseUnpick()
      await unpicking
      const answer = await picking

      expect(answer).toEqual({ outcome: 'not_connected', turnedPro: [] })
      const remaining = await worker.forChannel(second, (scope) =>
        scope.sql.select({ channelId: proPicks.channelId }).from(proPicks),
      )
      expect(remaining).toEqual([])
    })
  })
})
