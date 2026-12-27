import { randomUUID } from 'node:crypto'
import {
  channels,
  memberships,
  openWebDatabase,
  openWorkerDatabase,
} from '@creator-analytics/database'
import {
  grantBlocks,
  type MigrationDatabase,
  migrationDatabase,
  noJobs,
  pickChannel,
  recordUserSubscription,
  seedUser,
} from '@creator-analytics/database/testing'
import { sql } from 'drizzle-orm'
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

describe('pick_pro_channel / fillFreeSlot racing with a first subscription on a granted user', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('adv_pick_first_sub')
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('picking a newly connected 5th channel while the first subscription commits sees the new paid block instead of refusing no_free_slot', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: noJobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock })
      const ownerId = `adv-pick-sub-${randomUUID()}`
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

      const ids: string[] = []
      for (let n = 1; n <= 4; n++) ids.push(await connect(10 - n))
      await grantBlocks(web, { email: `${ownerId}@example.com`, blocks: 1 })

      let releaseSub = () => {}
      const released = new Promise<void>((resolve) => {
        releaseSub = resolve
      })
      let subRecorded = () => {}
      const recorded = new Promise<void>((resolve) => {
        subRecorded = resolve
      })

      const subscribing = web.asAnonymous(async (scope) => {
        const answer = await recordUserSubscription(scope, {
          userId: ownerId,
          customer: `cus_${ownerId}`,
          subscription: `sub_${ownerId}`,
          plan: 'monthly',
          status: 'active',
          periodEnd: null,
          quantity: 1,
          eventCreated: now,
        })
        subRecorded()
        await released
        return answer
      })

      await Promise.race([recorded, subscribing])

      // 5th channel connects right after record_user_subscription finished filling (while tx is still open)
      const fifth = await connect(1)

      let pickSettled = false
      const picking = web
        .asUser(ownerId, (scope) => pickChannel(scope, fifth))
        .finally(() => {
          pickSettled = true
        })

      const waited = await seenWaiting(pool, () => pickSettled, '%pick_pro_channel(%')
      releaseSub()

      const [subAnswer, pickAnswer] = await Promise.all([subscribing, picking])
      expect(waited).toBe(true)
      expect(subAnswer).toEqual({ outcome: 'recorded', turnedPro: [] })
      expect(pickAnswer).toEqual({ outcome: 'picked', turnedPro: [fifth] })

      const fifthPro = await web.asUser(ownerId, (scope) =>
        scope.sql
          .execute<{ pro: boolean }>(sql`select pro_state(${fifth}::uuid) as pro`)
          .then(({ rows }) => rows[0]?.pro === true),
      )
      expect(fifthPro).toBe(true)
    })
  })
})
