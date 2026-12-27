// Limits: Checkout opens on the fake Stripe server, which checks none of Stripe's rules, so these
// tests show what the API asks Stripe for, not that Stripe or Managed Payments accepts it, and no
// test reaches Stripe's page. Nick's walk of Pro on production (creator-analytics#791)
// covers both.
import type {
  CheckoutStartAnswer,
  EntitlementsAnswer,
  RefusalAnswer,
} from '@creator-analytics/api-types'
import {
  memberships,
  userSubscriptions,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { clearPurgeDate } from '@creator-analytics/entitlements'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect } from 'vitest'
import { Browser } from '../test/browser.ts'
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

const owner = { sub: '934729', email: 'checkout-owner@example.com', name: 'An Owner' }
const member = { sub: '944729', email: 'checkout-member@example.com', name: 'A Member' }

function fakeStripeOf(api: StartedApi): FakeStripe {
  if (!api.fakeStripe) throw new Error('The test API started with Pro unset')
  return api.fakeStripe
}

async function ownedChannel(api: StartedApi): Promise<{ browser: Browser; channelId: string }> {
  const browser = await signIn(api, owner)
  const channelId = await seedChannel(api, browser, 'UC-checkout')
  return { browser, channelId }
}

/**
 * A membership with a role other than owner. The role column has no database check, and the roles
 * an agency gives (#7) are not named yet, so the test inserts one as the worker would.
 */
async function addMember(
  web: WebDatabase,
  worker: WorkerDatabase,
  channelId: string,
  email: string,
): Promise<void> {
  const userId = await userIdOf(web, email)
  await worker.forChannel(channelId, (scope) =>
    scope.sql.insert(memberships).values({ channelId, userId, role: 'member' as 'owner' }),
  )
}

function checkout(browser: Browser, plan: unknown): Promise<Response> {
  return browser.postJson('/api/me/checkout', { plan })
}

/** The route of the release before blocks, kept for a tab opened before the deploy. */
function channelCheckout(browser: Browser, channelId: string, plan: unknown): Promise<Response> {
  return browser.postJson(`/api/channels/${channelId}/checkout`, { plan })
}

async function entitlementsOf(browser: Browser): Promise<EntitlementsAnswer> {
  const response = await browser.fetch('/api/me/entitlements')
  expect(response.status).toBe(200)
  return (await response.json()) as EntitlementsAnswer
}

