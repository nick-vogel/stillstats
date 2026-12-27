import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'
import { test } from 'node:test'
import { createBilling } from '../../../../apps/api/src/billing.ts'
import { seedStripeSubscription, testBilling } from '../../../../apps/api/test/stripe.ts'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'

async function setup(t, intercept) {
  const stripe = await startFakeStripe()
  const server = createServer(async (request, response) => {
    const { method, url } = request
    const body = method === 'POST' ? await text(request) : undefined
    const failure = await intercept(stripe, method, url)
    if (failure) {
      response.writeHead(failure.status, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { type: 'api_error', message: failure.message } }))
      return
    }
    const result = await fetch(stripe.origin + url, { method, body })
    response.writeHead(result.status, { 'content-type': 'application/json' })
    response.end(await result.text())
  })
  server.listen(0, stripe.host)
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await stripe.close()
  })
  const billing = createBilling({
    settings: testBilling,
    baseURL: stripe.origin,
    stripeApi: { host: stripe.host, port: server.address().port, protocol: 'http' },
  })
  const start = (plan) => billing.startCheckout({ userId: 'owner', customerId: null, plan })
  return { start, stripe }
}

test('a payment on the retained page during cleanup is reported as subscribed', async (t) => {
  let first
  let paid = false
  const { start } = await setup(t, (stripe, method, url) => {
    if (method === 'POST' && url.endsWith('/expire') && !paid) {
      seedStripeSubscription(stripe, { userId: 'owner', subscription: 'sub_first' })
      paid = stripe.completeCheckout(first, 'sub_first')
    }
  })
  first = (await start('monthly')).url.split('/').at(-1)
  const result = await start('monthly')
  assert.equal(paid, true)
  console.log(result)
  assert.equal(result.kind, 'already_subscribed')
  assert.equal(result.subscriptions[0].id, 'sub_first')
})

test('a failed status read preserves the initial expiry error', async (t) => {
  const { start } = await setup(t, (_, method, url) => {
    if (method === 'POST' && url.endsWith('/expire'))
      return { status: 500, message: 'expiry failed' }
    if (method === 'GET' && url.includes('/sessions/cs_')) {
      return { status: 503, message: 'read failed' }
    }
  })
  await start('monthly')
  await assert.rejects(start('annual'), /expiry failed/)
})

test('overlapping switches leave a payable page for the latest plan', async (t) => {
  const waiting = Promise.withResolvers()
  const resume = Promise.withResolvers()
  let paused = false
  const { start, stripe } = await setup(t, async (_, method, url) => {
    if (method === 'POST' && url.endsWith('/expire') && !paused) {
      paused = true
      waiting.resolve()
      await resume.promise
    }
  })
  await start('monthly')
  const annual = Promise.allSettled([start('annual')])
  await Promise.race([waiting.promise, annual])
  // A fix that serializes the two starts needs the first response before it can finish the second.
  const release = setTimeout(resume.resolve, 2000)
  const monthly = await start('monthly').finally(() => {
    clearTimeout(release)
    resume.resolve()
  })
  const earlier = await annual
  const sessions = await fetch(`${stripe.origin}/v1/checkout/sessions`).then((r) => r.json())
  console.log(
    earlier,
    monthly,
    sessions.data.map(({ id, status }) => ({ id, status })),
  )
  assert.ok(sessions.data.some((s) => s.status === 'open' && s.url === monthly.url))
})
