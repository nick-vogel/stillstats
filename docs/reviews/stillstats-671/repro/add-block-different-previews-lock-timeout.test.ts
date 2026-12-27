import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { RefusalAnswer } from '@creator-analytics/api-types'
import type { WebDatabase } from '@creator-analytics/database'
import { type TestClock, test } from '@creator-analytics/database/testing'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect, onTestFinished } from 'vitest'
import {
  connectEachItsOwnMinute,
  seedChannel,
  signIn,
  userIdOf,
} from '../../../../apps/api/test/flows.ts'
import { type StartedApi, startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = { sub: '957905', email: 'repro-lock-timeout@example.com', name: 'Lock Timeout Owner' }
const keptPrice = 'price_test_repro_lock_timeout'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function subscribedOwner(web: WebDatabase, clock: TestClock, api: StartedApi) {
  const browser = await signIn(api, owner)
  await connectEachItsOwnMinute(clock, 5, (n) => seedChannel(api, browser, `UC-repro-lock-${n}`))
  const userId = await userIdOf(web, owner.email)
  const stripe = api.fakeStripe!
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
  stripe.setProration('sub_test_stillstats', 350)
  expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
  return { browser, stripe }
}

function lockTimeoutFront() {
  const held = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let first = true

  const start = async (stripe: FakeStripe) => {
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      if (req.method === 'POST' && /^\/v1\/subscriptions\/[^/]+$/.test(req.url ?? '')) {
        if (first) {
          first = false
          held.resolve()
          await released.promise
        } else {
          res.writeHead(429, { 'content-type': 'application/json' }).end(
            JSON.stringify({
              error: {
                type: 'invalid_request_error',
                code: 'lock_timeout',
                message:
                  'This object cannot be accessed right now because another API request or Stripe process is currently accessing it.',
              },
            }),
          )
          return
        }
      }
      const key = req.headers['idempotency-key']
      const passed = await fetch(`${stripe.origin}${req.url}`, {
        method: req.method ?? 'GET',
        ...(typeof key === 'string' && { headers: { 'idempotency-key': key } }),
        ...(req.method === 'POST' && { body: Buffer.concat(chunks) }),
      })
      res.writeHead(passed.status, { 'content-type': 'application/json' }).end(await passed.text())
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    onTestFinished(() => {
      server.close()
      server.closeAllConnections()
    })
    const { port } = server.address() as AddressInfo
    return { host: '127.0.0.1', port, protocol: 'http' as const }
  }

  return { start, held: held.promise, release: () => released.resolve() }
}

describe('repro: two concurrent confirms from different previews hit 429 lock_timeout and answer 500', () => {
  test('second tab confirm with a different prorationDate answers 409 preview_expired instead of 500 on Stripe lock_timeout', async ({
    web,
    clock,
  }) => {
    const front = lockTimeoutFront()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser } = await subscribedOwner(web, clock, api)
    const now = Math.floor(Date.now() / 1000)

    const firstReq = browser.postJson('/api/me/blocks', { blocks: 2, prorationDate: now - 2 })
    await front.held
    const second = await browser
      .postJson('/api/me/blocks', { blocks: 2, prorationDate: now - 1 })
      .finally(front.release)
    const first = await firstReq

    expect(first.status).toBe(200)
    expect(second.status).toBe(409)
    expect(await second.json()).toEqual({ refusal: 'preview_expired' } satisfies RefusalAnswer)
  })
})
