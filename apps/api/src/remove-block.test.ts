// Limits: the removal runs on the fake Stripe server, which holds a schedule's phases and moves to
// the next one only when a test tells it, and checks none of Stripe's rules for a schedule. These
// tests show what the API asks Stripe for and what it records when the phase transition's event
// arrives, not that Managed Payments accepts the schedule, bills the lower quantity at renewal
// with no proration, or sends that event: the spike (stillstats#18) showed the renewal invoice in
// the sandbox, and the walk of Pro on production (stillstats#26) covers the rest. They run in one
// test transaction, so they cannot show two deliveries landing at once on two connections.
import type {
  BlockPreviewAnswer,
  BlockRemovalPreviewAnswer,
  EntitlementsAnswer,
  RefusalAnswer,
} from '@creator-analytics/api-types'
import { memberships, type WebDatabase } from '@creator-analytics/database'
import { type TestClock, test } from '@creator-analytics/database/testing'
import type { FakeScheduleRequest, FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import {
  connectEachItsOwnMinute,
  entitlementsOf,
  seedChannel,
  signIn,
  userIdOf,
} from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import {
  deliverStripeEvent,
  fakeStripeOf,
  inFrontOfStripe,
  scheduleReleasedEvent,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  subscriptionDeletedEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../test/stripe.ts'

const owner = { sub: '977729', email: 'removal-owner@example.com', name: 'A Removing Owner' }
const member = { sub: '978729', email: 'removal-member@example.com', name: 'A Removal Member' }

const keptPrice = 'price_test_removal_kept'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')
// One calendar month on, as the schedule's phase of one month runs.
const nextPeriodEnd = new Date('2027-01-17T12:00:00.000Z')
const purgeDate = new Date(periodEnd.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()

/**
 * The owner's `count` channels, connected in order, on a subscription of `blocks` blocks at the
 * kept price, as the Checkout and the subscription's update record it and Stripe holds it. Every
 * channel is picked while the slots hold it.
 */
async function subscribedOwner(
  web: WebDatabase,
  clock: TestClock,
  api: StartedApi,
  { count = 6, blocks = 2, cancelling = false } = {},
) {
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, count, (n) =>
    seedChannel(api, browser, `UC-rm-${n}`),
  )
  const userId = await userIdOf(web, owner.email)
  const stripe = fakeStripeOf(api)
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, {
    userId,
    price: keptPrice,
    periodEnd,
    quantity: blocks,
    cancelAtPeriodEnd: cancelling,
  })
  expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
  const updated = await deliverStripeEvent(
    api,
    subscriptionUpdatedEvent({
      userId,
      quantity: blocks,
      price: keptPrice,
      periodEnd,
      cancelAtPeriodEnd: cancelling,
    }),
  )
  expect(updated.status).toBe(200)
  return { browser, userId, owned, stripe }
}

function preview(browser: Browser): Promise<Response> {
  return browser.fetch('/api/me/block-removal')
}

function confirm(browser: Browser, body: unknown): Promise<Response> {
  return browser.postJson('/api/me/block-removal', body)
}

function keep(browser: Browser): Promise<Response> {
  return browser.fetch('/api/me/block-removal', { method: 'DELETE' })
}

function channelOf(answer: EntitlementsAnswer, id: string) {
  const channel = answer.channels.find(({ channelId }) => channelId === id)
  if (!channel) throw new Error(`The answer holds no channel ${id}`)
  return channel
}

function tiersOf(answer: EntitlementsAnswer, ids: string[]) {
  return ids.map((id) => channelOf(answer, id).tier)
}

/** The schedule requests Stripe received, as each action, schedule and form body. */
function scheduleCallsOf(stripe: FakeStripe) {
  return stripe.scheduleRequests.map(({ action, schedule, params, idempotencyKey }) => ({
    action,
    schedule,
    params: Object.fromEntries(params),
    idempotencyKey,
  }))
}

/** Stripe's event of the phase transition at `blocks` blocks, the schedule still attached. */
function cutEvent(userId: string, schedule: string | null, blocks = 1) {
  return subscriptionUpdatedEvent({
    userId,
    quantity: blocks,
    price: keptPrice,
    periodEnd: nextPeriodEnd,
    schedule,
  })
}

/**
 * The test's database, with a control that runs `interpose` before the first user scope opened
 * after Stripe accepts a schedule request of `action`: the record that follows Stripe's answer.
 * An `interpose` that throws fails that record, as a lost connection or a restart between Stripe's
 * answer and the record would; the scope then never opens.
 */
function interposedDatabase(web: WebDatabase) {
  let armed: {
    stripe: FakeStripe
    action: FakeScheduleRequest['action']
    from: number
    interpose: () => Promise<void>
  } | null = null
  const database: WebDatabase = {
    async asUser(userId, work) {
      const due = armed
      if (
        due?.stripe.scheduleRequests.slice(due.from).some(({ action }) => action === due.action)
      ) {
        armed = null
        await due.interpose()
      }
      return web.asUser(userId, work)
    },
    asAnonymous: (work) => web.asAnonymous(work),
    asAdmin: (userId, work) => web.asAdmin(userId, work),
  }
  return {
    database,
    beforeRecordAfter(
      stripe: FakeStripe,
      action: FakeScheduleRequest['action'],
      interpose: () => Promise<void>,
    ) {
      armed = { stripe, action, from: stripe.scheduleRequests.length, interpose }
    },
  }
}

async function lostRecord(): Promise<void> {
  throw new Error('The test lost the record after Stripe answered')
}

/** What the API reported: each report's message, the schedule it names, and its error's message. */
function reportsOf(api: StartedApi) {
  return api.reporter.reports.map(({ message, context, error }) => ({
    message,
    ...(context?.schedule !== undefined && { schedule: context.schedule }),
    error: error instanceof Error ? error.message : error,
  }))
}

/** The removal's schedule, the one Stripe holds attached to the subscription. */
function scheduleOf(stripe: FakeStripe): string {
  const created = stripe.scheduleRequests.find(({ action }) => action === 'create')
  const update = stripe.scheduleRequests.find(({ action }) => action === 'update')
  const id = update?.schedule ?? created?.schedule
  if (!id) throw new Error('Stripe holds no schedule')
  return id
}

describe('seam 1: the owner previews one block less (stillstats#23)', () => {
  test('the preview answers one block less, the period end read from Stripe, and the two channels the slots left cannot hold, the newest picks first', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)

    const response = await preview(browser)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      blocks: 1,
      periodEnd: periodEnd.toISOString(),
      leave: 2,
      channels: [...owned].reverse(),
    } satisfies BlockRemovalPreviewAnswer)
    expect(stripe.scheduleRequests).toEqual([])
  })

  test('a removal whose remaining slots hold every Pro channel answers leave 0, and the confirm needs no choice', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser } = await subscribedOwner(web, clock, api, { count: 3 })

    const previewed = (await (await preview(browser)).json()) as BlockRemovalPreviewAnswer
    const confirmed = await confirm(browser, { blocks: 1, leaving: [] })

    expect(previewed.leave).toBe(0)
    expect(confirmed.status).toBe(200)
  })
})

