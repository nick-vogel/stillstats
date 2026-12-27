// Limits: Checkout and the subscriptions are the fake Stripe server's, which checks none of
// Stripe's rules, so these tests show what the API asks Stripe for and pends, not that Stripe
// closes a session or takes a cancellation. The worker's run of the pended cancellation is
// packages/retention-engine/src/subscription-cancellation.test.ts.
import { randomUUID } from 'node:crypto'
import type { CheckoutStartAnswer } from '@creator-analytics/api-types'
import {
  accountCancellations,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import {
  deliverStripeEvent,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  subscriptionCreatedEvent,
  subscriptionDeletedEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../test/stripe.ts'
import { createBilling } from './billing.ts'

const leaver = { sub: '964729', email: 'checkout-leaver@example.com', name: 'A Leaver' }
const stayer = { sub: '974729', email: 'checkout-stayer@example.com', name: 'A Stayer' }

async function startedApi(web: WebDatabase, options: { checkoutWaitMs?: number } = {}) {
  const api = await startApi(web, { billing: testBilling, ...options })
  if (!api.fakeStripe) throw new Error('The test API started with Pro unset')
  return { api, stripe: api.fakeStripe }
}

async function ownerOf(web: WebDatabase, api: StartedApi, who: typeof leaver) {
  const browser = await signIn(api, who)
  await seedChannel(api, browser, `UC-${who.sub}`)
  return { browser, userId: await userIdOf(web, who.email) }
}

/** Opens a Checkout and answers its session's ID. */
async function openCheckout(browser: Browser): Promise<string> {
  const response = await browser.postJson('/api/me/checkout', { plan: 'monthly' })
  expect(response.status).toBe(200)
  const { url } = (await response.json()) as CheckoutStartAnswer
  return url.split('/').at(-1) ?? ''
}

/** The user pays on the session's page; answers whether Stripe took it. */
function pay(stripe: FakeStripe, userId: string, session: string, subscription: string): boolean {
  seedStripeSubscription(stripe, { userId, subscription, customer: `cus_${subscription}` })
  return stripe.completeCheckout(session, subscription)
}

function deleteAccount(browser: Browser): Promise<Response> {
  return browser.fetch('/api/me', { method: 'DELETE' })
}

async function deliver(api: StartedApi, body: string): Promise<void> {
  expect((await deliverStripeEvent(api, body)).status).toBe(200)
}

function pendedOf(worker: WorkerDatabase) {
  return worker.asSystem((tx) =>
    tx.sql
      .select({
        id: accountCancellations.id,
        subscription: accountCancellations.stripeSubscriptionId,
      })
      .from(accountCancellations)
      .orderBy(accountCancellations.stripeSubscriptionId),
  )
}

const subscriptionsPended = async (worker: WorkerDatabase) =>
  (await pendedOf(worker)).map(({ subscription }) => subscription)

describe('seam 1: an account deleted while its Checkout is open', () => {
  test("the deletion closes the user's open Checkout, so no one can pay it, and leaves another user's open", async ({
    web,
    worker,
  }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    const other = await ownerOf(web, api, stayer)
    const session = await openCheckout(browser)
    const othersSession = await openCheckout(other.browser)

    expect((await deleteAccount(browser)).status).toBe(200)

    expect(pay(stripe, userId, session, 'sub_late')).toBe(false)
    expect(pay(stripe, other.userId, othersSession, 'sub_other')).toBe(true)
    expect(await subscriptionsPended(worker)).toEqual([])
    expect(api.reporter.reports).toEqual([])
  })

  test('a Checkout paid just as the deletion closes it has its subscription pended', async ({
    web,
    worker,
    findJobs,
  }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    const session = await openCheckout(browser)
    stripe.beforeCheckoutExpiry(session, () => pay(stripe, userId, session, 'sub_meanwhile'))

    await deleteAccount(browser)

    const pended = await pendedOf(worker)
    expect(pended.map(({ subscription }) => subscription)).toEqual(['sub_meanwhile'])
    expect((await findJobs('cancelAccountSubscription')).map((job) => job.data)).toEqual([
      { cancellationId: pended[0]?.id },
    ])
  })

  test.for([
    ['whose events have not landed', false],
    ['the webhook recorded', true],
  ] as const)(
    "a deletion pends the subscription of the user's paid Checkout %s, once, and none of another user",
    async ([, recorded], { web, worker, findJobs }) => {
      const { api, stripe } = await startedApi(web)
      const { browser, userId } = await ownerOf(web, api, leaver)
      const other = await ownerOf(web, api, stayer)
      pay(stripe, userId, await openCheckout(browser), 'sub_paid')
      pay(stripe, other.userId, await openCheckout(other.browser), 'sub_other')
      if (recorded)
        await deliver(api, subscriptionCheckoutEvent({ userId, subscription: 'sub_paid' }))

      await deleteAccount(browser)

      expect(await subscriptionsPended(worker)).toEqual(['sub_paid'])
      expect(await findJobs('cancelAccountSubscription')).toHaveLength(1)
      expect(await findJobs('accountCancellationAlarm')).toHaveLength(1)
    },
  )

  // Stripe hears an account ID only from its owner's Checkout (privacy.html), so a deletion never
  // searches Stripe by it: an owner who never opened one stays unknown there.
  test('a deletion asks Stripe for its sessions alone', async ({ web }) => {
    const { api, stripe } = await startedApi(web)
    const { browser } = await ownerOf(web, api, leaver)

    await deleteAccount(browser)

    expect(stripe.requests).toMatchObject([{ method: 'GET', path: '/v1/checkout/sessions' }])
  })

  test('a deletion still goes when Stripe fails, and reports it', async ({ web }) => {
    const { api, stripe } = await startedApi(web)
    const { browser } = await ownerOf(web, api, leaver)
    await openCheckout(browser)
    stripe.failAll(500)

    const response = await deleteAccount(browser)

    expect(response.status).toBe(200)
    expect(browser.cookieHeader).toBe('')
    expect(api.reporter.reports).toMatchObject([
      {
        message: "A deleted account's Checkouts could not be closed at Stripe",
        error: { statusCode: 500 },
      },
    ])
  })

  test('a subscription a new Checkout finds for an account deleted meanwhile is pended', async ({
    web,
    worker,
  }) => {
    const { api, stripe } = await startedApi(web, { checkoutWaitMs: 50 })
    const { browser, userId } = await ownerOf(web, api, leaver)
    // Older than the sessions a deletion lists, so only the Checkout's search finds it.
    seedStripeSubscription(stripe, { userId, subscription: 'sub_old' })
    stripe.setNow(new Date(Date.now() + 5 * 60_000))
    stripe.beforeCheckoutList(() => deleteAccount(browser))

    await browser.postJson('/api/me/checkout', { plan: 'monthly' })

    expect(await subscriptionsPended(worker)).toEqual(['sub_old'])
  })

  // Two of one user's Checkouts, one paid and one open, as two API processes can leave during a
  // deploy: the fake opens the second itself, since this process would close the first. It is the
  // newer one, which Stripe lists first.
  async function openBesides(stripe: FakeStripe, userId: string): Promise<string> {
    stripe.setNow(new Date(Date.now() + 2000))
    const response = await fetch(`${stripe.origin}/v1/checkout/sessions`, {
      method: 'POST',
      body: new URLSearchParams({
        mode: 'subscription',
        'line_items[0][price]': testBilling.prices.monthly,
        'line_items[0][quantity]': '1',
        'metadata[stillstats_user_id]': userId,
        success_url: 'https://stillstats.example/app/settings',
      }),
    })
    return ((await response.json()) as { id: string }).id
  }

  test('a Checkout that Stripe does not close leaves the paid one pended, and is reported', async ({
    web,
    worker,
  }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    const paid = await openCheckout(browser)
    await openBesides(stripe, userId)
    pay(stripe, userId, paid, 'sub_paid')
    stripe.failCheckoutExpiries(500)

    expect((await deleteAccount(browser)).status).toBe(200)

    expect(await subscriptionsPended(worker)).toEqual(['sub_paid'])
    expect(api.reporter.reports).toMatchObject([{ error: { statusCode: 500 } }])
  })

  test('a subscription that cannot be pended leaves the open Checkout closed, and is reported', async ({
    web,
  }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    const open = await openCheckout(browser)
    pay(stripe, userId, await openBesides(stripe, userId), 'sub_paid')
    const billing = createBilling({
      settings: testBilling,
      baseURL: api.origin,
      stripeApi: stripe,
    })
    const failure = new Error('No database')
    const reported: unknown[] = []

    await billing.endAccount(
      userId,
      () => Promise.reject(failure),
      (error) => reported.push(error),
    )

    expect(reported).toEqual([failure])
    expect(pay(stripe, userId, open, 'sub_late')).toBe(false)
  })

  test('a deletion does not wait for a Stripe that hangs', async ({ web }) => {
    const { api, stripe } = await startedApi(web, { checkoutWaitMs: 50 })
    const { browser, userId } = await ownerOf(web, api, leaver)
    const session = await openCheckout(browser)
    const hanging = Promise.withResolvers<void>()
    stripe.beforeCheckoutList(() => hanging.promise)

    const response = await deleteAccount(browser)

    expect(response.status).toBe(200)
    // Once Stripe answers, the Checkout still closes.
    hanging.resolve()
    await expect
      .poll(() => stripe.requests.some(({ path }) => path.endsWith(`/${session}/expire`)))
      .toBe(true)
    expect(pay(stripe, userId, session, 'sub_late')).toBe(false)
  })
})

describe("seam 1: the webhook hears of a deleted account's live subscription", () => {
  test('its three events pend one cancellation, with its job now and its alarm at 12 hours', async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    clock.set(new Date('2026-11-27T12:00:00.000Z'))
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    await deleteAccount(browser)
    const fields = { userId, subscription: 'sub_gone' }
    seedStripeSubscription(stripe, fields)

    await deliver(api, subscriptionCreatedEvent({ ...fields, status: 'active' }))
    await deliver(api, subscriptionUpdatedEvent(fields))
    await deliver(api, subscriptionCheckoutEvent({ ...fields, id: 'cs_gone' }))

    const pended = await pendedOf(worker)
    expect(pended).toEqual([{ id: expect.any(String), subscription: 'sub_gone' }])
    const data = { cancellationId: pended[0]?.id }
    const sent = async (name: 'cancelAccountSubscription' | 'accountCancellationAlarm') =>
      (await findJobs(name)).map((job) => ({ data: job.data, startAfter: job.startAfter }))
    expect(await sent('cancelAccountSubscription')).toEqual([
      { data, startAfter: new Date('2026-11-27T12:00:00.000Z') },
    ])
    expect(await sent('accountCancellationAlarm')).toEqual([
      { data, startAfter: new Date('2026-11-28T00:00:00.000Z') },
    ])
  })

  test.for([
    [
      'one not paid yet',
      (userId: string) => subscriptionCreatedEvent({ userId, status: 'incomplete' }),
    ],
    [
      'one that has ended',
      (userId: string) => subscriptionDeletedEvent({ userId, endedAt: new Date() }),
    ],
    [
      'one an update says has ended',
      (userId: string) => subscriptionUpdatedEvent({ userId, status: 'canceled' }),
    ],
    [
      'one that never got its first payment',
      (userId: string) => subscriptionUpdatedEvent({ userId, status: 'incomplete_expired' }),
    ],
  ] as const)('%s pends nothing', async ([, bodyOf], { web, worker }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    await deleteAccount(browser)
    seedStripeSubscription(stripe, { userId })

    await deliver(api, bodyOf(userId))

    expect(await subscriptionsPended(worker)).toEqual([])
  })

  test('a late event of one that has ended at Stripe pends nothing, so no one is refunded for an old subscription', async ({
    web,
    worker,
  }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    await deleteAccount(browser)
    const periodStart = new Date('2026-11-01T00:00:00.000Z')
    stripe.addSubscription({
      id: 'sub_ended',
      customer: 'cus_ended',
      status: 'canceled',
      periodStart,
      periodEnd: new Date('2026-12-01T00:00:00.000Z'),
      endedAt: new Date('2026-11-11T00:00:00.000Z'),
      amountPaid: 700,
      metadata: { stillstats_user_id: userId },
    })

    await deliver(
      api,
      subscriptionUpdatedEvent({ userId, subscription: 'sub_ended', created: periodStart }),
    )

    expect(await subscriptionsPended(worker)).toEqual([])
  })

  test('an event Stripe cannot be asked about answers 500, and pends when Stripe sends it again', async ({
    web,
    worker,
  }) => {
    const { api, stripe } = await startedApi(web)
    const { browser, userId } = await ownerOf(web, api, leaver)
    await deleteAccount(browser)
    seedStripeSubscription(stripe, { userId, subscription: 'sub_gone' })
    const event = subscriptionCheckoutEvent({ userId, subscription: 'sub_gone' })

    stripe.failAll(500)
    expect((await deliverStripeEvent(api, event)).status).toBe(500)
    expect(await subscriptionsPended(worker)).toEqual([])
    stripe.failAll(null)
    await deliver(api, event)

    expect(await subscriptionsPended(worker)).toEqual(['sub_gone'])
  })

  // Its owner can be alive: a disconnect ends the channel, and the subscription goes on paying for
  // their other channels.
  test('one made before blocks, whose channel is gone, is reported and pends nothing', async ({
    web,
    worker,
  }) => {
    const { api } = await startedApi(web)

    await deliver(api, subscriptionUpdatedEvent({ channelId: randomUUID() }))

    expect(api.reporter.reports).toHaveLength(1)
    expect(await subscriptionsPended(worker)).toEqual([])
  })
})
