import { randomUUID } from 'node:crypto'
import { type JobQueue, openWebDatabase } from '@creator-analytics/database'
import { migrationDatabase, recordUserSubscription } from '@creator-analytics/database/testing'
import { requestAccountCancellation } from '@creator-analytics/entitlements'
import { sql } from 'drizzle-orm'
import { describe, expect, test } from 'vitest'

const dayMs = 24 * 60 * 60 * 1000
const periodStart = new Date('2026-11-01T00:00:00.000Z')
const periodEnd = new Date(periodStart.getTime() + 30 * dayMs)
const tenDaysIn = new Date(periodStart.getTime() + 10 * dayMs)

const recordingJobs: JobQueue = {
  send: async () => randomUUID(),
  count: async () => 0,
}

describe('repro: concurrent DELETE /api/me hits 23505 on account_cancellations unique constraint', () => {
  test('two concurrent account deletions for a paid user both succeed without unique violation', async () => {
    const db = await migrationDatabase('repro_concurrent_del')
    try {
      const userId = 'repro-concurrent-paid-user'
      await db.asAdmin(async (setup) => {
        await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
          userId,
          `${userId}@example.com`,
        ])
      })
      await db.asApp(async (pool) => {
        const web = await openWebDatabase(pool, { jobs: recordingJobs, clock: () => tenDaysIn })
        await web.asAnonymous((tx) =>
          recordUserSubscription(tx, {
            userId,
            customer: 'cus_repro_conc',
            subscription: 'sub_repro_conc',
            plan: 'monthly',
            status: 'active',
            periodEnd,
            eventCreated: tenDaysIn,
          }),
        )

        const tx1Inserted = Promise.withResolvers<void>()
        const tx2Entered = Promise.withResolvers<void>()

        const tx1 = web.asUser(userId, async (tx) => {
          try {
            await requestAccountCancellation(tx)
          } finally {
            tx1Inserted.resolve()
          }
          await tx2Entered.promise
          await new Promise((resolve) => setTimeout(resolve, 80))
          await tx.sql.execute(sql`delete from users where id = ${userId}`)
        })

        const tx2 = web.asUser(userId, async (tx) => {
          await tx1Inserted.promise
          tx2Entered.resolve()
          await requestAccountCancellation(tx)
          await tx.sql.execute(sql`delete from users where id = ${userId}`)
        })

        const [first, second] = await Promise.allSettled([tx1, tx2])
        expect(first.status).toBe('fulfilled')
        expect(second.status).toBe('fulfilled')
      })
    } finally {
      await db.drop()
    }
  }, 60_000)
})
