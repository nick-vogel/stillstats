import { randomUUID } from 'node:crypto'
import {
  accountCancellations,
  type JobQueue,
  openWebDatabase,
  openWorkerDatabase,
} from '@creator-analytics/database'
import { migrationDatabase } from '@creator-analytics/database/testing'
import {
  pendDeletedAccountCancellation,
  recordSubscription,
  requestAccountCancellation,
} from '@creator-analytics/entitlements'
import { sql } from 'drizzle-orm'
import { describe, expect, test } from 'vitest'

const jobs: JobQueue = { send: async () => randomUUID(), count: async () => 0 }

const dayMs = 24 * 60 * 60 * 1000
const periodStart = new Date('2026-11-01T00:00:00.000Z')
const periodEnd = new Date(periodStart.getTime() + 30 * dayMs)
const tenDaysIn = new Date(periodStart.getTime() + 10 * dayMs)

describe('repro: webhook recording between requestAccountCancellation and deleteUser loses pending cancellation', () => {
  test('a subscription recorded while deleteUser is in flight is still pended', async () => {
    const db = await migrationDatabase('repro_del_wh_race')
    try {
      const userId = 'repro-race-user'
      await db.asAdmin(async (setup) => {
        await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
          userId,
          `${userId}@example.com`,
        ])
      })
      await db.asApp(async (pool) => {
        const web = await openWebDatabase(pool, { jobs, clock: () => tenDaysIn })
        const worker = await openWorkerDatabase(pool, { jobs, clock: () => tenDaysIn })

        const afterRequestCancel = Promise.withResolvers<void>()

        const delTx = web.asUser(userId, async (tx) => {
          const pended = await requestAccountCancellation(tx)
          expect(pended).toBeNull()
          afterRequestCancel.resolve()
          // The remediation makes the webhook wait for this deletion, so it cannot commit first.
          await new Promise((resolve) => setTimeout(resolve, 200))
          await tx.sql.execute(sql`delete from users where id = ${userId}`)
        })

        await afterRequestCancel.promise
        const outcome = await web.asAnonymous((tx) =>
          recordSubscription(tx, {
            userId,
            legacyChannelId: null,
            customer: 'cus_repro_race',
            subscription: 'sub_repro_raced_paid',
            plan: 'monthly',
            status: 'active',
            periodEnd,
            quantity: 1,
            purgeAfter: null,
            eventCreated: tenDaysIn,
          }),
        )
        await delTx
        // As the webhook's own second step does for an event that finds no user.
        if (outcome === 'no_user') {
          await web.asAnonymous((tx) => pendDeletedAccountCancellation(tx, 'sub_repro_raced_paid'))
        }

        const pended = await worker.asSystem((tx) => tx.sql.select().from(accountCancellations))
        expect({ outcome, pended: pended.map((row) => row.stripeSubscriptionId) }).toEqual({
          outcome: expect.any(String),
          pended: ['sub_repro_raced_paid'],
        })
      })
    } finally {
      await db.drop()
    }
  }, 60_000)
})
