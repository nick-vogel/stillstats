import { randomUUID } from 'node:crypto'
import {
  channels,
  memberships,
  openWebDatabase,
  openWorkerDatabase,
  proEnds,
  proPicks,
} from '@creator-analytics/database'
import {
  endGrant,
  grantBlocks,
  type MigrationDatabase,
  migrationDatabase,
  noJobs,
  recordUserSubscription,
  seedUser,
} from '@creator-analytics/database/testing'
import { entitlementOf, historyReadable } from '@creator-analytics/entitlements'
import { eq, sql } from 'drizzle-orm'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const now = new Date('2027-01-01T12:00:00.000Z')
const clock = () => now
const dayMs = 24 * 60 * 60 * 1000
const purgeAfter = new Date(now.getTime() + 30 * dayMs)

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

describe('end_pro_grant racing with a first subscription on a granted user', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('adv_end_grant_first_sub')
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('end_pro_grant waits for the first subscription, preserves Pro channels 1-4 without purge dates, and dates and unpicks channels 5-8', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: noJobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock })
      const ownerId = `adv-end-sub-${randomUUID()}`
      await seedUser(web, ownerId)

      const ids: string[] = []
      for (let n = 1; n <= 8; n++) {
        const channelId = randomUUID()
        await worker.forChannel(channelId, async (scope) => {
          await scope.sql
            .insert(channels)
            .values({ id: channelId, youtubeChannelId: `UC${channelId}` })
          await scope.sql.insert(memberships).values({
            channelId,
            userId: ownerId,
            role: 'owner',
            createdAt: new Date(now.getTime() - (10 - n) * 60 * 1000),
          })
        })
        ids.push(channelId)
      }

      const { grantId } = await grantBlocks(web, { email: `${ownerId}@example.com`, blocks: 1 })
      if (!grantId) throw new Error('Grant not created')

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

      let endSettled = false
      const ending = web
        .asAdmin('adv-admin', (scope) => endGrant(scope, grantId, purgeAfter))
        .finally(() => {
          endSettled = true
        })

      const waited = await seenWaiting(pool, () => endSettled, '%end_pro_grant(%')
      releaseSub()

      const [subAnswer, endAnswer] = await Promise.all([subscribing, ending])
      expect(waited).toBe(true)
      expect(subAnswer).toEqual({ outcome: 'recorded', turnedPro: ids.slice(4, 8) })
      expect(endAnswer).toBe('ended')

      const state = await web.asUser(ownerId, async (scope) => {
        const pro: boolean[] = []
        const readable: boolean[] = []
        for (const id of ids) {
          const { rows } = await scope.sql.execute<{ pro: boolean }>(
            sql`select pro_state(${id}::uuid) as pro`,
          )
          pro.push(rows[0]?.pro === true)
          readable.push(historyReadable(await entitlementOf(scope, id)))
        }
        const endsRows = await scope.sql
          .select({ channelId: proEnds.channelId, purgeAfter: proEnds.purgeAfter })
          .from(proEnds)
        const purges = ids.map(
          (id) => endsRows.find((row) => row.channelId === id)?.purgeAfter ?? null,
        )
        const picks = await scope.sql
          .select({ channelId: proPicks.channelId })
          .from(proPicks)
          .where(eq(proPicks.userId, ownerId))
        return {
          pro,
          readable,
          purges,
          pickedIds: picks.map((p) => p.channelId).sort(),
        }
      })

      expect(state).toEqual({
        pro: [true, true, true, true, false, false, false, false],
        purges: [null, null, null, null, purgeAfter, purgeAfter, purgeAfter, purgeAfter],
        readable: [true, true, true, true, true, true, true, true],
        pickedIds: [...ids.slice(0, 4)].sort(),
      })
    })
  })
})
