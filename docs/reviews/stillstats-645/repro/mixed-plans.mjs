import assert from 'node:assert/strict'
import { createBilling } from '../../../../apps/api/src/billing.ts'
import { testBilling } from '../../../../apps/api/test/stripe.ts'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'

const stripe = await startFakeStripe()
try {
  const billing = createBilling({
    settings: testBilling,
    baseURL: stripe.origin,
    stripeApi: stripe,
  })
  const plans = ['monthly', 'annual']
  const results = await Promise.allSettled(
    plans.map((plan) => billing.startCheckout({ userId: 'owner', customerId: null, plan })),
  )
  const offers = []
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected' || result.value.kind !== 'open') continue
    const id = result.value.url.split('/').at(-1)
    const session = await fetch(`${stripe.origin}/v1/checkout/sessions/${id}`).then((r) => r.json())
    offers.push({
      requested: plans[index],
      offered: session.metadata.plan,
      id,
      status: session.status,
    })
  }
  console.log(offers)
  assert.ok(offers.some(({ status }) => status === 'open'))
  for (const { requested, offered } of offers) assert.equal(offered, requested)
} finally {
  await stripe.close()
}
