import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'
import { createStripeCanceller } from '../../../../packages/retention-engine/src/subscription-cancellation.ts'

const fake = await startFakeStripe()
try {
  const { host, port, protocol } = fake
  const canceller = createStripeCanceller({
    secretKey: 'sk_test_stillstats',
    stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
  })
  const id = 'sub_retry_target'
  const cancellation = { cancellationId: randomUUID() }
  const {
    paymentIntents: [first, second, third],
  } = fake.addSubscription({
    id,
    customer: 'cus_retry_target',
    periodStart: new Date('2026-11-01Z'),
    periodEnd: new Date('2026-12-01Z'),
    amountPaid: 700,
    payments: [{ amount: 100 }, { amount: 300 }, { amount: 300 }],
  })
  fake.setNow(new Date('2026-11-16Z'))
  const manual = fake.addRefund({ paymentIntent: second, amount: 300, status: 'pending' })
  const run = () => canceller.cancelAndRefund(id, cancellation)
  const refunds = () => fake.refunds.map((r) => [r.get('payment_intent'), Number(r.get('amount'))])
  const keys = () =>
    fake.requests
      .filter((r) => r.path === '/v1/refunds' && r.method === 'POST')
      .map((r) => r.idempotencyKey.replace(cancellation.cancellationId, 'same-job'))

  fake.failRefunds(500, third)
  await assert.rejects(run(), { statusCode: 500 })
  fake.failRefunds(null)
  await assert.rejects(run(), { statusCode: 500 })
  assert.deepEqual(refunds(), [[first, 100]])
  fake.setRefundStatus(manual, 'canceled')
  const result = await run().then(
    () => 'success',
    (error) => error.statusCode,
  )
  console.log({ first, second, third, keys: keys(), refunds: refunds(), result })
  assert.deepEqual(refunds(), [[first, 100]], 'A different payment covered the unresolved 250')
  assert.notEqual(result, 'success')
} finally {
  await fake.close()
}
