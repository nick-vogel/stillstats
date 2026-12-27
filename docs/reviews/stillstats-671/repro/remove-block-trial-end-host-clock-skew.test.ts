import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@creator-analytics/database/testing'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect, onTestFinished } from 'vitest'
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
  sub: '977814',
  email: 'repro-trial-clock-skew@example.com',
  name: 'Trial Clock Skew Owner',
}
const keptPrice = 'price_test_repro_trial_skew'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function proxyStripeWithDate(target: FakeStripe, stripeNow: Date): Promise<StripeApi> {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk))
    const body = Buffer.concat(chunks)
    const path = req.url ?? '/'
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
    outHeaders.date = stripeNow.toUTCString()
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

describe('removeBlock trial_end check uses Stripe clock (Date header) instead of API host clock', () => {
  test('host clock ahead of Stripe does not drop a trial still running on Stripe', async ({
    web,
    clock,
  }) => {
    const stripeNow = new Date(periodEnd.getTime() - 5 * 86_400_000)
    const trialEnd = Math.floor(stripeNow.getTime() / 1000) + 10
    const hostNow = new Date(stripeNow.getTime() + 15_000)
    const api = await startApi(web, {
      billing: testBilling,
      clock: () => hostNow,
      stripeFront: (stripe) => proxyStripeWithDate(stripe, stripeNow),
    })
    const browser = await signIn(api, owner)
    const owned = await connectEachItsOwnMinute(clock, 6, (n) =>
      seedChannel(api, browser, `UC-tcs1-${n}`),
    )
    const userId = await userIdOf(web, owner.email)
    const stripe = api.fakeStripe!
    stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
    seedStripeSubscription(stripe, {
      userId,
      price: keptPrice,
      periodEnd,
      quantity: 2,
      phaseSettings: { phase: { trial_end: trialEnd } },
    })
    expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
    expect(
      (
        await deliverStripeEvent(
          api,
          subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
        )
      ).status,
    ).toBe(200)

    const res = await browser.postJson('/api/me/block-removal', {
      blocks: 1,
      leaving: [owned[5]!, owned[4]!],
    })
    expect(res.status).toBe(200)
    const update = stripe.scheduleRequests.find(({ action }) => action === 'update')
    expect(update?.params.get('phases[0][trial_end]')).toBe(String(trialEnd))
  })

  test('host clock behind Stripe does not send a trial_end that already ended on Stripe', async ({
    web,
    clock,
  }) => {
    const stripeNow = new Date(periodEnd.getTime() - 5 * 86_400_000)
    const trialEnd = Math.floor(stripeNow.getTime() / 1000) - 10
    const hostNow = new Date(stripeNow.getTime() - 15_000)
    const api = await startApi(web, {
      billing: testBilling,
      clock: () => hostNow,
      stripeFront: (stripe) => proxyStripeWithDate(stripe, stripeNow),
    })
    const browser = await signIn(api, owner)
    const owned = await connectEachItsOwnMinute(clock, 6, (n) =>
      seedChannel(api, browser, `UC-tcs2-${n}`),
    )
    const userId = await userIdOf(web, owner.email)
    const stripe = api.fakeStripe!
    stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
    seedStripeSubscription(stripe, {
      userId,
      price: keptPrice,
      periodEnd,
      quantity: 2,
      phaseSettings: { phase: { trial_end: trialEnd } },
    })
    expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
    expect(
      (
        await deliverStripeEvent(
          api,
          subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
        )
      ).status,
    ).toBe(200)

    const res = await browser.postJson('/api/me/block-removal', {
      blocks: 1,
      leaving: [owned[5]!, owned[4]!],
    })
    expect(res.status).toBe(200)
    const update = stripe.scheduleRequests.find(({ action }) => action === 'update')
    expect(update?.params.get('phases[0][trial_end]')).toBeNull()
  })
})
