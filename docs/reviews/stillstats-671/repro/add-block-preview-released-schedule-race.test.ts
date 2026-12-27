import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { BlockPreviewAnswer } from '@creator-analytics/api-types'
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
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = {
  sub: '957904',
  email: 'repro-released-sched@example.com',
  name: 'Released Sched Owner',
}
const keptPrice = 'price_test_repro_released_sched'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function subscribedOwner(web: WebDatabase, clock: TestClock, api: StartedApi) {
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, 5, (n) =>
    seedChannel(api, browser, `UC-repro-rel-${n}`),
  )
  const userId = await userIdOf(web, owner.email)
  const stripe = api.fakeStripe!
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
  stripe.setProration('sub_test_stillstats', 350)
  expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
  return { browser, userId, owned, stripe }
}

describe('repro: previewBlock refuses with removal_pending when a finished schedule is released mid-read', () => {
  test('GET /api/me/block-preview succeeds when the schedule is released between subscriptions.retrieve and subscriptionSchedules.retrieve', async ({
    web,
    clock,
  }) => {
    let releaseHook: (() => Promise<void>) | null = null
    const front = async (stripe: FakeStripe) => {
      const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        if (
          req.method === 'GET' &&
          /^\/v1\/subscription_schedules\//.test(req.url ?? '') &&
          releaseHook
        ) {
          const hook = releaseHook
          releaseHook = null
          await hook()
        }
        const key = req.headers['idempotency-key']
        const passed = await fetch(`${stripe.origin}${req.url}`, {
          method: req.method ?? 'GET',
          ...(typeof key === 'string' && { headers: { 'idempotency-key': key } }),
          ...(req.method === 'POST' && { body: Buffer.concat(chunks) }),
        })
        res
          .writeHead(passed.status, { 'content-type': 'application/json' })
          .end(await passed.text())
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

    const afterCut = new Date(periodEnd.getTime() + 86_400_000)
    const api = await startApi(web, {
      billing: testBilling,
      clock: () => afterCut,
      stripeFront: front,
    })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)

    const p1 = (await (await browser.fetch('/api/me/block-preview')).json()) as BlockPreviewAnswer
    expect(
      (
        await browser.postJson('/api/me/blocks', {
          blocks: p1.blocks,
          prorationDate: Math.floor(periodEnd.getTime() / 1000) - 3600,
        })
      ).status,
    ).toBe(200)
    expect(
      (await browser.postJson('/api/me/block-removal', { blocks: 1, leaving: [owned[4]] })).status,
    ).toBe(200)
    const schedule = stripe.scheduleRequests.find(({ schedule }) => schedule !== null)!.schedule!
    stripe.enterNextPhase(schedule)
    stripe.failSchedules(500, 'release')
    expect(
      (
        await deliverStripeEvent(
          api,
          subscriptionUpdatedEvent({
            userId,
            quantity: 1,
            price: keptPrice,
            periodEnd: new Date('2027-01-17T12:00:00.000Z'),
            schedule,
          }),
        )
      ).status,
    ).toBe(500)
    stripe.failSchedules(null)

    releaseHook = async () => {
      expect(
        (
          await deliverStripeEvent(
            api,
            subscriptionUpdatedEvent({
              userId,
              quantity: 1,
              price: keptPrice,
              periodEnd: new Date('2027-01-17T12:00:00.000Z'),
              schedule,
            }),
          )
        ).status,
      ).toBe(200)
    }

    const previewed = await browser.fetch('/api/me/block-preview')
    expect(previewed.status).toBe(200)
  })
})
