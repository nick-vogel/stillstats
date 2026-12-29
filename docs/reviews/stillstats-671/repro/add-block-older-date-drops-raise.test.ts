import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type {
  BlockAddAnswer,
  BlockPreviewAnswer,
  EntitlementsAnswer,
} from '@creator-analytics/api-types'
import type { WebDatabase } from '@creator-analytics/database'
import { type TestClock, test } from '@creator-analytics/database/testing'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect, onTestFinished } from 'vitest'
import type { Browser } from '../../../../apps/api/test/browser.ts'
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
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = {
  sub: '957902',
  email: 'repro-older-date-owner@example.com',
  name: 'Older Date Owner',
}
const keptPrice = 'price_test_repro_older_date'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function subscribedOwner(web: WebDatabase, clock: TestClock, api: StartedApi, count = 9) {
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, count, (n) =>
    seedChannel(api, browser, `UC-repro-date-${n}`),
  )
  const userId = await userIdOf(web, owner.email)
  const stripe = api.fakeStripe!
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
  stripe.setProration('sub_test_stillstats', 350)
  const response = await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))
  expect(response.status).toBe(200)
  return { browser, userId, owned, stripe }
}

async function entitlementsOf(browser: Browser): Promise<EntitlementsAnswer> {
  const response = await browser.fetch('/api/me/entitlements')
  expect(response.status).toBe(200)
  return (await response.json()) as EntitlementsAnswer
}

function customDateFront(dateForPost: (postIndex: number) => string | null) {
  let postIndex = 0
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
      if (req.method === 'POST' && /^\/v1\/subscriptions\/[^/]+$/.test(req.url ?? '')) {
        postIndex++
        const headerDate = dateForPost(postIndex)
        if (headerDate === null) {
          res.sendDate = false
          res.writeHead(passed.status, { 'content-type': 'application/json' }).end(body)
        } else {
          res
            .writeHead(passed.status, { 'content-type': 'application/json', date: headerDate })
            .end(body)
        }
        return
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

describe('repro: POST /api/me/blocks silently drops raise when added.at < stored.updated_at', () => {
  test('Date header 1s behind earlier webhook event causes POST /me/blocks to answer 200 { blocks: 2 } while DB stays at 1 block', async ({
    web,
    clock,
  }) => {
    const nowSec = Math.floor(Date.now() / 1000) * 1000
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: customDateFront(() => new Date(nowSec - 1_000).toUTCString()),
    })
    const { browser, userId } = await subscribedOwner(web, clock, api, 5)
    expect(
      (
        await deliverStripeEvent(
          api,
          subscriptionUpdatedEvent({
            userId,
            quantity: 1,
            price: keptPrice,
            periodEnd,
            created: new Date(nowSec),
          }),
        )
      ).status,
    ).toBe(200)

    const p = (await (await browser.fetch('/api/me/block-preview')).json()) as BlockPreviewAnswer
    const added = await browser.postJson('/api/me/blocks', {
      blocks: p.blocks,
      prorationDate: p.prorationDate,
    })

    expect(added.status).toBe(200)
    expect((await added.json()) as BlockAddAnswer).toEqual({ blocks: 2 })
    expect((await entitlementsOf(browser)).blocks).toBe(2)
  })

  test('host clock 30s ahead after missing-Date fallback drops a subsequent add whose response carries Stripe Date', async ({
    web,
    clock,
  }) => {
    const stripeTime = new Date(Math.floor(Date.now() / 1000) * 1000)
    const api = await startApi(web, {
      billing: testBilling,
      clock: clock.now,
      stripeFront: customDateFront((n) => (n === 1 ? null : stripeTime.toUTCString())),
    })
    const { browser } = await subscribedOwner(web, clock, api, 9)
    clock.advance(30_000)

    const p1 = (await (await browser.fetch('/api/me/block-preview')).json()) as BlockPreviewAnswer
    expect(
      (
        await browser.postJson('/api/me/blocks', {
          blocks: p1.blocks,
          prorationDate: p1.prorationDate,
        })
      ).status,
    ).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(2)

    const p2 = (await (await browser.fetch('/api/me/block-preview')).json()) as BlockPreviewAnswer
    const a2 = await browser.postJson('/api/me/blocks', {
      blocks: p2.blocks,
      prorationDate: p2.prorationDate,
    })

    expect(a2.status).toBe(200)
    expect((await a2.json()) as BlockAddAnswer).toEqual({ blocks: 3 })
    expect((await entitlementsOf(browser)).blocks).toBe(3)
  })
})
