import assert from 'node:assert/strict'

import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'
import { createStripeCanceller } from '../../../../packages/retention-engine/src/subscription-cancellation.ts'

const stripe = await startFakeStripe()
try {
  const { paymentIntent } = stripe.addSubscription({
    id: 'sub_pages',
    customer: 'cus_pages',
    amountPaid: 700,
    periodStart: new Date('2026-11-01T00:00:00Z'),
    periodEnd: new Date('2026-12-01T00:00:00Z'),
  })
  stripe.setNow(new Date('2026-11-11T00:00:00Z'))
  for (let i = 0; i < 101; i++) {
    const response = await fetch(`${stripe.origin}/v1/refunds`, {
      method: 'POST',
      body: new URLSearchParams({ payment_intent: paymentIntent, amount: '3' }),
    })
    assert.equal(response.status, 200)
    await response.json()
  }
  const { host, port, protocol } = stripe
  const worker = createStripeCanceller({
    secretKey: 'local',
    stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
  })
  await worker.cancelAndRefund('sub_pages', { cancellationId: 'delete_pages' })
  assert.deepEqual(
    stripe.refunds.slice(101).map((body) => body.get('amount')),
    ['397'],
  )
} finally {
  await stripe.close()
}