describe('seam 1: a user who owns a channel starts a Pro Checkout', () => {
  test.for(['monthly', 'annual'] as const)(
    "the owner starts the %s plan and is sent to Stripe's Checkout for one block, opened for the user with Managed Payments",
    async (plan, { web }) => {
      const api = await startApi(web, { billing: testBilling })
      const { browser } = await ownedChannel(api)
      const userId = await userIdOf(web, owner.email)
      const stripe = fakeStripeOf(api)

      const response = await checkout(browser, plan)

      expect(response.status).toBe(200)
      const { url } = (await response.json()) as CheckoutStartAnswer
      expect(url).toMatch(new RegExp(`^${stripe.origin}/c/pay/`))
      const [session] = stripe.checkoutSessions.map((body) => Object.fromEntries(body))
      expect(session).toMatchObject({
        mode: 'subscription',
        'managed_payments[enabled]': 'true',
        'line_items[0][price]': testBilling.prices[plan],
        'line_items[0][quantity]': '1',
        client_reference_id: userId,
        'metadata[stillstats_user_id]': userId,
        'metadata[plan]': plan,
        'subscription_data[metadata][stillstats_user_id]': userId,
        'subscription_data[metadata][plan]': plan,
      })
      expect(Object.keys(session ?? {}).filter((key) => key.includes('adjustable'))).toEqual([])
      expect(stripe.checkoutSessions).toHaveLength(1)
    },
  )

  test("Stripe's page returns to Settings, whether the owner pays or cancels", async ({ web }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser } = await ownedChannel(api)

    await checkout(browser, 'monthly')

    const [session] = fakeStripeOf(api).checkoutSessions
    const settings = `${api.origin}/app/settings`
    expect([session?.get('success_url'), session?.get('cancel_url')]).toEqual([settings, settings])
  })

  test('a member who owns no channel is refused with not_owner, and no Checkout opens', async ({
    web,
    worker,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { channelId } = await ownedChannel(api)
    const browser = await signIn(api, member)
    await addMember(web, worker, channelId, member.email)

    const response = await checkout(browser, 'monthly')

    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ refusal: 'not_owner' } satisfies RefusalAnswer)
    expect(fakeStripeOf(api).checkoutSessions).toEqual([])
  })

  test('a signed-in user who holds no channel is refused with not_owner', async ({ web }) => {
    const api = await startApi(web, { billing: testBilling })
    const browser = await signIn(api, member)

    const response = await checkout(browser, 'monthly')

    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ refusal: 'not_owner' } satisfies RefusalAnswer)
    expect(fakeStripeOf(api).checkoutSessions).toEqual([])
  })

  test.for([
    ['paid', 'active'],
    ['not yet paid', 'incomplete'],
    ['unpaid', 'unpaid'],
  ] as const)(
    'a user with a live %s subscription is refused with already_subscribed, so they are not charged twice',
    async ([, status], { web }) => {
      const api = await startApi(web, { billing: testBilling })
      const { browser, channelId } = await ownedChannel(api)
      await deliverStripeEvent(api, subscriptionCreatedEvent({ channelId, status }))

      const response = await checkout(browser, 'monthly')

      expect(response.status).toBe(409)
      expect(await response.json()).toEqual({
        refusal: 'already_subscribed',
      } satisfies RefusalAnswer)
      expect(fakeStripeOf(api).checkoutSessions).toEqual([])
    },
  )

  test.for([['weekly'], [undefined], [7]])(
    'a plan of %o is refused with invalid_plan',
    async ([plan], { web }) => {
      const api = await startApi(web, { billing: testBilling })
      const { browser } = await ownedChannel(api)

      const response = await checkout(browser, plan)

      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: 'invalid_plan' })
    },
  )

  test('a user who subscribed before buys again as the same Stripe customer', async ({ web }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    await deliverStripeEvent(
      api,
      subscriptionCheckoutEvent({ channelId, customer: 'cus_test_back' }),
    )
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({ channelId, customer: 'cus_test_back', endedAt: new Date() }),
    )

    await checkout(browser, 'annual')

    expect(fakeStripeOf(api).checkoutSessions[0]?.get('customer')).toBe('cus_test_back')
  })
})

/** The ID of the session whose page Checkout's answer sends the user to. */
async function sessionOf(response: Response): Promise<string> {
  expect(response.status).toBe(200)
  const { url } = (await response.json()) as CheckoutStartAnswer
  return url.split('/').at(-1) ?? ''
}

/** The plan of the session's metadata, from the request that opened it. */
function planOf(stripe: FakeStripe, session: string): string | null | undefined {
  return stripe.checkoutSessions[Number(session.split('_').at(-1)) - 1]?.get('metadata[plan]')
}

/** The user pays on the session's page; answers whether Stripe took it, and charges them if so. */
function pay(
  stripe: FakeStripe,
  userId: string,
  session: string,
  subscription: string,
  paidAt = new Date(),
): boolean {
  seedStripeSubscription(stripe, {
    userId,
    subscription,
    customer: `cus_${subscription}`,
    periodEnd: new Date(paidAt.getTime() + 30 * 24 * 60 * 60 * 1000),
  })
  return stripe.completeCheckout(session, subscription)
}

function storedSubscriptions(web: WebDatabase, userId: string) {
  return web.asUser(userId, (scope) =>
    scope.sql
      .select({
        subscription: userSubscriptions.stripeSubscriptionId,
        status: userSubscriptions.status,
      })
      .from(userSubscriptions),
  )
}

