import { accountCancellations } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { startFakeStripe } from '@creator-analytics/fake-stripe'
import Stripe from 'stripe'
import { describe, expect } from 'vitest'
import { createBilling } from '../../../../apps/api/src/billing.ts'
import { seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { seedStripeSubscription, testBilling } from '../../../../apps/api/test/stripe.ts'

describe('repro: endAccount partial failure aborts remaining Checkout sessions', () => {
  test('expiry failure on a newer open session still pends an older paid session', async ({
    web,
    worker,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const stripe = api.fakeStripe
    if (!stripe) throw new Error('Expected fakeStripe on test API')

    const browser = await signIn(api, {
      sub: 'repro-partial-a-sub',
      email: 'repro-partial-a@example.com',
      name: 'Partial A',
    })
    await seedChannel(api, browser, 'UC-repro-partial-a')
    const userId = await userIdOf(web, 'repro-partial-a@example.com')

    const client = new Stripe(testBilling.secretKey, {
      host: stripe.host,
      port: stripe.port,
      protocol: stripe.protocol,
      maxNetworkRetries: 0,
    })
    stripe.setNow(new Date('2026-12-27T01:00:00.000Z'))
    const olderPaid = await client.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: testBilling.prices.monthly, quantity: 1 }],
      metadata: { stillstats_user_id: userId, plan: 'monthly' },
      success_url: 'http://example.com/s',
      cancel_url: 'http://example.com/c',
    })
    seedStripeSubscription(stripe, {
      userId,
      subscription: 'sub_repro_older_paid',
      customer: 'cus_repro_partial_a',
    })
    expect(stripe.completeCheckout(olderPaid.id, 'sub_repro_older_paid')).toBe(true)

    stripe.setNow(new Date('2026-12-27T02:00:00.000Z'))
    await client.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: testBilling.prices.monthly, quantity: 1 }],
      metadata: { stillstats_user_id: userId, plan: 'monthly' },
      success_url: 'http://example.com/s',
      cancel_url: 'http://example.com/c',
    })

    stripe.failCheckoutExpiries(500)
    stripe.failCheckoutReads(500)

    expect((await browser.fetch('/api/me', { method: 'DELETE' })).status).toBe(200)

    const pended = await worker.asSystem((tx) => tx.sql.select().from(accountCancellations))
    expect(pended.map((row) => row.stripeSubscriptionId)).toEqual(['sub_repro_older_paid'])
  })

  test('pend failure on a newer paid session still closes an older open session', async () => {
    const stripe = await startFakeStripe()
    try {
      const billing = createBilling({
        settings: testBilling,
        baseURL: 'http://127.0.0.1:3000',
        stripeApi: { host: stripe.host, port: stripe.port, protocol: stripe.protocol },
      })
      const userId = 'repro-partial-b-user'
      const client = new Stripe(testBilling.secretKey, {
        host: stripe.host,
        port: stripe.port,
        protocol: stripe.protocol,
        maxNetworkRetries: 0,
      })
      stripe.setNow(new Date('2026-12-27T01:00:00.000Z'))
      const olderOpen = await client.checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price: testBilling.prices.monthly, quantity: 1 }],
        metadata: { stillstats_user_id: userId, plan: 'monthly' },
        success_url: 'http://example.com/s',
        cancel_url: 'http://example.com/c',
      })
      stripe.setNow(new Date('2026-12-27T02:00:00.000Z'))
      const newerPaid = await client.checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price: testBilling.prices.monthly, quantity: 1 }],
        metadata: { stillstats_user_id: userId, plan: 'monthly' },
        success_url: 'http://example.com/s',
        cancel_url: 'http://example.com/c',
      })
      seedStripeSubscription(stripe, {
        userId,
        subscription: 'sub_repro_newer_paid',
        customer: 'cus_repro_partial_b',
      })
      expect(stripe.completeCheckout(newerPaid.id, 'sub_repro_newer_paid')).toBe(true)

      const reported: unknown[] = []
      await billing.endAccount(
        userId,
        async () => {
          throw new Error('transient DB error on pend')
        },
        (err) => reported.push(err),
      )

      seedStripeSubscription(stripe, {
        userId,
        subscription: 'sub_repro_late_open',
        customer: 'cus_repro_partial_b2',
      })
      expect(stripe.completeCheckout(olderOpen.id, 'sub_repro_late_open')).toBe(false)
      expect(reported).toHaveLength(1)
    } finally {
      await stripe.close()
    }
  })
})
