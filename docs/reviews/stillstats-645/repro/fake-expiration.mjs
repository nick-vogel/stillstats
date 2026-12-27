import assert from 'node:assert/strict'
import { createBilling } from '../../../../apps/api/src/billing.ts'
import { seedStripeSubscription, testBilling } from '../../../../apps/api/test/stripe.ts'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'

const stripe = await startFakeStripe()
try {
  const now = new Date()
  stripe.setNow(now)
  const billing = createBilling({
    settings: testBilling,
    baseURL: stripe.origin,
    stripeApi: stripe,
  })
  const first = await billing.startCheckout({ plan: 'monthly', userId: 'owner', customerId: null })
  const id = first.url.split('/').at(-1)
  const read = () => fetch(`${stripe.origin}/v1/checkout/sessions/${id}`).then((r) => r.json())
  const { expires_at } = await read()
  stripe.setNow(new Date((expires_at + 1) * 1000))
  seedStripeSubscription(stripe, { userId: 'owner', subscription: 'sub_late' })
  const { status, url } = await read()
  const accepted = stripe.completeCheckout(id, 'sub_late')
  assert.deepEqual({ status, url, accepted }, { status: 'expired', url: null, accepted: false })
} finally {
  await stripe.close()
}
