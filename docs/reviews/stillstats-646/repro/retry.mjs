import assert from 'node:assert/strict'

import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'
import { createStripeCanceller } from '../../../../packages/retention-engine/src/subscription-cancellation.ts'

const stripe = await startFakeStripe()
try {
  const { host, port, protocol } = stripe
  const worker = createStripeCanceller({
    secretKey: 'local',
    stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
  })
  const { paymentIntent } = stripe.addSubscription({
    id: 'sub_retry',
    customer: 'cus_retry',
    amountPaid: 700,
    periodStart: new Date('2026-11-01T00:00:00Z'),
    periodEnd: new Date('2026-12-01T00:00:00Z'),
  })
  stripe.setNow(new Date('2026-11-11T00:00:00Z'))
  const run = () => worker.cancelAndRefund('sub_retry', { cancellationId: 'delete_retry' })
  stripe.failRefunds(500)
  await assert.rejects(run, { statusCode: 500 })
  stripe.failRefunds(null)
  stripe.addRefund({ paymentIntent, amount: 100 })
  const results = []
  for (let hour = 1; hour <= 11; hour++) {
    stripe.setNow(new Date(Date.UTC(2026, 10, 11, hour)))
    results.push(
      await run().then(
        () => 'completed',
        (error) => error.statusCode,
      ),
    )
    if (results.at(-1) === 'completed') break
  }
  const keys = stripe.requests
    .filter((r) => r.method === 'POST' && r.path === '/v1/refunds')
    .map((r) => r.idempotencyKey)
  console.log({ results, keys: [...new Set(keys)], refunds: stripe.refunds.length })
  assert.deepEqual(results, Array(11).fill(500))
  assert.equal(new Set(keys).size, 1)
  assert.equal(stripe.refunds.length, 0)
} finally {
  await stripe.close()
}
