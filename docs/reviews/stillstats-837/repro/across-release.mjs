// Run from the repository root. The fake models cached 500s, not Stripe's later reconciliation.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const root = pathToFileURL(`${process.cwd()}/`)
const { startFakeStripe } = await import(new URL('packages/fake-stripe/src/index.ts', root))
const { createStripeCanceller } = await import(
  new URL('packages/retention-engine/src/subscription-cancellation.ts', root)
)

const stripe = await startFakeStripe()
try {
  const { host, port, protocol } = stripe
  const worker = createStripeCanceller({
    secretKey: 'local',
    stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
  })
  const cancellationId = 'deletion'
  const endedAt = new Date('2026-11-21T00:00:00Z')
  const { paymentIntent } = stripe.addSubscription({
    id: 'sub_retry',
    customer: 'cus_retry',
    periodStart: new Date('2026-11-01T00:00:00Z'),
    periodEnd: new Date('2026-12-01T00:00:00Z'),
    status: 'canceled',
    canceledAt: endedAt,
    endedAt,
    amountPaid: 700,
  })
  stripe.setNow(endedAt)
  stripe.failRefunds(500)
  const first = await fetch(`${stripe.origin}/v1/refunds`, {
    method: 'POST',
    headers: { 'Idempotency-Key': `refund-${cancellationId}-233` },
    body: new URLSearchParams({
      payment_intent: paymentIntent,
      amount: '233',
      'metadata[stillstats_cancellation_id]': cancellationId,
    }),
  })
  assert.equal(first.status, 500)
  await first.text()
  stripe.failRefunds(null)
  stripe.setNow(new Date('2026-11-21T01:00:00Z'))
  const result = await worker.cancelAndRefund('sub_retry', { cancellationId }).then(
    () => 'completed',
    (error) => error.statusCode,
  )
  const keys = stripe.requests
    .filter(({ method, path }) => method === 'POST' && path === '/v1/refunds')
    .map(({ idempotencyKey }) => idempotencyKey)
  console.log({ keys, result, accepted: stripe.refunds.length })
  assert.equal(stripe.refunds.length, 0)
  assert.equal(result, 500)
} finally {
  await stripe.close()
}
