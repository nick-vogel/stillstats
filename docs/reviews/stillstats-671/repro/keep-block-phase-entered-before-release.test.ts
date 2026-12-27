import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { EntitlementsAnswer, RefusalAnswer } from '@creator-analytics/api-types'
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

const owner = { sub: '977811', email: 'repro-keep-phase-race@example.com', name: 'Keep Race Owner' }
const keptPrice = 'price_test_repro_keep_race'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')
const nextPeriodEnd = new Date('2027-01-17T12:00:00.000Z')

async function proxyStripe(target: FakeStripe, beforeRelease: () => void): Promise<StripeApi> {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk))
    const body = Buffer.concat(chunks)
    const path = req.url ?? '/'
    if (req.method === 'POST' && path.endsWith('/release')) beforeRelease()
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

test('keepBlock refuses with block_ended and preserves chosen leaving channels when Stripe enters phase 1 between retrieve and release', async ({
  web,
  clock,
}) => {
  let enterBeforeRelease: (() => void) | null = null
  const api = await startApi(web, {
    billing: testBilling,
    stripeFront: (stripe) =>
      proxyStripe(stripe, () => {
        const fn = enterBeforeRelease
        enterBeforeRelease = null
        fn?.()
      }),
  })
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, 6, (n) =>
    seedChannel(api, browser, `UC-kpr-${n}`),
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

  const chosen = [owned[0]!, owned[2]!]
  expect(
    (await browser.postJson('/api/me/block-removal', { blocks: 1, leaving: chosen })).status,
  ).toBe(200)
  const schedule = stripe.scheduleRequests.find(({ action }) => action === 'update')?.schedule
  expect(schedule).toBeDefined()

  stripe.setNow(new Date(periodEnd.getTime() + 5_000))
  enterBeforeRelease = () => stripe.enterNextPhase(schedule!)

  const kept = await browser.fetch('/api/me/block-removal', { method: 'DELETE' })
  expect(kept.status).toBe(409)
  expect(await kept.json()).toEqual({ refusal: 'block_ended' } satisfies RefusalAnswer)

  expect(
    (
      await deliverStripeEvent(
        api,
        subscriptionUpdatedEvent({
          userId,
          quantity: 1,
          price: keptPrice,
          periodEnd: nextPeriodEnd,
          schedule: null,
        }),
      )
    ).status,
  ).toBe(200)
  const ent = (await (await browser.fetch('/api/me/entitlements')).json()) as EntitlementsAnswer
  expect(owned.map((id) => ent.channels.find((c) => c.channelId === id)?.tier)).toEqual([
    'free',
    'paid',
    'free',
    'paid',
    'paid',
    'paid',
  ])
})