describe('seam 1: two open Checkouts never leave a user with two subscriptions (stillstats#645)', () => {
  async function opened(web: WebDatabase, clock?: { now: () => Date }) {
    const api = await startApi(web, { billing: testBilling, ...(clock && { clock: clock.now }) })
    const { browser, channelId } = await ownedChannel(api)
    const userId = await userIdOf(web, owner.email)
    return { api, browser, channelId, userId, stripe: fakeStripeOf(api) }
  }

  test.for(['annual', 'monthly'] as const)(
    'a second Checkout, of the %s plan, closes the first of the monthly one, so only one of two tabs can pay',
    async (plan, { web }) => {
      const { browser, userId, stripe } = await opened(web)

      const first = await sessionOf(await checkout(browser, 'monthly'))
      const second = await sessionOf(await checkout(browser, plan))

      expect([
        pay(stripe, userId, first, 'sub_first'),
        pay(stripe, userId, second, 'sub_second'),
      ]).toEqual([false, true])
    },
  )

  test('Checkouts opened at the same moment each answer the plan asked for, and leave the last one alone to be paid', async ({
    web,
  }) => {
    const { browser, userId, stripe } = await opened(web)
    const plans = ['monthly', 'annual', 'monthly', 'annual'] as const
    // Every session is open before the first request lists them.
    stripe.delay(50)

    const answers = await Promise.all(plans.map((plan) => checkout(browser, plan)))

    const sessions = await Promise.all(answers.map(sessionOf))
    expect(sessions.map((session) => planOf(stripe, session))).toEqual(plans)
    expect(sessions.filter((session) => pay(stripe, userId, session, `sub_${session}`))).toEqual([
      'cs_test_fake_4',
    ])
  })

  test('a Checkout asked for while an earlier one closes the others stays open', async ({
    web,
  }) => {
    const { browser, userId, stripe } = await opened(web)
    const first = await sessionOf(await checkout(browser, 'monthly'))
    let asked: Promise<Response> | undefined
    stripe.beforeCheckoutExpiry(first, () => {
      asked = checkout(browser, 'monthly')
    })

    const second = await sessionOf(await checkout(browser, 'annual'))

    if (!asked) throw new Error('The second Checkout closed nothing')
    const last = await sessionOf(await asked)
    expect(
      [first, second, last].filter((session) => pay(stripe, userId, session, `sub_${session}`)),
    ).toEqual([last])
  })

  test('a Checkout asked for while an earlier one fails still opens', async ({ web }) => {
    const { browser, userId, stripe, api } = await opened(web)
    const first = await sessionOf(await checkout(browser, 'monthly'))
    stripe.beforeCheckoutExpiry(first, async () => {
      await fetch(`${stripe.origin}/v1/checkout/sessions/${first}/expire`, { method: 'POST' })
      stripe.failCheckoutReads(500)
    })
    // The API's own billing, called straight, so the second start is asked for before the first ends.
    const billing = createBilling({
      settings: testBilling,
      baseURL: api.origin,
      stripeApi: stripe,
    })
    const start = (plan: 'monthly' | 'annual') =>
      billing.startCheckout({ userId, plan, customerId: null })

    const [failed, next] = await Promise.allSettled([start('annual'), start('monthly')])

    expect(failed).toMatchObject({ status: 'rejected', reason: { statusCode: 400 } })
    expect(next).toMatchObject({ status: 'fulfilled', value: { kind: 'open' } })
  })

  test.for(['list', 'expiry'] as const)(
    'a Checkout Stripe leaves hanging on its %s does not hold up the next one, and closes nothing and opens nothing once that one took over',
    async (step, { web }) => {
      const api = await startApi(web, { billing: testBilling, checkoutWaitMs: 50 })
      const { browser } = await ownedChannel(api)
      const userId = await userIdOf(web, owner.email)
      const stripe = fakeStripeOf(api)
      const first = await sessionOf(await checkout(browser, 'monthly'))
      const [reached, hanging] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
      const hang = () => {
        reached.resolve()
        return hanging.promise
      }
      if (step === 'list') stripe.beforeCheckoutList(hang)
      else stripe.beforeCheckoutExpiry(first, hang)
      const held = checkout(browser, 'annual')
      await reached.promise

      const last = await sessionOf(await checkout(browser, 'monthly'))

      hanging.resolve()
      const late = await held
      expect(late.status).toBe(500)
      expect(await late.text()).not.toContain('/c/pay/')
      expect(
        [first, 'cs_test_fake_2', last].filter((session) =>
          pay(stripe, userId, session, `sub_${session}`),
        ),
      ).toEqual([last])
    },
  )

  test("another user's open Checkout, and a tip's, stay open", async ({ web }) => {
    const { api, browser, userId, stripe } = await opened(web)
    const other = await signIn(api, member)
    await seedChannel(api, other, 'UC-other-checkout')
    const theirs = await sessionOf(await checkout(other, 'monthly'))
    const tip = await fetch(`${stripe.origin}/v1/checkout/sessions`, {
      method: 'POST',
      body: new URLSearchParams({ mode: 'payment', client_reference_id: userId }),
    })
    const { id } = (await tip.json()) as { id: string }

    const earlier = await sessionOf(await checkout(browser, 'monthly'))
    await sessionOf(await checkout(browser, 'annual'))

    expect(pay(stripe, userId, earlier, 'sub_earlier')).toBe(false)
    expect(pay(stripe, await userIdOf(web, member.email), theirs, 'sub_theirs')).toBe(true)
    expect(stripe.completeCheckout(id, 'sub_theirs')).toBe(true)
  })

  test('a Checkout paid before its event lands is recorded at once and refused with already_subscribed, and nothing else can be paid', async ({
    web,
  }) => {
    const { browser, userId, stripe } = await opened(web)
    const paid = await sessionOf(await checkout(browser, 'monthly'))
    expect(pay(stripe, userId, paid, 'sub_paid')).toBe(true)

    const response = await checkout(browser, 'annual')

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'already_subscribed' } satisfies RefusalAnswer)
    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_paid', status: 'active' },
    ])
    expect(await entitlementsOf(browser)).toMatchObject({
      canSubscribe: false,
      canManage: true,
      blocks: 1,
    })
    expect(pay(stripe, userId, 'cs_test_fake_2', 'sub_again')).toBe(false)
  })

  test.for(['annual', 'monthly'] as const)(
    'a Checkout paid while a second one, of the %s plan, closes it is recorded, and the second is closed too',
    async (plan, { web }) => {
      const { browser, userId, stripe } = await opened(web)
      const first = await sessionOf(await checkout(browser, 'monthly'))
      stripe.beforeCheckoutExpiry(first, () => pay(stripe, userId, first, 'sub_meanwhile'))

      const response = await checkout(browser, plan)

      expect(response.status).toBe(409)
      expect(await storedSubscriptions(web, userId)).toEqual([
        { subscription: 'sub_meanwhile', status: 'active' },
      ])
      expect(pay(stripe, userId, 'cs_test_fake_2', 'sub_second')).toBe(false)
    },
  )

  test('the late events of a Checkout recorded that way still land, a cancellation from before the second press included', async ({
    web,
    clock,
  }) => {
    const { api, browser, userId, stripe } = await opened(web, clock)
    const ago = (seconds: number) => new Date(clock.now().getTime() - seconds * 1000)
    const [paidAt, canceledAt] = [ago(60), ago(30)]
    const paid = await sessionOf(await checkout(browser, 'monthly'))
    pay(stripe, userId, paid, 'sub_paid', paidAt)
    expect((await checkout(browser, 'monthly')).status).toBe(409)
    const active = [{ subscription: 'sub_paid', status: 'active' }]
    expect(await storedSubscriptions(web, userId)).toEqual(active)
    const fields = { userId, subscription: 'sub_paid', customer: 'cus_sub_paid' }

    await deliverStripeEvent(api, subscriptionCreatedEvent({ ...fields, created: paidAt }))
    await deliverStripeEvent(
      api,
      subscriptionCheckoutEvent({ ...fields, id: paid, created: paidAt }),
    )
    expect(await storedSubscriptions(web, userId)).toEqual(active)
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({ ...fields, endedAt: canceledAt, created: canceledAt }),
    )

    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_paid', status: 'canceled' },
    ])
    expect(api.reporter.reports).toEqual([])
  })

  test('a paid Checkout whose subscription has ended does not stop the user from subscribing again', async ({
    web,
  }) => {
    const { api, browser, userId, stripe } = await opened(web)
    const paid = await sessionOf(await checkout(browser, 'monthly'))
    const endedAt = new Date()
    stripe.addSubscription({
      id: 'sub_ended',
      customer: 'cus_sub_ended',
      status: 'canceled',
      periodStart: endedAt,
      periodEnd: endedAt,
      endedAt,
      amountPaid: 700,
      metadata: { stillstats_user_id: userId },
      price: testBilling.prices.monthly,
    })
    stripe.completeCheckout(paid, 'sub_ended')
    const fields = { userId, subscription: 'sub_ended', customer: 'cus_sub_ended' }
    await deliverStripeEvent(api, subscriptionCreatedEvent(fields))
    await deliverStripeEvent(api, subscriptionDeletedEvent({ ...fields, endedAt }))

    const again = await sessionOf(await checkout(browser, 'monthly'))

    expect(again).not.toBe(paid)
    expect(pay(stripe, userId, again, 'sub_again')).toBe(true)
  })

  test('a Checkout paid days ago whose events never landed is recorded and refused with already_subscribed', async ({
    web,
    clock,
  }) => {
    const { browser, userId, stripe } = await opened(web, clock)
    clock.set(new Date())
    stripe.setNow(clock.now())
    const paid = await sessionOf(await checkout(browser, 'monthly'))
    pay(stripe, userId, paid, 'sub_paid', clock.now())
    clock.advance(72 * 60 * 60 * 1000)
    stripe.setNow(clock.now())

    const response = await checkout(browser, 'monthly')

    expect(response.status).toBe(409)
    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_paid', status: 'active' },
    ])
    expect(pay(stripe, userId, 'cs_test_fake_2', 'sub_second')).toBe(false)
  })

  async function olderLiveBesideEnded(
    web: WebDatabase,
    clock: { now: () => Date; set: (date: Date) => void; advance: (ms: number) => void },
    nowMs: number,
  ) {
    const day = 24 * 60 * 60 * 1000
    clock.set(new Date(nowMs))
    const context = await opened(web, clock)
    const { api, userId, stripe } = context
    stripe.setNow(clock.now())
    const bCreated = new Date(nowMs - 10 * day)
    const cCreated = new Date(nowMs - 10 * day + 60_000)
    const bEnded = new Date(nowMs - 1 * day)
    const periodEnd = new Date(nowMs + 20 * day)
    const metadata = { stillstats_user_id: userId }
    stripe.addSubscription({
      id: 'sub_b',
      customer: 'cus_older_live',
      status: 'canceled',
      periodStart: bCreated,
      periodEnd,
      canceledAt: bEnded,
      endedAt: bEnded,
      amountPaid: 700,
      metadata,
      price: testBilling.prices.monthly,
    })
    stripe.addSubscription({
      id: 'sub_c',
      customer: 'cus_older_live',
      periodStart: cCreated,
      periodEnd,
      amountPaid: 700,
      metadata,
      price: testBilling.prices.monthly,
    })
    const customer = 'cus_older_live'
    await deliverStripeEvent(
      api,
      subscriptionCreatedEvent({
        userId,
        subscription: 'sub_b',
        customer,
        periodEnd,
        created: bCreated,
      }),
    )
    await deliverStripeEvent(
      api,
      subscriptionCreatedEvent({
        userId,
        subscription: 'sub_c',
        customer,
        periodEnd,
        created: cCreated,
      }),
    )
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({
        userId,
        subscription: 'sub_b',
        customer,
        periodEnd,
        endedAt: bEnded,
        created: bEnded,
      }),
    )
    clock.advance(2 * 60 * 1000)
    stripe.setNow(clock.now())
    return context
  }

  test('a live paid subscription older than the stored ended one is recorded and refused with already_subscribed', async ({
    web,
    clock,
  }) => {
    const { browser, userId, stripe } = await olderLiveBesideEnded(
      web,
      clock,
      Math.floor(Date.now() / 1000) * 1000,
    )

    const response = await checkout(browser, 'monthly')

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'already_subscribed' } satisfies RefusalAnswer)
    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_c', status: 'active' },
    ])
    expect(await entitlementsOf(browser)).toMatchObject({
      canSubscribe: false,
      canManage: true,
      blocks: 1,
    })
    expect(pay(stripe, userId, 'cs_test_fake_1', 'sub_second')).toBe(false)
  })

  const day = 86_400_000

  /**
   * A user whose earlier subscription ended and whose channel's history is purged already, with a
   * later subscription, `sub_unpaid`, that Stripe made 60 days ago and holds unpaid since
   * `unpaidAt`, and none of whose events landed.
   */
  async function unrecordedUnpaid(web: WebDatabase, worker: WorkerDatabase) {
    const unpaidAt = new Date(Math.floor(Date.now() / 1000) * 1000)
    const started = new Date(unpaidAt.getTime() - 60 * day)
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    const userId = await userIdOf(web, owner.email)
    const stripe = fakeStripeOf(api)
    const earlier = { userId, subscription: 'sub_earlier' }
    const endedAt = new Date(started.getTime() - 30 * day)
    await deliverStripeEvent(api, subscriptionCheckoutEvent({ ...earlier, created: endedAt }))
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({ ...earlier, endedAt, created: endedAt }),
    )
    await worker.forChannel(channelId, (scope) => clearPurgeDate(scope, channelId))
    stripe.setNow(started)
    stripe.addSubscription({
      id: 'sub_unpaid',
      customer: 'cus_test_stillstats',
      status: 'unpaid',
      periodStart: started,
      periodEnd: unpaidAt,
      amountPaid: 700,
      metadata: { stillstats_user_id: userId },
      itemId: 'si_sub_unpaid',
      price: testBilling.prices.monthly,
    })
    stripe.setNow(unpaidAt)
    const purgeDateNow = async () => (await entitlementsOf(browser)).channels[0]?.purgeDate
    return { api, browser, userId, stripe, started, unpaidAt, purgeDateNow }
  }

  test("an unpaid subscription none of whose events landed is recorded with no purge date, and Stripe's own event of it then gives 30 days from that event", async ({
    web,
    worker,
  }) => {
    const { api, browser, userId, unpaidAt, purgeDateNow } = await unrecordedUnpaid(web, worker)

    expect((await checkout(browser, 'monthly')).status).toBe(409)
    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_unpaid', status: 'unpaid' },
    ])
    expect(await purgeDateNow()).toBeNull()
    const event = { userId, subscription: 'sub_unpaid', status: 'unpaid', periodEnd: unpaidAt }
    await deliverStripeEvent(api, subscriptionUpdatedEvent({ ...event, created: unpaidAt }))

    expect(await purgeDateNow()).toBe(new Date(unpaidAt.getTime() + 30 * day).toISOString())
  })

  test('an unpaid subscription whose first payment lands during the press gets a purge date 30 days from the press, not from the day it started', async ({
    web,
    worker,
  }) => {
    const context = await unrecordedUnpaid(web, worker)
    const { api, browser, userId, stripe, started, unpaidAt, purgeDateNow } = context
    const paid = { userId, subscription: 'sub_unpaid', created: started }
    stripe.beforeCheckoutList(() => deliverStripeEvent(api, subscriptionCheckoutEvent(paid)))

    expect((await checkout(browser, 'monthly')).status).toBe(409)

    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_unpaid', status: 'unpaid' },
    ])
    const purgeDate = Date.parse((await purgeDateNow()) ?? '')
    expect(purgeDate).toBeGreaterThanOrEqual(unpaidAt.getTime() + 30 * day)
    expect(purgeDate).toBeLessThanOrEqual(Date.now() + 30 * day)
  })

  test('a live subscription recorded over a newer ended one is still ended by a cancellation in the same second as the press', async ({
    web,
    clock,
  }) => {
    const { api, browser, userId, stripe } = await olderLiveBesideEnded(
      web,
      clock,
      Math.floor(Date.now() / 1000) * 1000 + 500,
    )
    const pressedAt = clock.now()
    stripe.beforeCheckoutList(() => {
      clock.advance(2_000)
    })

    const response = await checkout(browser, 'monthly')

    expect(response.status).toBe(409)
    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_c', status: 'active' },
    ])

    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({
        userId,
        subscription: 'sub_c',
        customer: 'cus_older_live',
        endedAt: pressedAt,
        created: pressedAt,
      }),
    )

    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_c', status: 'canceled' },
    ])
    expect(await entitlementsOf(browser)).toMatchObject({
      canSubscribe: true,
      canManage: false,
      blocks: 0,
    })
  })

  test('a Checkout whose card was declined does not stop the user from starting over', async ({
    web,
    clock,
  }) => {
    const { browser, userId, stripe } = await opened(web, clock)
    clock.set(new Date())
    stripe.setNow(clock.now())
    const declined = await sessionOf(await checkout(browser, 'monthly'))
    // docs.stripe.com/billing/subscriptions/overview, read 2026-12-27: an open session can hold an
    // incomplete subscription, which ends when the session is expired.
    stripe.addSubscription({
      id: 'sub_declined',
      customer: 'cus_sub_declined',
      status: 'incomplete',
      invoicePaid: false,
      periodStart: clock.now(),
      periodEnd: clock.now(),
      amountPaid: 700,
      metadata: { stillstats_user_id: userId },
      price: testBilling.prices.monthly,
    })
    clock.advance(2 * 60 * 1000)
    stripe.setNow(clock.now())

    const again = await sessionOf(await checkout(browser, 'monthly'))

    expect(await storedSubscriptions(web, userId)).toEqual([])
    expect(pay(stripe, userId, declined, 'sub_declined')).toBe(false)
    expect(pay(stripe, userId, again, 'sub_again')).toBe(true)
  })

  test("a user's subscription that ended days ago, and another user's live one, do not stop the user from subscribing", async ({
    web,
    clock,
  }) => {
    const { browser, userId, stripe } = await opened(web, clock)
    clock.set(new Date())
    stripe.setNow(clock.now())
    const endedAt = clock.now()
    for (const { id, user, ended } of [
      { id: 'sub_ended', user: userId, ended: { status: 'canceled', endedAt } as const },
      { id: 'sub_other', user: 'another-user', ended: {} },
    ]) {
      stripe.addSubscription({
        id,
        customer: `cus_${id}`,
        periodStart: endedAt,
        periodEnd: endedAt,
        amountPaid: 700,
        metadata: { stillstats_user_id: user },
        price: testBilling.prices.monthly,
        ...ended,
      })
    }
    clock.advance(72 * 60 * 60 * 1000)
    stripe.setNow(clock.now())

    const answered = await sessionOf(await checkout(browser, 'monthly'))

    expect(pay(stripe, userId, answered, 'sub_again')).toBe(true)
  })

  test('an open Checkout Stripe will not close gives the user no second one', async ({ web }) => {
    const { browser, stripe } = await opened(web)
    await sessionOf(await checkout(browser, 'monthly'))
    stripe.failCheckoutExpiries(500)

    const response = await checkout(browser, 'annual')

    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('/c/pay/')
  })

  test("a Checkout Stripe neither closes nor reads gives no second one and reports the refused close, and a payment's events still land", async ({
    web,
  }) => {
    const { api, browser, userId, stripe } = await opened(web)
    const first = await sessionOf(await checkout(browser, 'monthly'))
    stripe.failCheckoutExpiries(500)
    stripe.failCheckoutReads(503)

    const response = await checkout(browser, 'annual')

    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('/c/pay/')
    expect(api.reporter.reports.map(({ error }) => error)).toMatchObject([{ statusCode: 500 }])
    expect(pay(stripe, userId, first, 'sub_paid')).toBe(true)
    await deliverStripeEvent(
      api,
      subscriptionCreatedEvent({ userId, subscription: 'sub_paid', customer: 'cus_sub_paid' }),
    )
    expect(await storedSubscriptions(web, userId)).toEqual([
      { subscription: 'sub_paid', status: 'active' },
    ])
  })

  test('a Checkout at a price no longer sold is closed, not answered again', async ({ web }) => {
    const { browser, userId, stripe } = await opened(web)
    const earlier = await fetch(`${stripe.origin}/v1/checkout/sessions`, {
      method: 'POST',
      body: new URLSearchParams({
        mode: 'subscription',
        'metadata[stillstats_user_id]': userId,
        'metadata[plan]': 'monthly',
        'metadata[price]': 'price_no_longer_sold',
      }),
    })
    const { id } = (await earlier.json()) as { id: string }

    const answered = await sessionOf(await checkout(browser, 'monthly'))

    expect(answered).not.toBe(id)
    expect(pay(stripe, userId, id, 'sub_earlier')).toBe(false)
  })

  test('a Checkout about to expire is closed, not answered again', async ({ web, clock }) => {
    const { browser, userId, stripe } = await opened(web, clock)
    const hours = (count: number) => new Date(clock.now().getTime() + count * 60 * 60 * 1000)
    const [soon, later] = [hours(-23.5), clock.now()]
    stripe.setNow(soon)
    const first = await sessionOf(await checkout(browser, 'monthly'))
    stripe.setNow(later)

    expect(await sessionOf(await checkout(browser, 'monthly'))).not.toBe(first)
    expect(pay(stripe, userId, first, 'sub_first')).toBe(false)
  })
})

