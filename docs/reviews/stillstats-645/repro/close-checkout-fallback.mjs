import assert from 'node:assert/strict'
import { createServer } from 'node:http'

import { createBilling } from '../../../../apps/api/src/billing.ts'

const createdAt = Math.floor(Date.now() / 1000)
const sessions = [
  {
    id: 'cs_test_1',
    object: 'checkout.session',
    mode: 'subscription',
    status: 'open',
    payment_status: 'unpaid',
    subscription: null,
    metadata: { stillstats_user_id: 'user-1', plan: 'monthly', price: 'price_monthly' },
    created: createdAt - 60,
    expires_at: createdAt + 24 * 60 * 60,
    url: 'https://checkout.stripe.com/c/pay/cs_test_1',
  },
]

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  if (req.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
    const next = {
      id: 'cs_test_2',
      object: 'checkout.session',
      mode: 'subscription',
      status: 'open',
      payment_status: 'unpaid',
      subscription: null,
      metadata: { stillstats_user_id: 'user-1', plan: 'annual', price: 'price_annual' },
      created: createdAt,
      expires_at: createdAt + 24 * 60 * 60,
      url: 'https://checkout.stripe.com/c/pay/cs_test_2',
    }
    sessions.unshift(next)
    return send(200, next)
  }
  if (req.method === 'GET' && url.pathname === '/v1/checkout/sessions') {
    return send(200, {
      object: 'list',
      data: sessions,
      has_more: false,
      url: '/v1/checkout/sessions',
    })
  }
  // Added with the fix of review 2 finding 1, which also searches the user's subscriptions.
  if (req.method === 'GET' && url.pathname === '/v1/subscriptions/search') {
    return send(200, { object: 'search_result', data: [], has_more: false, next_page: null })
  }
  if (req.method === 'POST' && url.pathname === '/v1/checkout/sessions/cs_test_1/expire') {
    return send(500, { error: { type: 'api_error', message: 'ORIGINAL_EXPIRE_FAILURE' } })
  }
  if (req.method === 'GET' && url.pathname === '/v1/checkout/sessions/cs_test_1') {
    return send(503, { error: { type: 'api_error', message: 'FALLBACK_RETRIEVE_FAILURE' } })
  }
  return send(400, {
    error: { type: 'invalid_request_error', message: `Unhandled ${req.method} ${url.pathname}` },
  })
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const address = server.address()
assert.ok(address && typeof address !== 'string')

try {
  const billing = createBilling({
    settings: {
      secretKey: 'sk_test_repro',
      prices: { monthly: 'price_monthly', annual: 'price_annual' },
      webhookSecret: 'whsec_test_repro',
    },
    baseURL: 'https://stillstats.example',
    stripeApi: { host: '127.0.0.1', port: address.port, protocol: 'http' },
  })
  await assert.rejects(
    () => billing.startCheckout({ userId: 'user-1', plan: 'annual', customerId: null }),
    (error) => {
      assert.equal(error.statusCode, 500)
      assert.match(error.message, /ORIGINAL_EXPIRE_FAILURE/)
      return true
    },
  )
} finally {
  server.close()
}
