import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBilling } from '../../../../apps/api/src/billing.ts'
import { seedStripeSubscription, testBilling } from '../../../../apps/api/test/stripe.ts'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'

async function startPair(t) {
  const stripe = await startFakeStripe()
  t.after(() => stripe.close())
  const make = () =>
    createBilling({
      settings: testBilling,
      baseURL: 'http://localhost:3000',
      stripeApi: { host: stripe.host, port: stripe.port, protocol: stripe.protocol },
      checkoutWaitMs: 200,
    })
  return { stripe, firstApi: make(), secondApi: make() }
}

async function openSession(billing, userId) {
  const started = await billing.startCheckout({ userId, plan: 'monthly', customerId: null })
  assert.equal(started.kind, 'open')
  const sessionId = started.url.split('/').at(-1)
  assert.ok(sessionId)
  return sessionId
}

test('endAccount still pends an older paid Checkout when expiring a newer open one fails', async (t) => {
  const { stripe, firstApi, secondApi } = await startPair(t)
  const userId = 'user-open-fails'
  const firstSession = await openSession(firstApi, userId)
  stripe.setNow(new Date(Date.now() + 2000))
  const secondSession = await openSession(secondApi, userId)
  // Re-open the first session's payment path as in a two-process race where the first completed
  // before the second started its list, leaving both an open session and a paid one in 48 hours.
  const thirdStart = new Date(Date.now() + 4000)
  stripe.setNow(thirdStart)
  seedStripeSubscription(stripe, { userId, subscription: 'sub_paid_older', customer: 'cus_older' })
  assert.equal(stripe.completeCheckout(secondSession, 'sub_paid_older'), true)
  // Open a third session directly through a separate checkout call while the second is paid,
  // failing its expiry during endAccount to isolate a single-session Stripe error.
  stripe.setNow(new Date(thirdStart.getTime() + 2000))
  const openRes = await fetch(`${stripe.origin}/v1/checkout/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': testBilling.prices.monthly,
      'line_items[0][quantity]': '1',
      'metadata[stillstats_user_id]': userId,
      'metadata[plan]': 'monthly',
      success_url: 'http://localhost:3000/app/settings',
      cancel_url: 'http://localhost:3000/app/settings',
    }),
  })
  assert.equal(openRes.status, 200)
  stripe.failCheckoutExpiries(500)

  const pended = []
  const reported = []
  await firstApi.endAccount(
    userId,
    async (subscription) => {
      pended.push(subscription)
    },
    (error) => {
      reported.push(error)
    },
  )

  assert.equal(reported.length, 1)
  assert.deepEqual(pended, ['sub_paid_older'])
  assert.ok(firstSession)
})

test('endAccount still closes an older open Checkout when pending a newer paid one fails', async (t) => {
  const { stripe, firstApi } = await startPair(t)
  const userId = 'user-pend-fails'
  const olderOpen = await openSession(firstApi, userId)
  stripe.setNow(new Date(Date.now() + 2000))
  const newerRes = await fetch(`${stripe.origin}/v1/checkout/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': testBilling.prices.monthly,
      'line_items[0][quantity]': '1',
      'metadata[stillstats_user_id]': userId,
      'metadata[plan]': 'monthly',
      success_url: 'http://localhost:3000/app/settings',
      cancel_url: 'http://localhost:3000/app/settings',
    }),
  })
  assert.equal(newerRes.status, 200)
  const newerSession = (await newerRes.json()).id
  seedStripeSubscription(stripe, { userId, subscription: 'sub_paid_newer', customer: 'cus_newer' })
  assert.equal(stripe.completeCheckout(newerSession, 'sub_paid_newer'), true)

  const reported = []
  await firstApi.endAccount(
    userId,
    async () => {
      throw new Error('database unavailable')
    },
    (error) => {
      reported.push(error)
    },
  )

  assert.equal(reported.length, 1)
  seedStripeSubscription(stripe, { userId, subscription: 'sub_late_pay', customer: 'cus_late' })
  assert.equal(stripe.completeCheckout(olderOpen, 'sub_late_pay'), false)
})
