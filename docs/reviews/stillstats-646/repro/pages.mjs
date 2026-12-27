import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'

import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'
import { createStripeCanceller } from '../../../../packages/retention-engine/src/subscription-cancellation.ts'

const stripe = await startFakeStripe()
const { paymentIntent } = stripe.addSubscription({
  id: 'sub_pages',
  customer: 'cus_pages',
  amountPaid: 700,
  periodStart: new Date('2026-11-01T00:00:00Z'),
  periodEnd: new Date('2026-12-01T00:00:00Z'),
})
stripe.setNow(new Date('2026-11-11T00:00:00Z'))

// Apply the page boundary at https://docs.stripe.com/api/refunds/list to the fake's flat list.
// All writes and the check against the actual unrefunded amount stay with the fake.
const proxy = createServer(async (req, res) => {
  const url = new URL(req.url, stripe.origin)
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const headers = new Headers()
  if (req.headers['idempotency-key']) headers.set('idempotency-key', req.headers['idempotency-key'])
  const response = await fetch(url, {
    method: req.method,
    headers,
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  })
  const result = await response.json()
  if (req.method === 'GET' && url.pathname === '/v1/refunds' && result.data.length === 101) {
    const all = result.data.reverse()
    const cursor = url.searchParams.get('starting_after')
    const start = cursor ? all.findIndex((row) => row.id === cursor) + 1 : 0
    result.data = all.slice(start, start + Number(url.searchParams.get('limit') ?? 10))
    result.has_more = start + result.data.length < all.length
  }
  res.writeHead(response.status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(result))
})
try {
  for (let i = 0; i < 101; i++) {
    const response = await fetch(`${stripe.origin}/v1/refunds`, {
      method: 'POST',
      body: new URLSearchParams({ payment_intent: paymentIntent, amount: '3' }),
    })
    assert.equal(response.status, 200)
    await response.json()
  }
  proxy.listen(0, stripe.host)
  await once(proxy, 'listening')
  const worker = createStripeCanceller({
    secretKey: 'local',
    stripeApi: {
      host: stripe.host,
      protocol: 'http',
      port: proxy.address().port,
      maxNetworkRetries: 0,
    },
  })
  await worker.cancelAndRefund('sub_pages', { cancellationId: 'delete_pages' })
  assert.deepEqual(
    stripe.refunds.slice(101).map((body) => body.get('amount')),
    ['397'],
  )
} finally {
  proxy.close()
  await stripe.close()
}
