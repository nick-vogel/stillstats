import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

describe('repro: missing-user webhook carrying a schedule must not call Stripe or 500-loop', () => {
  test('does not read or release a Stripe schedule when outcome is no_user', async ({ web }) => {
    const api = await startApi(web, { billing: testBilling })
    const stripe = api.fakeStripe
    if (!stripe) throw new Error('The test API started with Pro unset')

    const periodStart = new Date('2026-11-17T12:00:00.000Z')
    const periodEnd = new Date('2026-12-17T12:00:00.000Z')
    stripe.addSubscription({
      id: 'sub_after_backup_sched',
      customer: 'cus_after_backup_sched',
      periodStart,
      periodEnd,
      amountPaid: 1400,
      metadata: { stillstats_user_id: 'signed-up-after-the-backup' },
      price: testBilling.prices.monthly,
      quantity: 2,
    })
    const created = (await (
      await fetch(`${stripe.origin}/v1/subscription_schedules`, {
        method: 'POST',
        body: new URLSearchParams({ from_subscription: 'sub_after_backup_sched' }),
      })
    ).json()) as { id: string; phases: Array<{ start_date: number; end_date: number }> }
    const [phase0] = created.phases
    await fetch(`${stripe.origin}/v1/subscription_schedules/${created.id}`, {
      method: 'POST',
      body: new URLSearchParams({
        'metadata[stillstats_block_removal]': 'true',
        end_behavior: 'release',
        proration_behavior: 'none',
        'phases[0][start_date]': String(phase0?.start_date),
        'phases[0][end_date]': String(phase0?.end_date),
        'phases[0][items][0][price]': testBilling.prices.monthly,
        'phases[0][items][0][quantity]': '2',
        'phases[1][items][0][price]': testBilling.prices.monthly,
        'phases[1][items][0][quantity]': '1',
        'phases[1][duration][interval]': 'month',
      }),
    })
    stripe.enterNextPhase(created.id)
    stripe.requests.length = 0

    const response = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId: 'signed-up-after-the-backup',
        subscription: 'sub_after_backup_sched',
        quantity: 1,
        schedule: created.id,
      }),
    )

    expect(response.status).toBe(200)
    expect(api.reporter.reports).toEqual([
      {
        message: 'A paid Stripe subscription names no user',
        context: { stripeObject: 'sub_after_backup_sched' },
      },
    ])
    expect(stripe.requests).toEqual([])
  })

  test('does not answer 500 or repeat the missing-user alert when Stripe is down and event carries a schedule', async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const stripe = api.fakeStripe
    if (!stripe) throw new Error('The test API started with Pro unset')
    stripe.failAll(500)

    const response = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId: 'signed-up-after-the-backup',
        subscription: 'sub_after_backup_sched_down',
        quantity: 1,
        schedule: 'sub_sched_down',
      }),
    )

    expect(response.status).toBe(200)
    expect(api.reporter.reports).toEqual([
      {
        message: 'A paid Stripe subscription names no user',
        context: { stripeObject: 'sub_after_backup_sched_down' },
      },
    ])
  })
})
