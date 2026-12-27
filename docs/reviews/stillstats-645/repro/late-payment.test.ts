// Limits: local Stripe accepts the two payments. Only a live Checkout walk can verify settlement.
import { expect } from 'vitest'
import { seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { seedStripeSubscription, testBilling } from '../../../../apps/api/test/stripe.ts'
import { test } from '../../../../packages/database/test/harness.ts'

test('a still active purchase blocks a second payment during webhook retries', async ({
  web,
  clock,
}) => {
  const api = await startApi(web, { billing: testBilling, clock: clock.now })
  const stripe = api.fakeStripe
  if (!stripe) throw new Error('Expected fake Stripe')
  const owner = { sub: '64510', email: 'late@example.com', name: 'Owner' }
  const browser = await signIn(api, owner)
  await seedChannel(api, browser, 'UC-test-late')
  const userId = await userIdOf(web, owner.email)
  const hour = 3_600_000
  clock.set(new Date(Math.floor(Date.now() / 1000) * 1000))

  async function purchase(subscription: string) {
    stripe.setNow(clock.now())
    const response = await browser.postJson('/api/me/checkout', { plan: 'monthly' })
    if (response.status === 409) {
      expect(await response.json()).toEqual({ refusal: 'already_subscribed' })
      return false
    }
    expect(response.status).toBe(200)
    const { url } = await response.json()
    seedStripeSubscription(stripe, {
      userId,
      subscription,
      customer: `cus_${subscription}`,
      periodEnd: new Date(clock.now().getTime() + 720 * hour),
    })
    return stripe.completeCheckout(url.split('/').at(-1), subscription)
  }

  expect(await purchase('sub_first')).toBe(true)
  clock.advance(48 * hour + 1000)
  expect(await purchase('sub_second')).toBe(false)
})
