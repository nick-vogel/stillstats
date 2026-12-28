// Limits: fake Stripe controls delivery order and availability, not their frequency. Verify those
// in a Stripe sandbox. Sign in on the deployed product to verify the real Google connection.
import { expect } from 'vitest'
import { entitlementsOf, seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  fakeStripeOf,
  scheduleReleasedEvent,
  seedStripeSubscription,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'
import type { WebDatabase } from '../../../../packages/database/src/index.ts'
import { jobNames } from '../../../../packages/database/src/jobs.ts'
import { test } from '../../../../packages/database/test/harness.ts'

test('a failed release check leaves a retry when both notifications were already acknowledged', async ({
  web,
  clock,
  findJobs,
}) => {
  const created = new Date('2026-12-27T12:00:00Z')
  clock.set(created)
  let beforeRecord: (() => Promise<void>) | undefined
  const database: WebDatabase = {
    ...web,
    async asUser(id, work) {
      if (beforeRecord && stripe.scheduleRequests.some((r) => r.action === 'update')) {
        const release = beforeRecord
        beforeRecord = undefined
        await release()
      }
      return web.asUser(id, work)
    },
  }
  const api = await startApi(database, { billing: testBilling, clock: clock.now })
  const stripe = fakeStripeOf(api)
  stripe.setNow(created)
  const owner = { sub: '977790', email: 'retry@example.com', name: 'Retry' }
  const browser = await signIn(api, owner)
  const userId = await userIdOf(web, owner.email)
  const fields = { userId, quantity: 2, periodEnd: new Date('2027-01-17T12:00:00Z'), created }
  seedStripeSubscription(stripe, fields)
  await seedChannel(api, browser, 'UC-retry-early')
  const send = async (event: string) => {
    expect((await deliverStripeEvent(api, event)).status).toBe(200)
  }
  await send(subscriptionUpdatedEvent(fields))
  const jobs = async () => (await Promise.all(jobNames.map((name) => findJobs(name)))).flat()
  const existing = new Set((await jobs()).map((job) => job.id))
  const headers = { authorization: `Bearer ${testBilling.secretKey}` }
  let url = ''
  beforeRecord = async () => {
    const schedule = stripe.scheduleRequests.findLast((r) => r.action === 'update')?.schedule
    if (!schedule) throw new Error('Expected a schedule')
    url = `${stripe.origin}/v1/subscription_schedules/${schedule}`
    expect((await fetch(`${url}/release`, { method: 'POST', headers })).status).toBe(200)
    await send(scheduleReleasedEvent(schedule))
    const detached = { ...fields, schedule: null, created: new Date(+created + 1000) }
    await send(subscriptionUpdatedEvent(detached))
    stripe.failSchedules(500)
  }
  const response = await browser.postJson('/api/me/block-removal', { blocks: 1, leaving: [] })
  expect(beforeRecord).toBeUndefined()
  // 200 before the fix; 409 `no_removal` since, as the record now finds the stored release.
  expect([200, 409]).toContain(response.status)
  stripe.failSchedules(null)
  clock.advance(60 * 60 * 1000)
  stripe.setNow(clock.now())
  expect(await (await fetch(url, { headers })).json()).toMatchObject({ status: 'released' })

  const { removal, canAddBlock } = await entitlementsOf(browser)
  const preview = await browser.fetch('/api/me/block-preview')
  const queued = (await jobs()).filter((job) => !existing.has(job.id)).map((job) => job.name)
  // No worker runs in this transaction. If the API still blocks the owner, there must at least
  // be work for a worker to pick up without another webhook.
  if (removal || !canAddBlock || preview.status !== 200) {
    const observed = { removal, canAddBlock, status: preview.status, body: await preview.json() }
    expect(queued, JSON.stringify(observed)).not.toHaveLength(0)
  }
})
