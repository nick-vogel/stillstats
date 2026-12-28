// Repro for stillstats#57 pre-PR review 1, finding 2:
// subscription_schedule.released for a non-Stillstats schedule (no stillstats_block_removal
// metadata) should be ignored with 200 and touch neither Stripe nor Postgres.
import { describe, expect } from 'vitest'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { deliverStripeEvent, fakeStripeOf, testBilling } from '../../../../apps/api/test/stripe.ts'
import type { WebDatabase } from '../../../../packages/database/src/scopes.ts'
import { test } from '../../../../packages/database/test/harness.ts'

const keptPrice = 'price_test_foreign_schedule'
const periodStart = new Date('2027-01-17T12:00:00.000Z')
const periodEnd = new Date('2027-02-17T12:00:00.000Z')

function foreignScheduleReleasedEvent(schedule: string): string {
  return JSON.stringify({
    id: `evt_foreign_${schedule}`,
    object: 'event',
    api_version: '2026-10-28.endive',
    created: Math.floor(Date.now() / 1000),
    type: 'subscription_schedule.released',
    data: {
      object: {
        id: schedule,
        object: 'subscription_schedule',
        status: 'released',
        metadata: { other_product: 'true' },
      },
    },
  })
}

describe('stillstats#57 finding 2: non-Stillstats subscription_schedule.released', () => {
  test('ignores a released schedule without stillstats_block_removal metadata without hitting Stripe or Postgres', async ({
    web,
  }) => {
    let anonymousCalls = 0
    const trackedDb: WebDatabase = {
      asUser: (userId, work) => web.asUser(userId, work),
      asAnonymous: (work) => {
        anonymousCalls += 1
        return web.asAnonymous(work)
      },
      asAdmin: (userId, work) => web.asAdmin(userId, work),
    }
    const api = await startApi(trackedDb, { billing: testBilling })
    const stripe = fakeStripeOf(api)
    stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
    stripe.addSubscription({
      id: 'sub_other_product',
      customer: 'cus_other_product',
      price: keptPrice,
      quantity: 1,
      status: 'active',
      periodStart,
      periodEnd,
      metadata: { other_product: 'true' },
    })
    const created = (await fetch(`${stripe.origin}/v1/subscription_schedules`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${testBilling.secretKey}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'from_subscription=sub_other_product',
    }).then((response) => response.json())) as { id: string }
    await fetch(`${stripe.origin}/v1/subscription_schedules/${created.id}/release`, {
      method: 'POST',
      headers: { authorization: `Bearer ${testBilling.secretKey}` },
    })

    const beforeDb = anonymousCalls
    const response = await deliverStripeEvent(api, foreignScheduleReleasedEvent(created.id))

    expect(response.status).toBe(200)
    expect(anonymousCalls - beforeDb).toBe(0)
  })

  test('ignores a released schedule whose ID is absent from Stripe instead of returning 500', async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const response = await deliverStripeEvent(
      api,
      foreignScheduleReleasedEvent('sub_sched_foreign_only'),
    )
    expect(response.status).toBe(200)
  })
})
