import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@creator-analytics/database/testing'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { expect, onTestFinished } from 'vitest'
import type { StripeApi } from '../../../../apps/api/src/billing.ts'
import {
  connectEachItsOwnMinute,
  seedChannel,
  signIn,
  userIdOf,
} from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = {
  sub: '977812',
  email: 'repro-keep-concurrent-release@example.com',
  name: 'Keep Concurrent Owner',
}
const keptPrice = 'price_test_repro_keep_concurrent'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function proxyStripe(target: FakeStripe, onRelease: () => Promise<void>): Promise<StripeApi> {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk))
    const body = Buffer.concat(chunks)
    const path = req.url ?? '/'
    if (req.method === 'POST' && path.endsWith('/release')) await onRelease()
    const headers: Record<string, string> = {}
    for (const [key, value] of Object.entries(req.headers)) {
      if (key.toLowerCase() === 'host' || value === undefined) continue
      headers[key] = Array.isArray(value) ? value.join(', ') : value
    }
    const upstream = await fetch(`http://${target.host}:${target.port}${path}`, {
      method: req.method,
      headers,
      ...(body.length > 0 && { body }),
    })
    const responseBody = Buffer.from(await upstream.arrayBuffer())
    const outHeaders: Record<string, string> = {}
    upstream.headers.forEach((value, key) => {
      outHeaders[key] = value
    })
    res.writeHead(upstream.status, outHeaders)
    res.end(responseBody)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  onTestFinished(
    () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections()
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  )
  const { port } = server.address() as AddressInfo
  return { host: '127.0.0.1', port, protocol: 'http' }
}

test('two concurrent DELETE /api/me/block-removal requests both settle without a 500 when the first releases between retrieve and release', async ({
  web,
  clock,
}) => {
  let waiters = 0
  let releaseFirst: (() => void) | null = null
  const api = await startApi(web, {
    billing: testBilling,
    stripeFront: (stripe) =>
      proxyStripe(stripe, async () => {
        waiters += 1
        if (waiters === 1) {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve
          })
        } else if (releaseFirst) {
          releaseFirst()
          releaseFirst = null
        }
      }),
  })
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, 6, (n) =>
    seedChannel(api, browser, `UC-kcr-${n}`),
  )
  const userId = await userIdOf(web, owner.email)
  const stripe = api.fakeStripe!
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd, quantity: 2 })
  expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
  expect(
    (
      await deliverStripeEvent(
        api,
        subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
      )
    ).status,
  ).toBe(200)

  expect(
    (
      await browser.postJson('/api/me/block-removal', {
        blocks: 1,
        leaving: [owned[5]!, owned[4]!],
      })
    ).status,
  ).toBe(200)
  stripe.setNow(new Date(periodEnd.getTime() + 5_000))

  const [first, second] = await Promise.all([
    browser.fetch('/api/me/block-removal', { method: 'DELETE' }),
    browser.fetch('/api/me/block-removal', { method: 'DELETE' }),
  ])
  expect([first.status, second.status].sort()).toEqual([200, 200])
})
