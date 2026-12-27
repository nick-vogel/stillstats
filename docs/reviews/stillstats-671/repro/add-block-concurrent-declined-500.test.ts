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

const owner = { sub: '957903', email: 'repro-declined-owner@example.com', name: 'Declined Owner' }
const keptPrice = 'price_test_repro_declined'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function subscribedOwner(web: WebDatabase, clock: TestClock, api: StartedApi) {
  const browser = await signIn(api, owner)
  await connectEachItsOwnMinute(clock, 5, (n) => seedChannel(api, browser, `UC-repro-decl-${n}`))
  const userId = await userIdOf(web, owner.email)
  const stripe = api.fakeStripe!
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
  stripe.setProration('sub_test_stillstats', 350)
  expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
  return { browser, stripe }
}

function concurrentDeclineFront() {
  const bothPassedBlockOf = Promise.withResolvers<void>()
  const bothReadOpenInvoice = Promise.withResolvers<void>()
  let subGets = 0
  let invGets = 0

  return async (stripe: FakeStripe) => {
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const key = req.headers['idempotency-key']
      const passed = await fetch(`${stripe.origin}${req.url}`, {
        method: req.method ?? 'GET',
        ...(typeof key === 'string' && { headers: { 'idempotency-key': key } }),
        ...(req.method === 'POST' && { body: Buffer.concat(chunks) }),
      })
      const body = await passed.text()

      if (req.method === 'GET' && /^\/v1\/subscriptions\/[^/]+$/.test(req.url ?? '')) {
        subGets++
        if (subGets === 2) bothPassedBlockOf.resolve()
        await bothPassedBlockOf.promise
      } else if (req.method === 'GET' && /^\/v1\/invoices\//.test(req.url ?? '')) {
        invGets++
        if (invGets === 2) bothReadOpenInvoice.resolve()
        await bothReadOpenInvoice.promise
      }
      res.writeHead(passed.status, { 'content-type': 'application/json' }).end(body)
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
}

describe('repro: two concurrent confirms on a declined card race on voidInvoice and answer 500', () => {
  test('both confirms answer 402 payment_declined instead of 500', async ({ web, clock }) => {
    const api = await startApi(web, { billing: testBilling, stripeFront: concurrentDeclineFront() })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    stripe.setCard('sub_test_stillstats', 'declines')
    const confirm = { blocks: 2, prorationDate: Math.floor(Date.now() / 1000) }

    const [r1, r2] = await Promise.all([
      browser.postJson('/api/me/blocks', confirm),
      browser.postJson('/api/me/blocks', confirm),
    ])

    expect([r1.status, r2.status]).toEqual([402, 402])
    expect(await r1.json()).toEqual({ refusal: 'payment_declined' } satisfies RefusalAnswer)
    expect(await r2.json()).toEqual({ refusal: 'payment_declined' } satisfies RefusalAnswer)
  })
})
