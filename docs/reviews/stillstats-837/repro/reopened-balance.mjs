// Run from the repository root. The fake cannot cancel a refund in place, so the second
// snapshot carries forward the accepted refund and changes only the manual refund's status.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const root = pathToFileURL(`${process.cwd()}/`)
const { startFakeStripe } = await import(new URL('packages/fake-stripe/src/index.ts', root))
const { createStripeCanceller } = await import(
  new URL('packages/retention-engine/src/subscription-cancellation.ts', root)
)
const periodStart = new Date('2026-11-01T00:00:00Z')
const cancellationId = 'deletion'
const amounts = []
const keys = []
for (const retry of [false, true]) {
  const stripe = await startFakeStripe()
  try {
    const { host, port, protocol } = stripe
    const worker = createStripeCanceller({
      secretKey: 'local',
      stripeApi: { host, port, protocol, maxNetworkRetries: 0 },
    })
    const { paymentIntents } = stripe.addSubscription({
      id: 'sub_split',
      customer: 'cus_split',
      periodStart,
      periodEnd: new Date('2026-12-01T00:00:00Z'),
      amountPaid: 700,
      payments: [{ amount: 300 }, { amount: 400 }],
      ...(retry && { status: 'canceled', endedAt: periodStart, canceledAt: periodStart }),
    })
    const [first, second] = paymentIntents
    stripe.setNow(new Date(periodStart.getTime() + (retry ? 3600000 : 0)))
    stripe.addRefund({ paymentIntent: first, amount: 150, status: retry ? 'canceled' : 'pending' })
    const run = () => worker.cancelAndRefund('sub_split', { cancellationId })
    if (!retry) {
      stripe.failRefunds(503, second)
      await assert.rejects(run, { statusCode: 503 })
      assert.deepEqual(
        stripe.refunds.map((body) => body.get('payment_intent')),
        [first],
      )
      assert.equal(stripe.refunds[0].get('amount'), '150')
    } else {
      stripe.addRefund({
        paymentIntent: first,
        amount: amounts[0],
        metadata: { stillstats_cancellation_id: cancellationId },
      })
      await run()
      await run()
    }
    amounts.push(...stripe.refunds.map((body) => Number(body.get('amount'))))
    const posts = stripe.requests.filter(
      ({ method, path }) => method === 'POST' && path === '/v1/refunds',
    )
    keys.push(...posts.slice(0, stripe.refunds.length).map((request) => request.idempotencyKey))
  } finally {
    await stripe.close()
  }
}
console.log({ amounts, keys })
assert.equal(
  amounts.reduce((sum, amount) => sum + amount, 0),
  700,
)
assert.equal(new Set(keys).size, amounts.length)