// The channel's Checkout route of the release before blocks, kept for a tab opened before the
// deploy: its tests keep their names, and open the user's Checkout.
describe('seam 1: the owner starts a Pro Checkout', () => {
  test("the owner of a free channel is sent to the user's Checkout, as the user route opens it", async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    const userId = await userIdOf(web, owner.email)

    const response = await channelCheckout(browser, channelId, 'monthly')

    expect(response.status).toBe(200)
    const [session] = fakeStripeOf(api).checkoutSessions.map((body) => Object.fromEntries(body))
    expect(session).toMatchObject({
      'line_items[0][quantity]': '1',
      'metadata[stillstats_user_id]': userId,
    })
  })

  test('a member who does not own the channel is refused with not_owner, and no Checkout opens', async ({
    web,
    worker,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { channelId } = await ownedChannel(api)
    const browser = await signIn(api, member)
    await addMember(web, worker, channelId, member.email)

    const response = await channelCheckout(browser, channelId, 'monthly')

    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ refusal: 'not_owner' } satisfies RefusalAnswer)
    expect(fakeStripeOf(api).checkoutSessions).toEqual([])
  })

  test('a signed-in user who holds no membership to the channel is refused with not_connected', async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { channelId } = await ownedChannel(api)
    const browser = await signIn(api, member)

    const response = await channelCheckout(browser, channelId, 'monthly')

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ refusal: 'not_connected' } satisfies RefusalAnswer)
    expect(fakeStripeOf(api).checkoutSessions).toEqual([])
  })

  test('a signed-out visitor is refused with 401, and no Checkout opens', async ({ web }) => {
    const api = await startApi(web, { billing: testBilling })
    const { channelId } = await ownedChannel(api)

    const response = await channelCheckout(new Browser(api.origin), channelId, 'monthly')

    expect(response.status).toBe(401)
    expect(fakeStripeOf(api).checkoutSessions).toEqual([])
  })

  test('with Pro unset, the Checkout route answers 404 as an unknown route does', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await ownedChannel(api)

    const response = await channelCheckout(browser, channelId, 'monthly')

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'not_found' })
  })

  test('a paid channel is refused with already_subscribed, so its owner is not charged twice', async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    await deliverStripeEvent(api, subscriptionCheckoutEvent({ channelId }))

    const response = await channelCheckout(browser, channelId, 'monthly')

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'already_subscribed' } satisfies RefusalAnswer)
  })
})

