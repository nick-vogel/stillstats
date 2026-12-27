import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { EntitlementsAnswer } from '@creator-analytics/api-types'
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

const owner = { sub: '957901', email: 'repro-replay-owner@example.com', name: 'Replay Owner' }
const keptPrice = 'price_test_repro_replay'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function subscribedOwner(web: WebDatabase, clock: TestClock, api: StartedApi, count = 9) {
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, count, (n) =>
    seedChannel(api, browser, `UC-repro-replay-${n}`),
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

function replayFront(t0: number, t2: number, releaseSecondUpdate: Promise<void>) {
  const secondPassedBlockOf = Promise.withResolvers<void>()
  let subGets = 0
  let subPosts = 0

  return async (stripe: FakeStripe) => {
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const pass = async () => {
        const key = req.headers['idempotency-key']
        const passed = await fetch(`${stripe.origin}${req.url}`, {
          method: req.method ?? 'GET',
          ...(typeof key === 'string' && { headers: { 'idempotency-key': key } }),
          ...(req.method === 'POST' && { body: Buffer.concat(chunks) }),
        })
        return { status: passed.status, body: await passed.text() }
      }

      if (req.method === 'GET' && /^\/v1\/subscriptions\/[^/]+$/.test(req.url ?? '')) {
        subGets++
        const p = await pass()
        res.writeHead(p.status, { 'content-type': 'application/json' }).end(p.body)
        if (subGets === 2) secondPassedBlockOf.resolve()
        return
      }
      if (req.method === 'POST' && /^\/v1\/subscriptions\/[^/]+$/.test(req.url ?? '')) {
        subPosts++
        if (subPosts === 1) {
          await secondPassedBlockOf.promise
          const p = await pass()
          res
            .writeHead(p.status, {
              'content-type': 'application/json',
              date: new Date(t0).toUTCString(),
            })
            .end(p.body)
          return
        }
        await releaseSecondUpdate
        const p = await pass()
        res
          .writeHead(p.status, {
            'content-type': 'application/json',
            date: new Date(t2).toUTCString(),
            'idempotent-replayed': 'true',
          })
          .end(p.body)
        return
      }
      const p = await pass()
      res.writeHead(p.status, { 'content-type': 'application/json' }).end(p.body)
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

describe('repro: replayed idempotent add response overwrites newer subscription state', () => {
  test('replayed add response re-activates an unpaid subscription and clears its channels purge dates', async ({
    web,
    clock,
  }) => {
    const t0 = Math.floor(Date.now() / 1000) * 1000
    const t1 = t0 + 2_000
    const t2 = t0 + 4_000
    const release = Promise.withResolvers<void>()

    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: replayFront(t0, t2, release.promise),
    })
    const { browser, userId, stripe } = await subscribedOwner(web, clock, api, 5)
    const confirm = { blocks: 2, prorationDate: Math.floor(t0 / 1000) }

    const firstReq = browser.postJson('/api/me/blocks', confirm)
    const secondReq = browser.postJson('/api/me/blocks', confirm)

    expect((await firstReq).status).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(2)

    // Stripe now holds the subscription as unpaid and delivers the newer t1 event.
    seedStripeSubscription(stripe, {
      userId,
      price: keptPrice,
      periodEnd,
      quantity: 2,
      status: 'unpaid',
    })
    expect(
      (
        await deliverStripeEvent(
          api,
          subscriptionUpdatedEvent({
            userId,
            quantity: 2,
            price: keptPrice,
            periodEnd,
            status: 'unpaid',
            created: new Date(t1),
          }),
        )
      ).status,
    ).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(0)
    expect((await entitlementsOf(browser)).channels[0]?.purgeDate).not.toBeNull()

    release.resolve()
    await secondReq

    const after = await entitlementsOf(browser)
    expect(after.blocks).toBe(0)
    expect(after.channels[0]?.purgeDate).not.toBeNull()
  })

  test('replayed add response drops a newer 3rd block back to 2 blocks and unpicks the 9th channel', async ({
    web,
    clock,
  }) => {
    const t0 = Math.floor(Date.now() / 1000) * 1000
    const t1 = t0 + 2_000
    const t2 = t0 + 4_000
    const release = Promise.withResolvers<void>()

    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: replayFront(t0, t2, release.promise),
    })
    const { browser, userId, stripe } = await subscribedOwner(web, clock, api, 9)
    const confirm = { blocks: 2, prorationDate: Math.floor(t0 / 1000) }

    const firstReq = browser.postJson('/api/me/blocks', confirm)
    const secondReq = browser.postJson('/api/me/blocks', confirm)

    expect((await firstReq).status).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(2)

    // Stripe now holds 3 blocks and delivers the newer t1 event.
    seedStripeSubscription(stripe, {
      userId,
      price: keptPrice,
      periodEnd,
      quantity: 3,
      status: 'active',
    })
    expect(
      (
        await deliverStripeEvent(
          api,
          subscriptionUpdatedEvent({
            userId,
            quantity: 3,
            price: keptPrice,
            periodEnd,
            status: 'active',
            created: new Date(t1),
          }),
        )
      ).status,
    ).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(3)
    expect((await entitlementsOf(browser)).channels[8]?.tier).toBe('paid')

    release.resolve()
    await secondReq

    const after = await entitlementsOf(browser)
    expect(after.blocks).toBe(3)
    expect(after.channels[8]?.tier).toBe('paid')
    expect(after.channels[8]?.purgeDate).toBeNull()
  })
})