describe('seam 1: the owner removes a block at the period end (stillstats#23)', () => {
  test('the confirm makes a schedule from the subscription, then sets phase 0 at 2 blocks and phase 1 at 1 with no proration, each under its own key, and updates no subscription and makes no invoice', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(200)
    const schedule = scheduleOf(stripe)
    const periodStart = periodEnd.getTime() / 1000 - 30 * 24 * 60 * 60
    expect(scheduleCallsOf(stripe)).toEqual([
      {
        action: 'create',
        schedule: null,
        params: { from_subscription: 'sub_test_stillstats' },
        idempotencyKey: expect.stringMatching(/^remove-block-[0-9a-f-]{36}$/),
      },
      {
        action: 'update',
        schedule,
        params: {
          'metadata[stillstats_block_removal]': 'true',
          end_behavior: 'release',
          proration_behavior: 'none',
          'phases[0][start_date]': String(periodStart),
          'phases[0][end_date]': String(periodEnd.getTime() / 1000),
          'phases[0][items][0][price]': keptPrice,
          'phases[0][items][0][quantity]': '2',
          'phases[1][items][0][price]': keptPrice,
          'phases[1][items][0][quantity]': '1',
          'phases[1][duration][interval]': 'month',
          'phases[1][proration_behavior]': 'none',
        },
        idempotencyKey: expect.stringMatching(/^remove-block-phases-[0-9a-f-]{36}$/),
      },
    ])
    const [create, update] = scheduleCallsOf(stripe)
    expect(update?.idempotencyKey).toBe(
      create?.idempotencyKey?.replace('remove-block-', 'remove-block-phases-'),
    )
    expect(stripe.subscriptionUpdates).toEqual([])
    expect(
      stripe.requests.filter(
        ({ method, path }) => method === 'POST' && path.startsWith('/v1/invoices'),
      ),
    ).toEqual([])
  })

  test.for([
    { trial: 'a trial that still runs', secondsLeft: 10, clockAhead: 15 },
    { trial: 'a trial that has ended', secondsLeft: -10, clockAhead: -15 },
  ])(
    "a removal passes the subscription's discounts, tax rates and $trial back to Stripe as far as they still count by Stripe's clock, and the phase of the cut keeps the discounts and tax rates (stillstats#48)",
    async ({ secondsLeft, clockAhead }, { web, clock }) => {
      const stripeNow = new Date(periodEnd.getTime() - 5 * 86_400_000)
      const now = new Date(stripeNow.getTime() + clockAhead * 1000)
      const api = await startApi(web, { billing: testBilling, clock: () => now })
      const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
      stripe.setNow(stripeNow)
      const reused = { coupon: null, discount: 'di_reused', promotion_code: null }
      const trialEnd = stripeNow.getTime() / 1000 + secondsLeft
      seedStripeSubscription(stripe, {
        userId,
        price: keptPrice,
        periodEnd,
        quantity: 2,
        phaseSettings: {
          phase: {
            discounts: [
              reused,
              { coupon: null, discount: null, promotion_code: 'promo_new' },
              { coupon: 'coupon_new', discount: null, promotion_code: null },
            ],
            default_tax_rates: [{ id: 'txr_phase', object: 'tax_rate' }],
            trial_end: trialEnd,
          },
          item: {
            discounts: [{ ...reused, discount: 'di_item' }],
            tax_rates: [{ id: 'txr_item', object: 'tax_rate' }],
          },
        },
      })

      const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

      expect(response.status).toBe(200)
      const update = scheduleCallsOf(stripe).find(({ action }) => action === 'update')
      const kept = (phase: number) => ({
        [`phases[${phase}][discounts][0][discount]`]: 'di_reused',
        [`phases[${phase}][discounts][1][promotion_code]`]: 'promo_new',
        [`phases[${phase}][discounts][2][coupon]`]: 'coupon_new',
        [`phases[${phase}][default_tax_rates][0]`]: 'txr_phase',
        [`phases[${phase}][items][0][discounts][0][discount]`]: 'di_item',
        [`phases[${phase}][items][0][tax_rates][0]`]: 'txr_item',
      })
      expect(
        Object.fromEntries(
          Object.entries(update?.params ?? {}).filter(([name]) =>
            /discounts|tax_rates|trial/.test(name),
          ),
        ),
      ).toEqual({
        ...kept(0),
        ...(secondsLeft > 0 && { 'phases[0][trial_end]': String(trialEnd) }),
        ...kept(1),
      })
    },
  )

  test.for([
    { release: 'its schedule is released', fails: false },
    { release: 'its schedule, whose release fails, is reported', fails: true },
  ])(
    'a block added in another tab as the removal reaches Stripe refuses the removal with blocks_changed: $release, and the added block stays',
    async ({ fails }, { web, clock }) => {
      let addMeanwhile: (() => Promise<unknown>) | null = null
      const api = await startApi(web, {
        billing: testBilling,
        stripeFront: inFrontOfStripe(async (req) => {
          if (req.method === 'POST' && req.url === '/v1/subscription_schedules') {
            await addMeanwhile?.()
          }
          return false
        }),
      })
      const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
      const previewed = await browser.fetch('/api/me/block-preview')
      const { blocks, prorationDate } = (await previewed.json()) as BlockPreviewAnswer
      const added = Promise.withResolvers<number>()
      addMeanwhile = async () =>
        added.resolve((await browser.postJson('/api/me/blocks', { blocks, prorationDate })).status)

      if (fails) stripe.failSchedules(500, 'release')
      const removed = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

      expect(await added.promise).toBe(200)
      expect(removed.status).toBe(409)
      expect(await removed.json()).toEqual({ refusal: 'blocks_changed' } satisfies RefusalAnswer)
      expect(scheduleCallsOf(stripe).map(({ action }) => action)).toEqual(
        fails ? ['create'] : ['create', 'release'],
      )
      expect(reportsOf(api)).toEqual(
        fails
          ? [
              {
                message: 'A block removal left its subscription schedule attached',
                schedule: expect.stringMatching(/^sub_sched/),
                error: 'The fake Stripe server failed this release',
              },
            ]
          : [],
      )
      expect(await entitlementsOf(browser)).toMatchObject({ blocks: 3, removal: null })
    },
  )

  test('a plan switched as the removal reaches Stripe refuses the removal with blocks_changed and releases its schedule', async ({
    web,
    clock,
  }) => {
    let switchMeanwhile: (() => void) | null = null
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe((req) => {
        if (req.method === 'POST' && req.url === '/v1/subscription_schedules') switchMeanwhile?.()
        return false
      }),
    })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    const annual = 'price_test_removal_annual'
    stripe.addPrice({ id: annual, unitAmount: 6000, interval: 'year' })
    switchMeanwhile = () =>
      seedStripeSubscription(stripe, { userId, price: annual, periodEnd, quantity: 2 })

    const removed = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(removed.status).toBe(409)
    expect(await removed.json()).toEqual({ refusal: 'blocks_changed' } satisfies RefusalAnswer)
    expect(scheduleCallsOf(stripe).map(({ action }) => action)).toEqual(['create', 'release'])
  })

  test('until the period end the blocks stay usable: every channel stays paid, the removal and the chosen channels show with their end date, and no add or second removal is offered', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned } = await subscribedOwner(web, clock, api)
    // Not the default choice, which is the two newest picks.
    const chosen = [owned[0] ?? '', owned[2] ?? '']

    const response = await confirm(browser, { blocks: 1, leaving: chosen })
    const answer = (await response.json()) as EntitlementsAnswer

    expect(answer).toEqual(await entitlementsOf(browser))
    expect(answer).toMatchObject({
      blocks: 2,
      removal: { blocks: 1, endsAt: periodEnd.toISOString() },
      canAddBlock: false,
      canRemoveBlock: false,
      canManage: true,
    })
    expect(tiersOf(answer, owned)).toEqual(owned.map(() => 'paid'))
    expect(owned.map((id) => channelOf(answer, id).leavesAt)).toEqual([
      periodEnd.toISOString(),
      null,
      periodEnd.toISOString(),
      null,
      null,
      null,
    ])
  })

  test('at the phase transition the chosen channels turn free and unpicked, with their purge date 30 days after the period end, the rest stay paid, and Stripe releases the finished schedule', async ({
    web,
    clock,
  }) => {
    // The scopes' clock is pinned to the test's dates, a day before the period end for the
    // removal and an hour after it for the cut, so the purge date still lies ahead whatever the
    // real date is (stillstats#539).
    clock.set(new Date(periodEnd.getTime() - 24 * 60 * 60 * 1000))
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    const chosen = [owned[0] ?? '', owned[2] ?? '']
    await confirm(browser, { blocks: 1, leaving: chosen })
    const schedule = scheduleOf(stripe)
    stripe.enterNextPhase(schedule)
    clock.set(new Date(periodEnd.getTime() + 60 * 60 * 1000))

    const delivered = await deliverStripeEvent(api, cutEvent(userId, schedule))
    const answer = await entitlementsOf(browser)

    expect(delivered.status).toBe(200)
    expect(answer).toMatchObject({ blocks: 1, removal: null, canAddBlock: true })
    expect(tiersOf(answer, owned)).toEqual(['free', 'paid', 'free', 'paid', 'paid', 'paid'])
    expect(chosen.map((id) => channelOf(answer, id))).toMatchObject([
      { picked: false, purgeDate, leavesAt: null },
      { picked: false, purgeDate, leavesAt: null },
    ])
    expect(scheduleCallsOf(stripe).at(-1)).toMatchObject({ action: 'release', schedule })

    const again = await deliverStripeEvent(api, cutEvent(userId, schedule))
    expect(again.status).toBe(200)
    expect(await entitlementsOf(browser)).toEqual(answer)
    expect(scheduleCallsOf(stripe).filter(({ action }) => action === 'release')).toHaveLength(1)
  })

  test('a channel picked while a removal is pending that the slots left cannot hold shows the date it loses Pro, and loses it at the cut', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    // Five Pro channels on 2 blocks: one must leave, and the oldest is chosen.
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api, {
      count: 5,
    })
    await confirm(browser, { blocks: 1, leaving: [owned[0]] })
    // A minute after the channels before it, as its own connect.
    clock.advance(60_000)
    const picked = await seedChannel(api, browser, 'UC-rm-6')
    const all = [...owned, picked]

    const pending = await entitlementsOf(browser)

    expect(channelOf(pending, picked)).toMatchObject({ tier: 'paid', picked: true })
    expect(all.map((id) => channelOf(pending, id).leavesAt)).toEqual([
      periodEnd.toISOString(),
      null,
      null,
      null,
      null,
      periodEnd.toISOString(),
    ])
    const schedule = scheduleOf(stripe)
    stripe.enterNextPhase(schedule)
    expect((await deliverStripeEvent(api, cutEvent(userId, schedule))).status).toBe(200)
    expect(tiersOf(await entitlementsOf(browser), all)).toEqual(
      all.map((id) => (channelOf(pending, id).leavesAt === null ? 'paid' : 'free')),
    )
  })

  test('a release that fails answers 500 with the cut recorded, and the redelivery releases the schedule', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })
    const schedule = scheduleOf(stripe)
    stripe.enterNextPhase(schedule)
    stripe.failSchedules(500, 'release')

    const failed = await deliverStripeEvent(api, cutEvent(userId, schedule))
    stripe.failSchedules(null)
    const redelivered = await deliverStripeEvent(api, cutEvent(userId, schedule))

    expect([failed.status, redelivered.status]).toEqual([500, 200])
    expect(scheduleCallsOf(stripe).at(-1)).toMatchObject({ action: 'release', schedule })
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual([
      'paid',
      'paid',
      'paid',
      'paid',
      'free',
      'free',
    ])
  })

  test('"Keep the block" releases the schedule and clears the removal and its channels, and a renewal at 2 blocks afterwards changes nothing', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })
    const schedule = scheduleOf(stripe)

    const response = await keep(browser)
    const answer = (await response.json()) as EntitlementsAnswer
    const renewed = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd: nextPeriodEnd }),
    )

    expect(response.status).toBe(200)
    expect(scheduleCallsOf(stripe).at(-1)).toMatchObject({ action: 'release', schedule })
    expect(answer).toMatchObject({
      blocks: 2,
      removal: null,
      canAddBlock: true,
      canRemoveBlock: true,
    })
    expect(answer.channels.every(({ leavesAt }) => leavesAt === null)).toBe(true)
    expect(renewed.status).toBe(200)
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual(owned.map(() => 'paid'))
  })

  test('a "Keep the block" whose record was lost after Stripe released the schedule is retried: the retry releases nothing and clears the removal and its channels', async ({
    web,
    clock,
  }) => {
    const interposed = interposedDatabase(web)
    const api = await startApi(interposed.database, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })
    // A day before the period end, so the release falls before the cut's phase.
    stripe.setNow(new Date(periodEnd.getTime() - 24 * 60 * 60 * 1000))
    interposed.beforeRecordAfter(stripe, 'release', lostRecord)

    const lost = await keep(browser)
    const retried = await keep(browser)

    expect([lost.status, retried.status]).toEqual([500, 200])
    expect(scheduleCallsOf(stripe).filter(({ action }) => action === 'release')).toHaveLength(1)
    const answer = (await retried.json()) as EntitlementsAnswer
    expect(answer).toMatchObject({
      blocks: 2,
      removal: null,
      canAddBlock: true,
      canRemoveBlock: true,
    })
    expect(answer.channels.every(({ leavesAt }) => leavesAt === null)).toBe(true)
  })

  test('a "Keep the block" that released the schedule after the period end but before Stripe made the cut, and whose record was lost, clears the removal when it is retried (stillstats#65)', async ({
    web,
    clock,
  }) => {
    const interposed = interposedDatabase(web)
    const api = await startApi(interposed.database, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })
    stripe.setNow(new Date(periodEnd.getTime() + 5_000))
    interposed.beforeRecordAfter(stripe, 'release', lostRecord)

    const lost = await keep(browser)
    const retried = await keep(browser)

    expect([lost.status, retried.status]).toEqual([500, 200])
    expect(scheduleCallsOf(stripe).filter(({ action }) => action === 'release')).toHaveLength(1)
    const answer = (await retried.json()) as EntitlementsAnswer
    expect(answer).toMatchObject({ blocks: 2, removal: null, canRemoveBlock: true })
    expect(answer.channels.every(({ leavesAt }) => leavesAt === null)).toBe(true)
  })

  test.for([
    { ending: 'before the cut, are both kept', cut: false, status: 200 },
    { ending: 'after the cut, are both refused', cut: true, status: 409 },
  ])(
    'two "Keep the block" at once, the second released first $ending',
    async ({ cut, status }, { web, clock }) => {
      let keepMeanwhile: (() => Promise<void>) | null = null
      const api = await startApi(web, {
        billing: testBilling,
        stripeFront: inFrontOfStripe(async (req) => {
          const due = req.url?.endsWith('/release') ? keepMeanwhile : null
          if (due) keepMeanwhile = null
          await due?.()
          return false
        }),
      })
      const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
      await confirm(browser, { blocks: 1, leaving: [owned[0], owned[2]] })
      stripe.setNow(new Date(periodEnd.getTime() + 5_000))
      const second = Promise.withResolvers<Response>()
      keepMeanwhile = async () => {
        if (cut) {
          stripe.enterNextPhase(scheduleOf(stripe))
          await fetch(`${stripe.origin}/v1/subscription_schedules/${scheduleOf(stripe)}/release`, {
            method: 'POST',
          })
        }
        second.resolve(await keep(browser))
      }

      const first = await keep(browser)

      expect([first.status, (await second.promise).status]).toEqual([status, status])
      expect(reportsOf(api)).toEqual([])
      expect(scheduleCallsOf(stripe).filter(({ action }) => action === 'release')).toHaveLength(1)
      expect((await entitlementsOf(browser)).removal === null).toBe(!cut)
    },
  )

  test('"Keep the block" while Stripe fails the release and the read after it answers the failure of the release and keeps the removal', async ({
    web,
    clock,
  }) => {
    let failing = false
    let down = false
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe((req, res) => {
        down ||= failing && req.url?.endsWith('/release') === true
        if (!down) return false
        const message = `The test failed ${req.method}`
        res
          .writeHead(500, { 'content-type': 'application/json' })
          .end(JSON.stringify({ error: { type: 'api_error', message } }))
        return true
      }),
    })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })
    failing = true

    const response = await keep(browser)

    expect(response.status).toBe(500)
    expect(reportsOf(api)).toEqual([
      { message: 'The API failed a request', error: 'The test failed POST' },
    ])
    expect(scheduleCallsOf(stripe).map(({ action }) => action)).toEqual(['create', 'update'])
    expect((await entitlementsOf(browser)).removal).toMatchObject({ blocks: 1 })
  })

  test('"Keep the block" as Stripe makes the cut, between the read of the schedule and its release, is refused with block_ended, and the event then drops the chosen channels', async ({
    web,
    clock,
  }) => {
    let enterMeanwhile: (() => void) | null = null
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe((req) => {
        if (req.url?.endsWith('/release')) enterMeanwhile?.()
        return false
      }),
    })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[0], owned[2]] })
    stripe.setNow(new Date(periodEnd.getTime() + 5_000))
    enterMeanwhile = () => stripe.enterNextPhase(scheduleOf(stripe))

    const response = await keep(browser)
    await deliverStripeEvent(api, cutEvent(userId, null))

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'block_ended' } satisfies RefusalAnswer)
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual([
      'free',
      'paid',
      'free',
      'paid',
      'paid',
      'paid',
    ])
  })

  test('"Keep the block" after Stripe entered the cut but before its event is recorded is refused with block_ended and releases nothing, and the event then drops the chosen channels', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    const chosen = [owned[0] ?? '', owned[2] ?? '']
    await confirm(browser, { blocks: 1, leaving: chosen })
    const schedule = scheduleOf(stripe)
    stripe.enterNextPhase(schedule)

    const response = await keep(browser)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'block_ended' } satisfies RefusalAnswer)
    expect(scheduleCallsOf(stripe).filter(({ action }) => action === 'release')).toEqual([])
    expect((await entitlementsOf(browser)).removal).not.toBeNull()

    expect((await deliverStripeEvent(api, cutEvent(userId, schedule))).status).toBe(200)
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual([
      'free',
      'paid',
      'free',
      'paid',
      'paid',
      'paid',
    ])
  })

  test('"Keep the block" after Stripe entered the cut and a stale event released the schedule is refused with block_ended, and the cut\'s event then drops the chosen channels', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    const chosen = [owned[0] ?? '', owned[2] ?? '']
    await confirm(browser, { blocks: 1, leaving: chosen })
    const schedule = scheduleOf(stripe)
    stripe.enterNextPhase(schedule)
    stripe.setNow(new Date(periodEnd.getTime() + 60 * 60 * 1000))
    // Stripe's retry of an event sent before the removal was recorded: it records nothing, and
    // its schedule is released.
    const stale = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        quantity: 2,
        price: keptPrice,
        periodEnd,
        schedule,
        created: new Date(Date.now() - 60 * 60 * 1000),
      }),
    )
    expect(stale.status).toBe(200)
    expect(scheduleCallsOf(stripe).at(-1)).toMatchObject({ action: 'release', schedule })

    const response = await keep(browser)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'block_ended' } satisfies RefusalAnswer)
    expect((await entitlementsOf(browser)).removal).not.toBeNull()

    expect((await deliverStripeEvent(api, cutEvent(userId, null))).status).toBe(200)
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual([
      'free',
      'paid',
      'free',
      'paid',
      'paid',
      'paid',
    ])
  })

  test('a removal made again after "Keep the block" makes a new schedule under new keys', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })
    await keep(browser)

    const again = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(again.status).toBe(200)
    const creates = scheduleCallsOf(stripe).filter(({ action }) => action === 'create')
    expect(creates).toHaveLength(2)
    expect(new Set(creates.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(2)
    expect((await entitlementsOf(browser)).removal).toMatchObject({ blocks: 1 })
  })
})

