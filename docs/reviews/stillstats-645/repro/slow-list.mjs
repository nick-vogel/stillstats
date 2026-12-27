import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'
import { setTimeout as delay } from 'node:timers/promises'
import { createBilling } from '../../../../apps/api/src/billing.ts'
import { testBilling } from '../../../../apps/api/test/stripe.ts'
import { startFakeStripe } from '../../../../packages/fake-stripe/src/index.ts'

const stripe = await startFakeStripe()
const waiting = Promise.withResolvers()
let lists = 0
const proxy = createServer(async (request, response) => {
  const { method, url } = request
  const body = method === 'POST' ? await text(request) : undefined
  if (method === 'GET' && url.startsWith('/v1/checkout/sessions?') && ++lists === 2) {
    waiting.resolve()
    await delay(12_000)
  }
  const result = await fetch(stripe.origin + url, { method, body })
  response.writeHead(result.status, { 'content-type': 'application/json' })
  response.end(await result.text())
})
proxy.listen(0, stripe.host)
await once(proxy, 'listening')
try {
  const billing = createBilling({
    settings: testBilling,
    baseURL: stripe.origin,
    stripeApi: { host: stripe.host, port: proxy.address().port, protocol: 'http' },
  })
  const start = (plan) => billing.startCheckout({ userId: 'owner', customerId: null, plan })
  await start('monthly')
  const annual = Promise.allSettled([start('annual')])
  await Promise.race([waiting.promise, annual])
  const latest = await start('monthly')
  const [earlier] = await annual
  const { data } = await fetch(`${stripe.origin}/v1/checkout/sessions`).then((r) => r.json())
  console.log(
    earlier.status,
    latest.kind,
    data.map(({ id, status }) => ({ id, status })),
  )
  assert.equal(latest.kind, 'open')
  assert.deepEqual(
    data.filter((s) => s.status === 'open').map((s) => s.url),
    [latest.url],
  )
} finally {
  proxy.close()
  await stripe.close()
}