const freeAnswer = { blocks: 0, grants: [], slotsInUse: 0 }

describe("seam 1: what the web app reads of the user's Pro and each channel", () => {
  test('the owner of a free channel may subscribe, and a member who does not own it may not', async ({
    web,
    worker,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    const memberBrowser = await signIn(api, member)
    await addMember(web, worker, channelId, member.email)
    const free = {
      channelId,
      tier: 'free',
      purgeDate: null,
      canManage: false,
      leavesAt: null,
    } as const

    expect(await entitlementsOf(browser)).toEqual({
      paidTierOffered: true,
      canSubscribe: true,
      canManage: false,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: null,
      ...freeAnswer,
      channels: [{ ...free, owner: true, picked: false, canSubscribe: true }],
    })
    expect(await entitlementsOf(memberBrowser)).toEqual({
      paidTierOffered: true,
      canSubscribe: false,
      canManage: false,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: null,
      ...freeAnswer,
      channels: [{ ...free, owner: false, picked: false, canSubscribe: false }],
    })
  })

  test('a paid channel reads as paid and picked, the user may not subscribe again and may manage and add a block, with one block and one slot in use', async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    await deliverStripeEvent(api, subscriptionCheckoutEvent({ channelId }))

    expect(await entitlementsOf(browser)).toEqual({
      paidTierOffered: true,
      canSubscribe: false,
      canManage: true,
      canAddBlock: true,
      canRemoveBlock: false,
      removal: null,
      blocks: 1,
      grants: [],
      slotsInUse: 1,
      channels: [
        {
          channelId,
          tier: 'paid',
          owner: true,
          picked: true,
          purgeDate: null,
          canSubscribe: false,
          canManage: true,
          leavesAt: null,
        },
      ],
    })
  })

  test('the owner of an ended channel may subscribe again, and reads its purge date', async ({
    web,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, channelId } = await ownedChannel(api)
    await deliverStripeEvent(api, subscriptionCheckoutEvent({ channelId }))
    const endedAt = new Date()
    await deliverStripeEvent(api, subscriptionDeletedEvent({ channelId, endedAt }))
    const purgeDate = new Date(
      Math.floor(endedAt.getTime() / 1000) * 1000 + 30 * 24 * 60 * 60 * 1000,
    )

    expect(await entitlementsOf(browser)).toEqual({
      paidTierOffered: true,
      canSubscribe: true,
      canManage: false,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: null,
      ...freeAnswer,
      channels: [
        {
          channelId,
          tier: 'free',
          owner: true,
          picked: true,
          purgeDate: purgeDate.toISOString(),
          canSubscribe: true,
          canManage: false,
          leavesAt: null,
        },
      ],
    })
  })

  test('with Pro unset, it is not offered and no one may subscribe', async ({ web }) => {
    const api = await startApi(web)
    const { browser, channelId } = await ownedChannel(api)

    expect(await entitlementsOf(browser)).toEqual({
      paidTierOffered: false,
      canSubscribe: false,
      canManage: false,
      canAddBlock: false,
      canRemoveBlock: false,
      removal: null,
      ...freeAnswer,
      channels: [
        {
          channelId,
          tier: 'free',
          owner: true,
          picked: false,
          purgeDate: null,
          canSubscribe: false,
          canManage: false,
          leavesAt: null,
        },
      ],
    })
  })
})