/** Releases the schedule at Stripe, as an operator does in the dashboard, past Stillstats. */
async function releaseAtStripe(stripe: FakeStripe, schedule: string): Promise<void> {
  const response = await fetch(`${stripe.origin}/v1/subscription_schedules/${schedule}/release`, {
    method: 'POST',
    headers: { authorization: `Bearer ${testBilling.secretKey}` },
  })
  expect(response.status).toBe(200)
}

describe("seam 1: a removal whose schedule was released in Stripe's dashboard (stillstats#57)", () => {
  /** An owner whose removal is pending at 2 blocks, two chosen channels leaving. */
  async function pendingRemoval(web: WebDatabase, clock: TestClock) {
    const api = await startApi(web, { billing: testBilling })
    const subscribed = await subscribedOwner(web, clock, api)
    const chosen = [subscribed.owned[0] ?? '', subscribed.owned[2] ?? '']
    expect((await confirm(subscribed.browser, { blocks: 1, leaving: chosen })).status).toBe(200)
    return { api, ...subscribed, schedule: scheduleOf(subscribed.stripe) }
  }

  /** The subscription at 2 blocks as Stripe sends it once nothing is scheduled. */
  const unscheduled = (userId: string, created?: Date) =>
    subscriptionUpdatedEvent({
      userId,
      quantity: 2,
      price: keptPrice,
      periodEnd,
      schedule: null,
      ...(created && { created }),
    })

  const cleared = { blocks: 2, removal: null, canAddBlock: true, canRemoveBlock: true }

  test.for([
    {
      sent: 'its release',
      eventOf: (_: string, schedule: string) => scheduleReleasedEvent(schedule),
    },
    { sent: "the subscription's next event", eventOf: (userId: string) => unscheduled(userId) },
  ])(
    'is cleared by $sent, with its leaving channels, and a cut later drops the newest picks',
    async ({ eventOf }, { web, clock }) => {
      const { api, browser, userId, owned, stripe, schedule } = await pendingRemoval(web, clock)
      await releaseAtStripe(stripe, schedule)

      expect((await deliverStripeEvent(api, eventOf(userId, schedule))).status).toBe(200)

      const answer = await entitlementsOf(browser)
      expect(answer).toMatchObject(cleared)
      expect(owned.map((id) => channelOf(answer, id).leavesAt)).toEqual(owned.map(() => null))
      // The marks went with it: one block less now drops the two newest picks, not the two chosen.
      expect((await deliverStripeEvent(api, cutEvent(userId, null))).status).toBe(200)
      expect(tiersOf(await entitlementsOf(browser), owned)).toEqual([
        'paid',
        'paid',
        'paid',
        'paid',
        'free',
        'free',
      ])
    },
  )

  test('stays while its schedule is still set, whatever an event that carries none says', async ({
    web,
    clock,
  }) => {
    const { api, browser, userId } = await pendingRemoval(web, clock)
    const anHourAgo = new Date(Date.now() - 60 * 60 * 1000)

    // Sent before the removal was made, and delivered after it.
    const late = await deliverStripeEvent(api, unscheduled(userId, anHourAgo))
    const newer = await deliverStripeEvent(api, unscheduled(userId))

    expect([late.status, newer.status]).toEqual([200, 200])
    expect((await entitlementsOf(browser)).removal).toEqual({
      blocks: 1,
      endsAt: periodEnd.toISOString(),
    })
  })

  test("stays when the schedule was released after Stripe made the cut, so the cut's event drops the chosen channels", async ({
    web,
    clock,
  }) => {
    const { api, browser, userId, owned, stripe, schedule } = await pendingRemoval(web, clock)
    stripe.enterNextPhase(schedule)
    stripe.setNow(new Date(periodEnd.getTime() + 60 * 60 * 1000))
    await releaseAtStripe(stripe, schedule)

    expect((await deliverStripeEvent(api, scheduleReleasedEvent(schedule))).status).toBe(200)
    expect((await entitlementsOf(browser)).removal).not.toBeNull()

    expect((await deliverStripeEvent(api, cutEvent(userId, null))).status).toBe(200)
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual([
      'free',
      'paid',
      'free',
      'paid',
      'paid',
      'paid',
    ])
  })

  /**
   * An owner confirming a removal that is released at Stripe, and told of by the events `sent`
   * names, before it is recorded; `after` runs once they landed.
   */
  async function releasedBeforeRecord(
    web: WebDatabase,
    clock: TestClock,
    sent: ('release' | 'update')[],
    after: (stripe: FakeStripe) => void = () => {},
  ) {
    const { database, beforeRecordAfter } = interposedDatabase(web)
    const api = await startApi(database, { billing: testBilling })
    const subscribed = await subscribedOwner(web, clock, api)
    const { browser, userId, owned, stripe } = subscribed
    beforeRecordAfter(stripe, 'update', async () => {
      const schedule = scheduleOf(stripe)
      await releaseAtStripe(stripe, schedule)
      for (const each of sent) {
        const event = each === 'release' ? scheduleReleasedEvent(schedule) : unscheduled(userId)
        expect((await deliverStripeEvent(api, event)).status).toBe(200)
      }
      after(stripe)
    })
    const response = await confirm(browser, { blocks: 1, leaving: [owned[0], owned[2]] })
    return { api, ...subscribed, response }
  }

  test.for([
    { told: 'by its release, with Stripe unavailable since', sent: ['release'], fails: true },
    {
      told: 'by both events, with Stripe unavailable since',
      sent: ['release', 'update'],
      fails: true,
    },
    { told: "by the subscription's update alone", sent: ['update'], fails: false },
  ] as const)(
    'is never left pending when Stripe told of it before its record, $told, and the confirm is refused with no_removal',
    async ({ sent, fails }, { web, clock }) => {
      const { api, browser, owned, stripe, response } = await releasedBeforeRecord(
        web,
        clock,
        [...sent],
        (failing) => {
          if (fails) failing.failSchedules(500)
        },
      )

      expect(response.status).toBe(409)
      expect(await response.json()).toEqual({ refusal: 'no_removal' } satisfies RefusalAnswer)
      const answer = await entitlementsOf(browser)
      expect(answer).toMatchObject(cleared)
      expect(owned.map((id) => channelOf(answer, id).leavesAt)).toEqual(owned.map(() => null))
      expect(reportsOf(api)).toEqual([])
      stripe.failSchedules(null)
      expect((await browser.fetch('/api/me/block-preview')).status).toBe(200)
    },
  )

  test("is reported when no release was told and Stripe cannot say after its record, stays, and the subscription's next event clears it", async ({
    web,
    clock,
  }) => {
    const { api, browser, userId, stripe, response } = await releasedBeforeRecord(
      web,
      clock,
      ['update'],
      (failing) => failing.failSchedules(500),
    )

    expect(response.status).toBe(200)
    expect((await entitlementsOf(browser)).removal).toMatchObject({ blocks: 1 })
    expect(reportsOf(api)).toMatchObject([
      {
        message: 'A block removal could not be checked at Stripe after its record',
        schedule: scheduleOf(stripe),
      },
    ])

    stripe.failSchedules(null)
    expect((await deliverStripeEvent(api, unscheduled(userId))).status).toBe(200)
    expect(await entitlementsOf(browser)).toMatchObject(cleared)
  })

  test('is not left pending when its cut was recorded before it, and the confirm is refused with block_ended', async ({
    web,
    clock,
  }) => {
    const { database, beforeRecordAfter } = interposedDatabase(web)
    const api = await startApi(database, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    beforeRecordAfter(stripe, 'update', async () => {
      const schedule = scheduleOf(stripe)
      stripe.enterNextPhase(schedule)
      stripe.setNow(new Date(periodEnd.getTime() + 60 * 1000))
      expect((await deliverStripeEvent(api, cutEvent(userId, schedule))).status).toBe(200)
    })

    const response = await confirm(browser, { blocks: 1, leaving: [owned[0], owned[2]] })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'block_ended' } satisfies RefusalAnswer)
    const answer = await entitlementsOf(browser)
    expect(answer).toMatchObject({ blocks: 1, removal: null, canAddBlock: true })
    expect(owned.map((id) => channelOf(answer, id).leavesAt)).toEqual(owned.map(() => null))
  })

  test("stays after the cut at a price that bills neither monthly nor yearly, and the release's event answers 200", async ({
    web,
    clock,
  }) => {
    const { api, browser, userId, stripe, schedule } = await pendingRemoval(web, clock)
    stripe.enterNextPhase(schedule)
    stripe.setNow(new Date(periodEnd.getTime() + 60 * 60 * 1000))
    await releaseAtStripe(stripe, schedule)
    stripe.addPrice({ id: 'price_test_removal_weekly', unitAmount: 200, interval: 'week' })
    seedStripeSubscription(stripe, {
      userId,
      price: 'price_test_removal_weekly',
      periodEnd: nextPeriodEnd,
      quantity: 1,
    })

    expect((await deliverStripeEvent(api, scheduleReleasedEvent(schedule))).status).toBe(200)

    expect((await entitlementsOf(browser)).removal).toMatchObject({ blocks: 1 })
  })

  test("another product's released schedule on the same Stripe account answers 200, and Stripe is asked nothing", async ({
    web,
    clock,
  }) => {
    const { api, browser, stripe } = await pendingRemoval(web, clock)
    const asked = stripe.requests.length

    // One the fake Stripe server holds nothing of, as a restricted key may not read it.
    const event = scheduleReleasedEvent('sub_sched_test_another_product', { product: 'other' })
    expect((await deliverStripeEvent(api, event)).status).toBe(200)

    expect(stripe.requests.slice(asked)).toEqual([])
    expect((await entitlementsOf(browser)).removal).not.toBeNull()
  })

  test('a "Keep the block" that Stripe\'s event overtakes leaves alone a removal made since', async ({
    web,
    clock,
  }) => {
    const { database, beforeRecordAfter } = interposedDatabase(web)
    const api = await startApi(database, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    const leaving = [owned[0] ?? '', owned[2] ?? '']
    await confirm(browser, { blocks: 1, leaving })
    const kept = scheduleOf(stripe)
    // Between the release and its record: Stripe's event clears it, and another tab removes again.
    beforeRecordAfter(stripe, 'release', async () => {
      expect((await deliverStripeEvent(api, scheduleReleasedEvent(kept))).status).toBe(200)
      expect((await confirm(browser, { blocks: 1, leaving })).status).toBe(200)
    })

    expect((await keep(browser)).status).toBe(200)

    const answer = await entitlementsOf(browser)
    expect(answer.removal).toEqual({ blocks: 1, endsAt: periodEnd.toISOString() })
    expect(owned.filter((id) => channelOf(answer, id).leavesAt !== null)).toEqual(leaving)
  })

  test('answers 500 while Stripe cannot say, and the redelivery clears it', async ({
    web,
    clock,
  }) => {
    const { api, browser, userId, stripe, schedule } = await pendingRemoval(web, clock)
    await releaseAtStripe(stripe, schedule)
    stripe.failSchedules(500)
    const event = unscheduled(userId)

    expect((await deliverStripeEvent(api, event)).status).toBe(500)
    expect((await entitlementsOf(browser)).removal).not.toBeNull()

    stripe.failSchedules(null)
    expect((await deliverStripeEvent(api, event)).status).toBe(200)
    expect(await entitlementsOf(browser)).toMatchObject(cleared)
  })
})

