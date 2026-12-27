import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { BlockPreviewAnswer, RefusalAnswer } from '@creator-analytics/api-types'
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
  sub: '977813',
  email: 'repro-remove-concurrent-add@example.com',
  name: 'Remove Concurrent Add Owner',
}
const keptPrice = 'price_test_repro_remove_add'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

async function proxyStripe(
  target: FakeStripe,
  beforeScheduleCreate: () => Promise<void>,
): Promise<StripeApi> {
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk))
    const body = Buffer.concat(chunks)
    const path = req.url ?? '/'
    if (req.method === 'POST' && path === '/v1/subscription_schedules') {
      await beforeScheduleCreate()
    }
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

test('removeBlock refuses with blocks_changed and releases the schedule when a concurrent add raises quantity before subscriptionSchedules.create', async ({
  web,
  clock,
}) => {
  const now = new Date(periodEnd.getTime() - 5 * 86_400_000)
  let onBeforeCreate: (() => Promise<void>) | null = null
  const api = await startApi(web, {
    billing: testBilling,
    clock: () => now,
    stripeFront: (stripe) =>
      proxyStripe(stripe, async () => {
        const fn = onBeforeCreate
        onBeforeCreate = null
        await fn?.()
      }),
  })
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, 6, (n) =>
    seedChannel(api, browser, `UC-rca-${n}`),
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

  const previewRes = await browser.fetch('/api/me/block-preview')
  expect(previewRes.status).toBe(200)
  const preview = (await previewRes.json()) as BlockPreviewAnswer

  let addStatus = 0
  onBeforeCreate = async () => {
    const added = await browser.postJson('/api/me/blocks', {
      blocks: preview.blocks,
      prorationDate: preview.prorationDate,
    })
    addStatus = added.status
  }

  const removed = await browser.postJson('/api/me/block-removal', {
    blocks: 1,
    leaving: [owned[5]!, owned[4]!],
  })
  expect(addStatus).toBe(200)
  expect(removed.status).toBe(409)
  expect(await removed.json()).toEqual({ refusal: 'blocks_changed' } satisfies RefusalAnswer)
  expect(stripe.scheduleRequests.some(({ action }) => action === 'update')).toBe(false)
})
