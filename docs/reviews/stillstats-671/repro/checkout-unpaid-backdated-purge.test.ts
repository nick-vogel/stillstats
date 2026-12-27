import type { EntitlementsAnswer } from '@creator-analytics/api-types'
import { proEnds } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { clearPurgeDate } from '@creator-analytics/entitlements'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  subscriptionCheckoutEvent,
  subscriptionDeletedEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = { sub: '992201', email: 'repro-checkout-unpaid@example.com', name: 'Checkout Owner' }

describe('startCheckout discovering an unpaid live subscription backdates purge_after to created + 30 days', () => {
  test('returning user gets an already-expired purge date locked in, and the real unpaid webhook cannot fix it', async ({
    web,
    worker,
    clock,
  }) => {
    const day = 86_400_000
    const sub1Created = new Date('2026-09-01T12:00:00.000Z')
    const sub1Ended = new Date('2026-10-01T12:00:00.000Z')
    const sub2Created = new Date('2026-11-01T12:00:00.000Z')
    const sub2UnpaidAt = new Date('2027-01-01T12:00:00.000Z')
    const sub2PeriodEnd = new Date('2027-01-01T12:00:00.000Z')
    clock.set(sub2UnpaidAt)

    const api = await startApi(web, { billing: testBilling, clock: () => clock.now() })
    const browser = await signIn(api, owner)
    const channelId = await seedChannel(api, browser, 'UC-repro-checkout-unpaid')
    const userId = await userIdOf(web, owner.email)
    const stripe = api.fakeStripe
    if (!stripe) throw new Error('missing fakeStripe')

    await deliverStripeEvent(
      api,
      subscriptionCheckoutEvent({
        userId,
        customer: 'cus_repro_cu',
        subscription: 'sub_repro_cu_old',
        created: sub1Created,
      }),
    )
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({
        userId,
        customer: 'cus_repro_cu',
        subscription: 'sub_repro_cu_old',
        endedAt: sub1Ended,
        created: sub1Ended,
      }),
    )
    await worker.forChannel(channelId, (scope) => clearPurgeDate(scope, channelId))

    stripe.setNow(sub2Created)
    stripe.addSubscription({
      id: 'sub_repro_cu_new',
      customer: 'cus_repro_cu',
      status: 'unpaid',
      periodStart: sub2Created,
      periodEnd: sub2PeriodEnd,
      amountPaid: 700,
      metadata: { stillstats_user_id: userId },
      itemId: 'si_sub_repro_cu_new',
      price: testBilling.prices.monthly,
    })
    stripe.setNow(sub2UnpaidAt)

    const checkoutRes = await browser.postJson('/api/me/checkout', { plan: 'monthly' })
    expect(checkoutRes.status).toBe(409)

    const webhookRes = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        customer: 'cus_repro_cu',
        subscription: 'sub_repro_cu_new',
        status: 'unpaid',
        periodEnd: sub2PeriodEnd,
        created: sub2UnpaidAt,
      }),
    )
    expect(webhookRes.status).toBe(200)

    const [row] = await web.asUser(userId, (scope) =>
      scope.sql
        .select({ endedAt: proEnds.endedAt, purgeAfter: proEnds.purgeAfter })
        .from(proEnds)
        .where(eq(proEnds.channelId, channelId)),
    )
    const entitlements = (await (
      await browser.fetch('/api/me/entitlements')
    ).json()) as EntitlementsAnswer
    const expectedPurge = new Date(sub2UnpaidAt.getTime() + 30 * day)

    expect(row).toEqual({ endedAt: sub2UnpaidAt, purgeAfter: expectedPurge })
    expect(entitlements.channels[0]?.purgeDate).toBe(expectedPurge.toISOString())
  })
})