describe('seam 1: the entitlements answer names the day a subscription ends (stillstats#57)', () => {
  const secondsFromNow = (seconds: number) => new Date(Date.now() + seconds * 1000)
  const cancelAt = new Date('2026-12-05T09:00:00.000Z')

  test.for([
    { set: 'cancel_at_period_end alone', cancelAtPeriodEnd: true, cancelAt: null, day: periodEnd },
    { set: 'a date in cancel_at', cancelAtPeriodEnd: false, cancelAt, day: cancelAt },
    { set: 'both', cancelAtPeriodEnd: true, cancelAt: periodEnd, day: periodEnd },
  ])(
    'with $set, until the owner renews it',
    async ({ day, cancelAt, cancelAtPeriodEnd }, { web, clock }) => {
      const api = await startApi(web, { billing: testBilling })
      const { browser, userId } = await subscribedOwner(web, clock, api)
      expect((await entitlementsOf(browser)).cancelsAt).toBeNull()
      const update = { userId, quantity: 2, price: keptPrice, periodEnd }
      const [cancelled, renewed] = [secondsFromNow(1), secondsFromNow(2)]

      await deliverStripeEvent(
        api,
        subscriptionUpdatedEvent({ ...update, cancelAtPeriodEnd, cancelAt, created: cancelled }),
      )
      expect(await entitlementsOf(browser)).toMatchObject({
        blocks: 2,
        cancelsAt: day.toISOString(),
      })

      await deliverStripeEvent(api, subscriptionUpdatedEvent({ ...update, created: renewed }))
      expect((await entitlementsOf(browser)).cancelsAt).toBeNull()
    },
  )

  /**
   * An owner with a cancellation and a renewal of the subscription in one second, as events, and
   * Stripe holding the subscription as `cancelling` says.
   */
  async function sameSecond(web: WebDatabase, clock: TestClock, cancelling: boolean) {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, stripe } = await subscribedOwner(web, clock, api)
    seedStripeSubscription(stripe, {
      userId,
      price: keptPrice,
      periodEnd,
      quantity: 2,
      cancelAtPeriodEnd: cancelling,
    })
    const update = { userId, quantity: 2, price: keptPrice, periodEnd, created: secondsFromNow(1) }
    return {
      browser,
      stripe,
      cancels: () =>
        deliverStripeEvent(api, subscriptionUpdatedEvent({ ...update, cancelAtPeriodEnd: true })),
      renews: () => deliverStripeEvent(api, subscriptionUpdatedEvent(update)),
      day: async () => (await entitlementsOf(browser)).cancelsAt,
    }
  }

  test.for([
    { holds: 'the cancellation', cancelling: true, day: periodEnd.toISOString() },
    { holds: 'the renewal', cancelling: false, day: null },
  ])(
    'as Stripe holds it, $holds, when both came in one second, in either order',
    async ({ cancelling, day }, { web, clock }) => {
      const events = await sameSecond(web, clock, cancelling)

      const answers = []
      for (const deliver of [events.cancels, events.renews, events.cancels]) {
        answers.push({ status: (await deliver()).status, day: await events.day() })
      }

      const settled = { status: 200, day }
      // The first of them is all Stillstats has heard, so it stands until the second.
      expect(answers).toEqual([{ status: 200, day: periodEnd.toISOString() }, settled, settled])
    },
  )

  test('as it was while Stripe cannot say which of the two holds, and the redelivery settles it', async ({
    web,
    clock,
  }) => {
    const { stripe, cancels, renews, day } = await sameSecond(web, clock, false)
    await cancels()

    stripe.failAll(500)
    expect((await renews()).status).toBe(500)
    expect(await day()).toBe(periodEnd.toISOString())

    stripe.failAll(null)
    expect((await renews()).status).toBe(200)
    expect(await day()).toBeNull()
  })
})

