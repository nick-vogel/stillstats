// Repro for stillstats#57 pre-PR review 1, finding 1:
// TOCTOU race in DELETE /api/me/block-removal between the lockless read in blockRemovalOf(tx)
// and the unconditional clear in cancel_block_removal().
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  connectEachItsOwnMinute,
  entitlementsOf,
  seedChannel,
  signIn,
  userIdOf,
} from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  fakeStripeOf,
  scheduleReleasedEvent,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'
import { openWebDatabase } from '../../../../packages/database/src/open.ts'
import type { WebDatabase } from '../../../../packages/database/src/scopes.ts'
import {
  type MigrationDatabase,
  migrationDatabase,
} from '../../../../packages/database/test/migration-database.ts'

const owner = { sub: '977799', email: 'toctou-owner@example.com', name: 'TOCTOU Owner' }
const keptPrice = 'price_test_removal_kept'
const periodEnd = new Date('2027-02-17T12:00:00.000Z')
const nextPeriodEnd = new Date('2027-03-17T12:00:00.000Z')

describe('stillstats#57 finding 1: DELETE /api/me/block-removal TOCTOU race', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('stillstats57_repro_toctou')
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('keeps a replacement removal scheduled between blockRemovalOf(tx) and cancelBlockRemoval(tx)', async () => {
    let now = new Date('2027-01-17T12:00:00.000Z')
    const clock = {
      isSet: () => true,
      now: () => now,
      set: (date: Date) => {
        now = date
      },
      reset: () => {},
    }
    const stubJobs = { send: async () => 'job-id', count: async () => 0 }

    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: stubJobs, clock: () => now })
      let fireBeforeCancel: (() => Promise<void>) | null = null
      let fired = false
      const wrappedDb: WebDatabase = {
        asUser(userId, work) {
          return web.asUser(userId, async (tx) => {
            const origExecute = tx.sql.execute.bind(tx.sql)
            tx.sql.execute = (async (...args: Parameters<typeof origExecute>) => {
              if (
                fireBeforeCancel &&
                !fired &&
                JSON.stringify(args[0]).includes('cancel_block_removal')
              ) {
                fired = true
                const interpose = fireBeforeCancel
                fireBeforeCancel = null
                await interpose()
              }
              return origExecute(...args)
            }) as typeof tx.sql.execute
            return work(tx)
          })
        },
        asAnonymous: (work) => web.asAnonymous(work),
        asAdmin: (userId, work) => web.asAdmin(userId, work),
      }

      const api = await startApi(wrappedDb, { billing: testBilling })
      const browser = await signIn(api, owner)
      const owned = await connectEachItsOwnMinute(clock, 6, (n) =>
        seedChannel(api, browser, `UC-toctou-${n}`),
      )
      const userId = await userIdOf(web, owner.email)
      const stripe = fakeStripeOf(api)
      stripe.setNow(now)
      stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
      seedStripeSubscription(stripe, {
        userId,
        price: keptPrice,
        periodEnd,
        quantity: 2,
        cancelAtPeriodEnd: false,
      })
      expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(
        200,
      )
      expect(
        (
          await deliverStripeEvent(
            api,
            subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
          )
        ).status,
      ).toBe(200)

      const leaving = [owned[0] ?? '', owned[2] ?? '']
      expect((await browser.postJson('/api/me/block-removal', { blocks: 1, leaving })).status).toBe(
        200,
      )
      const sched1 = stripe.scheduleRequests.find((r) => r.action === 'update')?.schedule
      if (!sched1) throw new Error('Expected initial schedule ID')

      fireBeforeCancel = async () => {
        expect((await deliverStripeEvent(api, scheduleReleasedEvent(sched1))).status).toBe(200)
        expect(
          (await browser.postJson('/api/me/block-removal', { blocks: 1, leaving })).status,
        ).toBe(200)
      }

      expect((await browser.fetch('/api/me/block-removal', { method: 'DELETE' })).status).toBe(200)
      expect(fired).toBe(true)

      const afterDelete = await entitlementsOf(browser)
      expect(afterDelete.removal).toEqual({ blocks: 1, endsAt: periodEnd.toISOString() })
      expect(
        owned.filter(
          (id) => afterDelete.channels.find((c) => c.channelId === id)?.leavesAt !== null,
        ),
      ).toEqual(leaving)

      expect(
        (
          await deliverStripeEvent(
            api,
            subscriptionUpdatedEvent({
              userId,
              quantity: 1,
              price: keptPrice,
              periodEnd: nextPeriodEnd,
              schedule: null,
            }),
          )
        ).status,
      ).toBe(200)
      const afterCut = await entitlementsOf(browser)
      expect(owned.map((id) => afterCut.channels.find((c) => c.channelId === id)?.tier)).toEqual([
        'free',
        'paid',
        'free',
        'paid',
        'paid',
        'paid',
      ])
    })
  })
})
