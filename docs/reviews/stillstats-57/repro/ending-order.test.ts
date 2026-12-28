// Limits: the fake providers cannot establish delivery frequency or real Portal timing. Check those
// in a Stripe sandbox and sign in on the deployed product for the real Google connection.
import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { entitlementsOf, seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  fakeStripeOf,
  scheduleReleasedEvent,
  seedStripeSubscription,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'
import { openWebDatabase, type WebDatabase } from '../../../../packages/database/src/index.ts'
import {
  migrationDatabase,
  test as transactional,
} from '../../../../packages/database/test/harness.ts'

const owner = { sub: '977789', email: 'order@example.com', name: 'Order' }
const periodEnd = new Date('2027-01-17T12:00:00Z')
const created = new Date('2026-12-27T12:00:00Z')
const route = '/api/me/block-removal'

async function setup(web: WebDatabase, cancelling = false) {
  const api = await startApi(web, { billing: testBilling })
  const browser = await signIn(api, owner)
  const userId = await userIdOf(web, owner.email)
  const stripe = fakeStripeOf(api)
  stripe.setNow(created)
  const fields = { userId, periodEnd, quantity: 2, created }
  seedStripeSubscription(stripe, { ...fields, cancelAtPeriodEnd: cancelling })
  const send = async (body: string) => {
    expect((await deliverStripeEvent(api, body)).status).toBe(200)
  }
  const lastSchedule = () => {
    const id = stripe.scheduleRequests.findLast((request) => request.action === 'update')?.schedule
    if (!id) throw new Error('Expected a schedule update')
    return id
  }
  return { api, browser, stripe, fields, send, lastSchedule }
}

test('a keep in flight preserves the replacement and drops only its chosen channels at renewal', async () => {
  const db = await migrationDatabase('ending_keep')
  try {
    await db.asApp(async (pool) => {
      const web = await openWebDatabase(pool, {
        jobs: { send: async () => randomUUID(), count: async () => 0 },
      })
      let interpose: (() => Promise<void>) | undefined
      const wrapped: WebDatabase = {
        ...web,
        asUser: (id, work) =>
          web.asUser(id, async (tx) => {
            if (interpose && stripe.scheduleRequests.some((r) => r.action === 'release')) {
              const run = interpose
              interpose = undefined
              // The first pro_state call follows the schedule read. Other HTTP requests commit
              // on other connections while the keep still owns this one.
              const execute = tx.sql.execute.bind(tx.sql)
              let paused = false
              tx.sql.execute = (async (...args: Parameters<typeof execute>) => {
                if (!paused) {
                  paused = true
                  await run()
                }
                return execute(...args)
              }) as typeof execute
            }
            return work(tx)
          }),
      }
      const { api, browser, stripe, fields, send, lastSchedule } = await setup(wrapped)
      for (let n = 0; n < 6; n++) await seedChannel(api, browser, `UC-order-${n}`)
      await send(subscriptionUpdatedEvent(fields))
      const preview = await browser.fetch(route)
      expect(preview.status).toBe(200)
      const ids: string[] = (await preview.json()).channels.reverse()
      expect(ids).toHaveLength(6)
      const remove = async (leaving: string[]) => {
        expect((await browser.postJson(route, { blocks: 1, leaving })).status).toBe(200)
        return lastSchedule()
      }
      const first = await remove(ids.slice(4))
      const chosen = ids.slice(0, 2)
      interpose = async () => {
        await send(scheduleReleasedEvent(first))
        expect((await entitlementsOf(browser)).removal).toBeNull()
        expect(await remove(chosen)).not.toBe(first)
        expect((await entitlementsOf(browser)).removal?.blocks).toBe(1)
      }
      expect((await browser.fetch(route, { method: 'DELETE' })).status).toBe(200)
      expect(interpose).toBeUndefined()
      const before = await entitlementsOf(browser)
      const schedule = lastSchedule()
      stripe.setNow(periodEnd)
      stripe.enterNextPhase(schedule)
      await send(
        subscriptionUpdatedEvent({
          ...fields,
          schedule,
          quantity: 1,
          created: periodEnd,
          periodEnd: new Date('2027-02-17T12:00:00Z'),
        }),
      )
      const after = await entitlementsOf(browser)
      const free = ids.filter(
        (id) => after.channels.find((c) => c.channelId === id)?.tier === 'free',
      )
      const purging = ids.filter((id) => after.channels.find((c) => c.channelId === id)?.purgeDate)
      expect({
        pending: before.removal?.blocks,
        free: free.map((id) => ids.indexOf(id)),
        purging: purging.map((id) => ids.indexOf(id)),
      }).toEqual({ pending: 1, free: [0, 1], purging: [0, 1] })
    })
  } finally {
    await db.drop()
  }
}, 30_000)

transactional(
  'a release delivered before the pending write does not leave a phantom removal',
  async ({ web }) => {
    let afterUpdate: (() => Promise<void>) | undefined
    const wrapped: WebDatabase = {
      ...web,
      async asUser(id, work) {
        if (afterUpdate && stripe.scheduleRequests.some((r) => r.action === 'update')) {
          const run = afterUpdate
          afterUpdate = undefined
          await run()
        }
        return web.asUser(id, work)
      },
    }
    const { api, browser, stripe, fields, send, lastSchedule } = await setup(wrapped)
    await seedChannel(api, browser, 'UC-order-early')
    await send(subscriptionUpdatedEvent(fields))
    afterUpdate = async () => {
      const schedule = lastSchedule()
      const response = await fetch(
        `${stripe.origin}/v1/subscription_schedules/${schedule}/release`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${testBilling.secretKey}` },
        },
      )
      expect(response.status).toBe(200)
      await send(scheduleReleasedEvent(schedule))
      const detached = JSON.parse(
        subscriptionUpdatedEvent({ ...fields, schedule: null, created: new Date(+created + 1000) }),
      )
      detached.id = 'evt_after_release'
      await send(JSON.stringify(detached))
    }
    const response = await browser.postJson(route, { blocks: 1, leaving: [] })
    expect([200, 409]).toContain(response.status)
    expect(afterUpdate).toBeUndefined()
    expect(await entitlementsOf(browser)).toMatchObject({ removal: null, canAddBlock: true })
  },
)

transactional(
  'a late update in the cancellation second cannot undo a live cancellation',
  async ({ web }) => {
    const { api, browser, fields, send } = await setup(web, true)
    await seedChannel(api, browser, 'UC-order-tie')
    const renewing = JSON.parse(subscriptionUpdatedEvent(fields))
    renewing.id = 'evt_renewing_before_cancel'
    renewing.data.previous_attributes = { status: 'past_due' }
    const cancel = JSON.parse(
      subscriptionUpdatedEvent({
        ...fields,
        cancelAtPeriodEnd: true,
        cancelAt: periodEnd,
      }),
    )
    cancel.id = 'evt_portal_cancel'
    cancel.data.previous_attributes = { cancel_at_period_end: false, cancel_at: null }
    await send(JSON.stringify(cancel))
    expect((await entitlementsOf(browser)).cancelsAt).toBe(periodEnd.toISOString())
    await send(JSON.stringify(renewing))
    const preview = await browser.fetch(route)
    expect(preview.status).toBe(409)
    expect(await preview.json()).toMatchObject({ refusal: 'cancellation_pending' })
    const answer = await entitlementsOf(browser)
    expect({
      cancelsAt: answer.cancelsAt,
      offersRemoval: answer.canRemoveBlock && !answer.cancelsAt,
    }).toEqual({ cancelsAt: periodEnd.toISOString(), offersRemoval: false })
  },
)