describe('seam 1: what a block removal refuses (stillstats#23)', () => {
  test('a subscription of one block is refused with last_block, Stripe is asked nothing, and the Customer Portal stays the way to cancel', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api, {
      count: 2,
      blocks: 1,
    })
    const asked = stripe.requests.length

    const previewed = await preview(browser)
    const confirmed = await confirm(browser, { blocks: 1, leaving: [owned[1]] })

    expect([previewed.status, confirmed.status]).toEqual([409, 409])
    expect(await previewed.json()).toEqual({ refusal: 'last_block' } satisfies RefusalAnswer)
    expect(await confirmed.json()).toEqual({ refusal: 'last_block' } satisfies RefusalAnswer)
    expect(stripe.requests.slice(asked)).toEqual([])
    expect(await entitlementsOf(browser)).toMatchObject({ canRemoveBlock: false, canManage: true })
  })

  test('a subscription set to cancel at the period end in the Customer Portal is refused with cancellation_pending, and no schedule is made', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api, {
      cancelling: true,
    })

    const previewed = await preview(browser)
    const confirmed = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect([previewed.status, confirmed.status]).toEqual([409, 409])
    expect(await previewed.json()).toEqual({
      refusal: 'cancellation_pending',
    } satisfies RefusalAnswer)
    expect(await confirmed.json()).toEqual({
      refusal: 'cancellation_pending',
    } satisfies RefusalAnswer)
    expect(stripe.scheduleRequests).toEqual([])
    expect((await entitlementsOf(browser)).removal).toBeNull()
  })

  test('a second removal while one is pending is refused with removal_pending', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    const previewed = await preview(browser)
    const again = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect([previewed.status, again.status]).toEqual([409, 409])
    expect(await again.json()).toEqual({ refusal: 'removal_pending' } satisfies RefusalAnswer)
    expect(scheduleCallsOf(stripe).filter(({ action }) => action === 'create')).toHaveLength(1)
  })

  test('a stale block count is refused with blocks_changed, and no schedule is made', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)

    const response = await confirm(browser, { blocks: 2, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'blocks_changed' } satisfies RefusalAnswer)
    expect(stripe.scheduleRequests).toEqual([])
    expect((await entitlementsOf(browser)).removal).toBeNull()
  })

  test.for([
    ['too few channels', (owned: string[]) => [owned[7], owned[6], owned[5]]],
    ['too many channels', (owned: string[]) => owned.slice(3, 8)],
    ['a free channel', (owned: string[]) => [owned[7], owned[6], owned[5], owned[8]]],
    [
      'a channel the user does not own',
      (owned: string[]) => [owned[7], owned[6], owned[5], '00000000-0000-4000-8000-000000000001'],
    ],
  ] as const)(
    'a choice of %s is refused with picks_changed, and no schedule is made',
    async ([, leavingOf], { web, clock }) => {
      const api = await startApi(web, { billing: testBilling })
      // Nine channels on 2 blocks: eight Pro, so 4 must leave, and a ninth free.
      const { browser, owned, stripe } = await subscribedOwner(web, clock, api, { count: 9 })
      const previewed = (await (await preview(browser)).json()) as BlockRemovalPreviewAnswer

      const response = await confirm(browser, { blocks: 1, leaving: leavingOf(owned) })

      expect(previewed.leave).toBe(4)
      expect(response.status).toBe(409)
      expect(await response.json()).toEqual({ refusal: 'picks_changed' } satisfies RefusalAnswer)
      expect(stripe.scheduleRequests).toEqual([])
    },
  )

  test('a member who holds no subscription is refused with not_subscribed, and Stripe is asked nothing', async ({
    web,
    worker,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { owned, stripe } = await subscribedOwner(web, clock, api)
    const memberBrowser = await signIn(api, member)
    const memberId = await userIdOf(web, member.email)
    await worker.forChannel(owned[0] ?? '', (scope) =>
      scope.sql
        .insert(memberships)
        .values({ channelId: owned[0] ?? '', userId: memberId, role: 'member' as 'owner' }),
    )
    const asked = stripe.requests.length

    const previewed = await preview(memberBrowser)
    const confirmed = await confirm(memberBrowser, { blocks: 1, leaving: [] })
    const kept = await keep(memberBrowser)

    expect([previewed.status, confirmed.status, kept.status]).toEqual([409, 409, 409])
    expect(await confirmed.json()).toEqual({ refusal: 'not_subscribed' } satisfies RefusalAnswer)
    expect(await kept.json()).toEqual({ refusal: 'no_removal' } satisfies RefusalAnswer)
    expect(stripe.requests.slice(asked)).toEqual([])
  })

  test.for([
    [{}],
    [{ blocks: 1 }],
    [{ blocks: 0, leaving: [] }],
    [{ blocks: 1, leaving: 'x' }],
    [{ blocks: 1, leaving: ['not-a-channel'] }],
    [null],
  ])('a body of %j is refused with invalid_removal', async ([body], { web, clock }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)

    const response = await confirm(browser, body)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_removal' })
    expect(stripe.scheduleRequests).toEqual([])
  })

  test('a channel named twice is refused with invalid_removal', async ({ web, clock }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned } = await subscribedOwner(web, clock, api)

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[5]] })

    expect(response.status).toBe(400)
  })

  test('"Keep the block" with no removal pending is refused with no_removal', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)

    const response = await keep(browser)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'no_removal' } satisfies RefusalAnswer)
    expect(stripe.scheduleRequests).toEqual([])
  })

  test('a Stripe failure on the schedule answers 500 and records nothing', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    stripe.failSchedules(500)

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(500)
    expect(await entitlementsOf(browser)).toMatchObject({ removal: null, canRemoveBlock: true })
  })

  test("a failure on the phases' update releases the schedule it made, answers 500 and records nothing", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    stripe.failSchedules(500, 'update')

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(500)
    expect(scheduleCallsOf(stripe).map(({ action }) => action)).toEqual(['create', 'release'])
    expect(reportsOf(api)).toEqual([
      { message: 'The API failed a request', error: 'The fake Stripe server failed this update' },
    ])
    expect((await entitlementsOf(browser)).removal).toBeNull()
  })

  test("a release that fails after the phases' update failed answers the update's failure, and reports the schedule it left attached", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    stripe.failSchedules(500, 'update', 'release')

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(500)
    expect(scheduleCallsOf(stripe).map(({ action }) => action)).toEqual(['create'])
    expect(reportsOf(api)).toEqual([
      {
        message: 'A block removal left its subscription schedule attached',
        schedule: expect.stringMatching(/^sub_sched/),
        error: 'The fake Stripe server failed this release',
      },
      { message: 'The API failed a request', error: 'The fake Stripe server failed this update' },
    ])
    expect((await entitlementsOf(browser)).removal).toBeNull()
  })

  test("a record lost after Stripe made the schedule releases it and answers the record's failure, and the removal can be made again", async ({
    web,
    clock,
  }) => {
    const interposed = interposedDatabase(web)
    const api = await startApi(interposed.database, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    interposed.beforeRecordAfter(stripe, 'update', lostRecord)

    const lost = await confirm(browser, { blocks: 1, leaving: [owned[0], owned[2]] })

    expect(lost.status).toBe(500)
    const schedule = scheduleOf(stripe)
    expect(scheduleCallsOf(stripe).map(({ action }) => action)).toEqual([
      'create',
      'update',
      'release',
    ])
    expect(scheduleCallsOf(stripe).at(-1)).toMatchObject({ action: 'release', schedule })
    expect(reportsOf(api)).toEqual([
      {
        message: 'The API failed a request',
        error: 'The test lost the record after Stripe answered',
      },
    ])
    expect((await entitlementsOf(browser)).removal).toBeNull()

    const again = await confirm(browser, { blocks: 1, leaving: [owned[0], owned[2]] })

    expect(again.status).toBe(200)
    const answer = (await again.json()) as EntitlementsAnswer
    expect(answer.removal).toMatchObject({ blocks: 1 })
    expect(owned.map((id) => channelOf(answer, id).leavesAt !== null)).toEqual([
      true,
      false,
      true,
      false,
      false,
      false,
    ])
  })

  test('a subscription that ended while Stripe made the schedule is refused with not_subscribed, and the schedule is released', async ({
    web,
    clock,
  }) => {
    const interposed = interposedDatabase(web)
    const api = await startApi(interposed.database, { billing: testBilling })
    const { browser, userId, owned, stripe } = await subscribedOwner(web, clock, api)
    interposed.beforeRecordAfter(stripe, 'update', async () => {
      const ended = await deliverStripeEvent(
        api,
        subscriptionDeletedEvent({ userId, quantity: 2, price: keptPrice, endedAt: new Date() }),
      )
      expect(ended.status).toBe(200)
    })

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'not_subscribed' } satisfies RefusalAnswer)
    expect(scheduleCallsOf(stripe).at(-1)).toMatchObject({
      action: 'release',
      schedule: scheduleOf(stripe),
    })
    expect((await entitlementsOf(browser)).removal).toBeNull()
  })

  test("a release that fails after the record was lost answers the record's failure, and reports the schedule it left attached", async ({
    web,
    clock,
  }) => {
    const interposed = interposedDatabase(web)
    const api = await startApi(interposed.database, { billing: testBilling })
    const { browser, owned, stripe } = await subscribedOwner(web, clock, api)
    interposed.beforeRecordAfter(stripe, 'update', async () => {
      stripe.failSchedules(500, 'release')
      await lostRecord()
    })

    const response = await confirm(browser, { blocks: 1, leaving: [owned[5], owned[4]] })

    expect(response.status).toBe(500)
    expect(reportsOf(api)).toEqual([
      {
        message: 'A block removal left its subscription schedule attached',
        schedule: scheduleOf(stripe),
        error: 'The fake Stripe server failed this release',
      },
      {
        message: 'The API failed a request',
        error: 'The test lost the record after Stripe answered',
      },
    ])
    expect((await entitlementsOf(browser)).removal).toBeNull()
  })

  test('with Pro unset, all three routes answer 404 as an unknown route does', async ({ web }) => {
    const api = await startApi(web)
    const browser = await signIn(api, owner)

    const statuses = [
      (await preview(browser)).status,
      (await confirm(browser, { blocks: 1, leaving: [] })).status,
      (await keep(browser)).status,
    ]

    expect(statuses).toEqual([404, 404, 404])
    expect(await entitlementsOf(browser)).toMatchObject({ canRemoveBlock: false, removal: null })
  })
})
