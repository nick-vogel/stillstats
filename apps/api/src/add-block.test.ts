// Limits: the preview and the add run on the fake Stripe server, which prorates nothing, charges a
// card the test sets, and checks none of Stripe's rules for an update, so these tests show what the
// API asks Stripe for and what it does with each answer, not that Stripe charges the block at once
// under Managed Payments, the tax it adds, what a real bank declines, or Stripe's 3D Secure page:
// the spike (stillstats#18) showed an immediate charge in the sandbox, and a sandbox add with
// Stripe's declining and 3D Secure test cards, then the walk of Pro on production (stillstats#26),
// cover those. Nor can they show Stripe voiding a pending update's invoice when it expires, the
// backstop for a void that fails here. They run in one test transaction, so they cannot show the
// webhook's event and the API's own record of the raise landing at once on two connections;
// record_user_subscription takes the user's subscription row first, so they wait on each other in
// production.
import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type {
  BlockAddAnswer,
  BlockPreviewAnswer,
  EntitlementsAnswer,
  PaymentActionRequiredAnswer,
  RefusalAnswer,
} from '@creator-analytics/api-types'
import { memberships, type WebDatabase, type WorkerDatabase } from '@creator-analytics/database'
import { type FindJobs, type TestClock, test } from '@creator-analytics/database/testing'
import type { FakeStripe } from '@creator-analytics/fake-stripe'
import { describe, expect, onTestFinished } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { connectEachItsOwnMinute, seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import {
  deliverStripeEvent,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  subscriptionDeletedEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../test/stripe.ts'

// Emails no other test file signs in with.
const owner = { sub: '957729', email: 'block-owner@example.com', name: 'A Block Owner' }
const member = { sub: '958729', email: 'block-member@example.com', name: 'A Block Member' }

// A price other than either the test API sells, so an answer read from it is read from Stripe,
// not from the settings: the subscription keeps the price it was bought at (ADR 0022).
const keptPrice = 'price_test_block_kept'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')
const periodEndSeconds = periodEnd.getTime() / 1000

function fakeStripeOf(api: StartedApi): FakeStripe {
  if (!api.fakeStripe) throw new Error('The test API started with Pro unset')
  return api.fakeStripe
}

/** The browser's user connects a new channel, and answers its ID. */
async function connectChannel(api: StartedApi, browser: Browser, youtubeChannelId: string) {
  return seedChannel(api, browser, youtubeChannelId)
}

/**
 * The owner's `count` channels, connected in order, subscribed to one block at the kept price, as
 * the Checkout event records it and Stripe holds it.
 */
async function subscribedOwner(web: WebDatabase, clock: TestClock, api: StartedApi, count = 5) {
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, count, (n) =>
    connectChannel(api, browser, `UC-block-${n}`),
  )
  const userId = await userIdOf(web, owner.email)
  const stripe = fakeStripeOf(api)
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
  stripe.setProration('sub_test_stillstats', 350)
  const response = await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))
  expect(response.status).toBe(200)
  return { browser, userId, owned, stripe }
}

/** A membership with a role other than owner, inserted as checkout.test.ts explains. */
async function addMember(web: WebDatabase, worker: WorkerDatabase, channelId: string) {
  const userId = await userIdOf(web, member.email)
  await worker.forChannel(channelId, (scope) =>
    scope.sql.insert(memberships).values({ channelId, userId, role: 'member' as 'owner' }),
  )
}

function preview(browser: Browser): Promise<Response> {
  return browser.fetch('/api/me/block-preview')
}

function addBlock(browser: Browser, body: unknown): Promise<Response> {
  return browser.postJson('/api/me/blocks', body)
}

/** The previewed add's confirm: the count and the proration date the preview answered. */
async function addPreviewed(browser: Browser): Promise<Response> {
  const previewed = (await (await preview(browser)).json()) as BlockPreviewAnswer
  return addBlock(browser, { blocks: previewed.blocks, prorationDate: previewed.prorationDate })
}

/** A proration date a confirm sends with no preview read first: now, in Unix seconds. */
const nowSeconds = () => Math.floor(Date.now() / 1000)

/**
 * Starts a server in front of the fake Stripe server, which passes each request on unless `answer`
 * has answered it, for what the fake never answers itself.
 */
const inFrontOfStripe =
  (answer: (req: IncomingMessage, res: ServerResponse) => boolean | Promise<boolean>) =>
  async (stripe: FakeStripe) => {
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      if (await answer(req, res)) return
      const key = req.headers['idempotency-key']
      const passed = await fetch(`${stripe.origin}${req.url}`, {
        method: req.method ?? 'GET',
        ...(typeof key === 'string' && { headers: { 'idempotency-key': key } }),
        ...(req.method === 'POST' && { body: Buffer.concat(chunks) }),
      })
      const body = await passed.text()
      const replayed = passed.headers.get('idempotent-replayed')
      if (replayed) res.setHeader('idempotent-replayed', replayed)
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

const subscriptionPath = /^\/v1\/subscriptions\/[^/]+$/

/** Stripe's answer to a key another request still runs under (docs.stripe.com/error-low-level). */
const keyInUse = { status: 409, type: 'idempotency_error', code: 'idempotency_key_in_use' }
/** Stripe's answer while another request holds the object (docs.stripe.com/rate-limits). */
const lockTimeout = { status: 429, type: 'invalid_request_error', code: 'lock_timeout' }
/** Stripe's answer to too many requests (docs.stripe.com/rate-limits), which names no object. */
const rateLimit = { status: 429, type: 'invalid_request_error', code: 'rate_limit' }

/**
 * Holds the first subscription update until `release`, and answers a second one meanwhile with
 * `refusal`. The API's test client makes one attempt, where stripe-node makes three in production.
 */
function heldFirstUpdate({ status, type, code } = keyInUse) {
  const held = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let first = true
  const start = inFrontOfStripe(async (req, res) => {
    if (req.method !== 'POST' || !subscriptionPath.test(req.url ?? '')) return false
    if (first) {
      first = false
      held.resolve()
      await released.promise
      return false
    }
    res
      .writeHead(status, { 'content-type': 'application/json' })
      .end(JSON.stringify({ error: { type, code, message: 'In use' } }))
    return true
  })
  return { start, held: held.promise, release: () => released.resolve() }
}

/**
 * Lets two confirms both read the subscription before either raises it, and holds the second's
 * update until `release`, so Stripe answers it as the first one's replay, dated `answeredAt`.
 */
function heldReplay() {
  const bothRead = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let reads = 0
  let updates = 0
  let date: string | undefined
  let readsFail = false
  const start = inFrontOfStripe(async (req, res) => {
    if (!subscriptionPath.test(req.url ?? '')) return false
    if (req.method === 'GET') {
      reads += 1
      if (reads === 2) bothRead.resolve()
      await bothRead.promise
      if (readsFail) {
        res.writeHead(500, { 'content-type': 'application/json' }).end('{"error":{}}')
        return true
      }
    } else {
      updates += 1
      if (updates === 2) await released.promise
    }
    if (date) res.setHeader('date', date)
    return false
  })
  const release = (answeredAt: Date, reads: 'pass' | 'fail' = 'pass') => {
    date = answeredAt.toUTCString()
    readsFail = reads === 'fail'
    released.resolve()
  }
  return { start, release }
}

/** The invoices the fake Stripe server holds for the test's subscription, newest first. */
async function invoicesOf(stripe: FakeStripe) {
  const response = await fetch(`${stripe.origin}/v1/invoices?subscription=sub_test_stillstats`)
  const { data } = (await response.json()) as {
    data: { id: string; status: string; amount_paid: number; hosted_invoice_url: string }[]
  }
  return data
}

/** The quantity Stripe holds for the test's subscription. */
async function stripeQuantityOf(stripe: FakeStripe) {
  const response = await fetch(`${stripe.origin}/v1/subscriptions/sub_test_stillstats`)
  const { items } = (await response.json()) as { items: { data: { quantity: number }[] } }
  return items.data[0]?.quantity
}

async function entitlementsOf(browser: Browser): Promise<EntitlementsAnswer> {
  const response = await browser.fetch('/api/me/entitlements')
  expect(response.status).toBe(200)
  return (await response.json()) as EntitlementsAnswer
}

function tiersOf(answer: EntitlementsAnswer, ids: string[]) {
  return ids.map((id) => answer.channels.find(({ channelId }) => channelId === id)?.tier)
}

async function downloadsOf(findJobs: FindJobs, channelId: string) {
  return (await findJobs('ensureReportingJob')).filter((job) => job.data.channelId === channelId)
}

describe('seam 1: the owner previews one more block, read from Stripe (stillstats#22)', () => {
  test("the preview answers the subscription's own price, Stripe's prorated charge and the proration date it asked Stripe for at one block more", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)

    const before = nowSeconds()
    const response = await preview(browser)
    const after = nowSeconds()

    expect(response.status).toBe(200)
    const answer = (await response.json()) as BlockPreviewAnswer
    const [body] = stripe.invoicePreviews.map((params) => Object.fromEntries(params))
    expect(stripe.invoicePreviews).toHaveLength(1)
    expect(body).toEqual({
      subscription: 'sub_test_stillstats',
      'subscription_details[items][0][id]': 'si_sub_test_stillstats',
      'subscription_details[items][0][quantity]': '2',
      'subscription_details[proration_behavior]': 'create_prorations',
      'subscription_details[proration_date]': expect.stringMatching(/^\d+$/),
    })
    const prorationDate = Number(body?.['subscription_details[proration_date]'])
    expect(answer).toEqual({
      blocks: 2,
      plan: 'monthly',
      price: { amount: 600, currency: 'usd' },
      prorated: { amount: 350, currency: 'usd' },
      prorationDate,
      periodEnd: periodEnd.toISOString(),
    } satisfies BlockPreviewAnswer)
    expect(prorationDate).toBeGreaterThanOrEqual(before)
    expect(prorationDate).toBeLessThanOrEqual(after)
    expect(stripe.subscriptionUpdates).toEqual([])
  })

  test('a preview with a proration Stripe already holds pending, which an immediate charge leaves out, answers only its own prorated charge', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    // A pending proration invoice item from ten days ago, as a change made in Stripe's dashboard
    // leaves one, at the seeded amount.
    const tenDaysAgo = nowSeconds() - 10 * 86_400
    await fetch(`${stripe.origin}/v1/subscriptions/sub_test_stillstats`, {
      method: 'POST',
      body: new URLSearchParams({
        'items[0][id]': 'si_sub_test_stillstats',
        'items[0][quantity]': '2',
        proration_behavior: 'create_prorations',
        proration_date: String(tenDaysAgo),
      }),
    })

    const response = await preview(browser)

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      blocks: 3,
      prorated: { amount: 350, currency: 'usd' },
    } satisfies Partial<BlockPreviewAnswer>)
  })
})

describe('seam 1: the owner adds a block, usable at once (stillstats#22)', () => {
  test("the confirm charges the block at once from the preview's proration date, pending if the payment fails, under a key that names that date, and the charge is the preview's", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    const previewed = (await (await preview(browser)).json()) as BlockPreviewAnswer

    const response = await addBlock(browser, {
      blocks: previewed.blocks,
      prorationDate: previewed.prorationDate,
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ blocks: 2 } satisfies BlockAddAnswer)
    expect(
      stripe.subscriptionUpdates.map(({ subscription, params, idempotencyKey }) => ({
        subscription,
        params: Object.fromEntries(params),
        idempotencyKey,
      })),
    ).toEqual([
      {
        subscription: 'sub_test_stillstats',
        params: {
          'items[0][id]': 'si_sub_test_stillstats',
          'items[0][quantity]': '2',
          proration_behavior: 'always_invoice',
          proration_date: String(previewed.prorationDate),
          payment_behavior: 'pending_if_incomplete',
        },
        idempotencyKey: `add-block-sub_test_stillstats-${previewed.prorationDate}-2`,
      },
    ])
    const [charged] = await invoicesOf(stripe)
    expect({ status: charged?.status, amountPaid: charged?.amount_paid }).toEqual({
      status: 'paid',
      amountPaid: previewed.prorated.amount,
    })
  })

  test('a declined card adds no block: the confirm voids the invoice at once and is refused 402 payment_declined, and nothing is recorded or downloaded', async ({
    web,
    findJobs,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe, owned } = await subscribedOwner(web, clock, api)
    const fifth = owned[4] ?? ''
    const downloadsBefore = (await downloadsOf(findJobs, fifth)).length
    stripe.setCard('sub_test_stillstats', 'declines')

    const response = await addPreviewed(browser)
    const answer = await entitlementsOf(browser)

    expect(response.status).toBe(402)
    expect(await response.json()).toEqual({ refusal: 'payment_declined' } satisfies RefusalAnswer)
    const [declined] = await invoicesOf(stripe)
    expect(declined?.status).toBe('void')
    expect(await stripeQuantityOf(stripe)).toBe(1)
    expect(answer.blocks).toBe(1)
    expect(tiersOf(answer, owned)).toEqual(['paid', 'paid', 'paid', 'paid', 'free'])
    expect(await downloadsOf(findJobs, fifth)).toHaveLength(downloadsBefore)
  })

  test("a card that needs 3D Secure adds no block yet: the confirm keeps the invoice and is refused 402 payment_action_required with its hosted page, and the webhook's event records the raise once it is paid", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe, userId, owned } = await subscribedOwner(web, clock, api)
    stripe.setCard('sub_test_stillstats', 'needs_authentication')

    const response = await addPreviewed(browser)
    const waiting = await entitlementsOf(browser)
    const [open] = await invoicesOf(stripe)

    expect(response.status).toBe(402)
    expect(await response.json()).toEqual({
      refusal: 'payment_action_required',
      url: open?.hosted_invoice_url ?? '',
    } satisfies PaymentActionRequiredAnswer)
    expect(open?.status).toBe('open')
    expect(waiting.blocks).toBe(1)
    const paid = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
    )
    expect(paid.status).toBe(200)
    expect(tiersOf(await entitlementsOf(browser), owned)).toEqual(owned.map(() => 'paid'))
  })

  test("an event that carries the add's pending update records the quantity Stripe holds, not the pending one", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned } = await subscribedOwner(web, clock, api)

    const waiting = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        quantity: 1,
        pendingQuantity: 2,
        price: keptPrice,
        periodEnd,
      }),
    )
    const answer = await entitlementsOf(browser)

    expect(waiting.status).toBe(200)
    expect(answer.blocks).toBe(1)
    expect(tiersOf(answer, owned)).toEqual(['paid', 'paid', 'paid', 'paid', 'free'])
  })

  test("a void of a declined add's invoice that fails answers 500 with the void's failure reported, records nothing, and leaves Stripe's quantity", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    stripe.setCard('sub_test_stillstats', 'declines')
    stripe.failVoids(500)

    const response = await addPreviewed(browser)

    expect(response.status).toBe(500)
    expect(api.reporter.reports).toEqual([
      expect.objectContaining({
        message: 'The API failed a request',
        error: expect.objectContaining({ message: 'The fake Stripe server failed this void' }),
      }),
    ])
    expect((await entitlementsOf(browser)).blocks).toBe(1)
    expect(await stripeQuantityOf(stripe)).toBe(1)
  })

  test('two confirms of the same declined add at once are both refused with payment_declined when both void its invoice', async ({
    web,
    clock,
  }) => {
    const bothRead = Promise.withResolvers<void>()
    const bothVoid = Promise.withResolvers<void>()
    let reads = 0
    let voids = 0
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe(async (req) => {
        if (req.method === 'GET' && subscriptionPath.test(req.url ?? '')) {
          reads += 1
          if (reads === 2) bothRead.resolve()
          await bothRead.promise
        }
        if (req.url?.endsWith('/void')) {
          voids += 1
          if (voids === 2) bothVoid.resolve()
          await bothVoid.promise
        }
        return false
      }),
    })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    stripe.setCard('sub_test_stillstats', 'declines')
    const confirm = { blocks: 2, prorationDate: nowSeconds() }

    const answers = await Promise.all([addBlock(browser, confirm), addBlock(browser, confirm)])

    expect(voids).toBe(2)
    expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual([
      { refusal: 'payment_declined' },
      { refusal: 'payment_declined' },
    ] satisfies RefusalAnswer[])
    expect(answers.map(({ status }) => status)).toEqual([402, 402])
    expect((await entitlementsOf(browser)).blocks).toBe(1)
  })

  test.for([
    { invoice: 'void', status: 402 },
    { invoice: 'open', status: 500 },
  ])(
    'a pending add whose PaymentIntent is canceled answers $status once its invoice, read again, is $invoice',
    async ({ invoice, status }, { web, clock }) => {
      const api = await startApi(web, {
        billing: testBilling,
        stripeFront: async (stripe) =>
          inFrontOfStripe(async (req, res) => {
            if (!req.url?.startsWith('/v1/payment_intents/')) return false
            if (invoice === 'void') {
              const [pending] = await invoicesOf(stripe)
              await fetch(`${stripe.origin}/v1/invoices/${pending?.id}/void`, { method: 'POST' })
            }
            res
              .writeHead(200, { 'content-type': 'application/json' })
              .end(JSON.stringify({ id: 'pi_test', status: 'canceled' }))
            return true
          })(stripe),
      })
      const { browser, stripe } = await subscribedOwner(web, clock, api)
      stripe.setCard('sub_test_stillstats', 'declines')

      const response = await addPreviewed(browser)

      expect(response.status).toBe(status)
      expect((await invoicesOf(stripe))[0]?.status).toBe(invoice)
    },
  )

  test("a void that fails while the invoice cannot be read again answers 500 with the void's failure reported", async ({
    web,
    clock,
  }) => {
    let voided = false
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe((req, res) => {
        if (req.url?.endsWith('/void')) voided = true
        else if (voided && req.url?.startsWith('/v1/invoices/')) {
          res.writeHead(503, { 'content-type': 'application/json' }).end('{"error":{}}')
          return true
        }
        return false
      }),
    })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    stripe.setCard('sub_test_stillstats', 'declines')
    stripe.failVoids(500)

    expect((await addPreviewed(browser)).status).toBe(500)
    expect(api.reporter.reports).toEqual([
      expect.objectContaining({
        error: expect.objectContaining({ message: 'The fake Stripe server failed this void' }),
      }),
    ])
  })

  test('a proration date after now, or before the paid period, is refused 409 preview_expired, and nothing is updated', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    const periodStartSeconds = periodEndSeconds - 30 * 86_400

    const answers = []
    for (const prorationDate of [nowSeconds() + 3_600, periodStartSeconds - 1]) {
      const response = await addBlock(browser, { blocks: 2, prorationDate })
      answers.push({ status: response.status, body: await response.json() })
    }

    expect(answers).toEqual([
      { status: 409, body: { refusal: 'preview_expired' } },
      { status: 409, body: { refusal: 'preview_expired' } },
    ])
    expect(stripe.subscriptionUpdates).toEqual([])
  })

  test("the new slots count in the next answer with no webhook delivered, and the fifth channel's history downloads now", async ({
    web,
    findJobs,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned } = await subscribedOwner(web, clock, api)
    const fifth = owned[4] ?? ''
    // The connect queued the channel's first download; the add queues its own.
    const before = new Set((await downloadsOf(findJobs, fifth)).map(({ id }) => id))

    await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })
    const answer = await entitlementsOf(browser)
    const sent = (await downloadsOf(findJobs, fifth)).filter(({ id }) => !before.has(id))

    expect({ blocks: answer.blocks, slotsInUse: answer.slotsInUse }).toEqual({
      blocks: 2,
      slotsInUse: 5,
    })
    expect(tiersOf(answer, owned)).toEqual(['paid', 'paid', 'paid', 'paid', 'paid'])
    expect(sent.map(({ data }) => data)).toEqual([{ channelId: fifth }])
  })

  test("the webhook's event of the raise changes nothing, and an older one at one block delivered late takes nothing back", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, owned } = await subscribedOwner(web, clock, api)
    await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })

    const raised = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
    )
    const late = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        quantity: 1,
        price: keptPrice,
        periodEnd,
        created: new Date(Date.now() - 60_000),
      }),
    )
    const answer = await entitlementsOf(browser)

    expect([raised.status, late.status]).toEqual([200, 200])
    expect(answer.blocks).toBe(2)
    expect(tiersOf(answer, owned)).toEqual(owned.map(() => 'paid'))
  })

  test("with the API's clock 30 seconds ahead of Stripe's, a cancellation Stripe sends after an add is still recorded (stillstats#40)", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling, clock: clock.now })
    const { browser, userId } = await subscribedOwner(web, clock, api)
    // Only the API's clock moves: the fake Stripe server and the events below keep system time.
    clock.advance(30_000)
    expect((await addPreviewed(browser)).status).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(2)

    const ended = await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({ userId, quantity: 2, price: keptPrice, endedAt: new Date() }),
    )

    expect(ended.status).toBe(200)
    expect(await entitlementsOf(browser)).toMatchObject({ blocks: 0, canSubscribe: true })
  })

  test("an answer of Stripe's that carries no Date header is recorded at the API's clock, floored to the second (stillstats#40)", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, {
      billing: testBilling,
      clock: clock.now,
      stripeFront: inFrontOfStripe((_req, res) => {
        res.sendDate = false
        return false
      }),
    })
    const { browser, userId } = await subscribedOwner(web, clock, api)
    clock.advance(30_000)
    const stamped = new Date(Math.floor(clock.now().getTime() / 1000) * 1000)

    expect((await addPreviewed(browser)).status).toBe(200)

    // Only a stamp in that very second ignores the event before it and takes the one in it.
    const event = { userId, price: keptPrice }
    const older = new Date(stamped.getTime() - 1000)
    await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ ...event, quantity: 1, periodEnd, created: older }),
    )
    expect((await entitlementsOf(browser)).blocks).toBe(2)
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({ ...event, quantity: 2, endedAt: stamped, created: stamped }),
    )
    expect((await entitlementsOf(browser)).blocks).toBe(0)
  })

  test("a block is added when the second Stripe answers in is before the subscription's last recorded event", async ({
    web,
    clock,
  }) => {
    const recorded = new Date(Math.floor(Date.now() / 1000) * 1000)
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe((_req, res) => {
        res.setHeader('date', new Date(recorded.getTime() - 1000).toUTCString())
        return false
      }),
    })
    const { browser, userId, owned } = await subscribedOwner(web, clock, api)
    const event = { userId, price: keptPrice, periodEnd }
    await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ ...event, quantity: 1, created: recorded }),
    )

    const added = await addPreviewed(browser)

    expect(added.status).toBe(200)
    const answer = await entitlementsOf(browser)
    expect(answer.blocks).toBe(2)
    expect(tiersOf(answer, owned)).toEqual(owned.map(() => 'paid'))
    // Stamped in that second and no later, so a cancellation in it still lands.
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({ ...event, quantity: 2, endedAt: recorded, created: recorded }),
    )
    expect((await entitlementsOf(browser)).blocks).toBe(0)
  })

  test('an event Stripe sends while an add runs is not overwritten by the add, whose answer is older', async ({
    web,
    clock,
  }) => {
    const front = heldFirstUpdate()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser, userId } = await subscribedOwner(web, clock, api)
    const adding = addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })
    await front.held
    const created = new Date(Date.now() + 5_000)
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({
        userId,
        quantity: 1,
        price: keptPrice,
        endedAt: created,
        created,
      }),
    ).finally(front.release)

    await adding

    expect((await entitlementsOf(browser)).blocks).toBe(0)
  })

  test('a second confirm of the same preview, as a second click sends, is refused with blocks_changed and buys nothing', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    const confirm = { blocks: 2, prorationDate: nowSeconds() }
    await addBlock(browser, confirm)

    const again = await addBlock(browser, confirm)

    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ refusal: 'blocks_changed' } satisfies RefusalAnswer)
    expect(stripe.subscriptionUpdates).toHaveLength(1)
    expect((await entitlementsOf(browser)).blocks).toBe(2)
  })

  test('two confirms of the same preview at once buy one block, and the second is refused with preview_expired while Stripe still runs the first (stillstats#42)', async ({
    web,
    clock,
  }) => {
    const front = heldFirstUpdate()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    const confirm = { blocks: 2, prorationDate: nowSeconds() }

    const adding = addBlock(browser, confirm)
    await front.held
    // The second's answer lets the first finish too, one made without asking Stripe included.
    const second = await addBlock(browser, confirm).finally(front.release)
    const first = await adding

    expect(first.status).toBe(200)
    expect(stripe.subscriptionUpdates).toHaveLength(1)
    expect((await entitlementsOf(browser)).blocks).toBe(2)
    expect(second.status).toBe(409)
    expect(await second.json()).toEqual({ refusal: 'preview_expired' } satisfies RefusalAnswer)
  })

  test.for([
    { refusal: lockTimeout, status: 409, body: { refusal: 'preview_expired' } },
    { refusal: rateLimit, status: 500, body: { error: 'internal' } },
  ])(
    'two confirms from different previews at once buy one block, and the second answers $status when Stripe refuses it with $refusal.code',
    async ({ refusal, status, body }, { web, clock }) => {
      const front = heldFirstUpdate(refusal)
      const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
      const { browser, stripe } = await subscribedOwner(web, clock, api)

      const adding = addBlock(browser, { blocks: 2, prorationDate: nowSeconds() - 1 })
      await front.held
      const second = await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() }).finally(
        front.release,
      )

      expect((await adding).status).toBe(200)
      expect({ status: second.status, body: await second.json() }).toEqual({ status, body })
      expect(stripe.subscriptionUpdates).toHaveLength(1)
      expect((await entitlementsOf(browser)).blocks).toBe(2)
    },
  )

  test('two confirms of the same preview at once buy one block when Stripe answers the second as the first (stillstats#42)', async ({
    web,
    findJobs,
    clock,
  }) => {
    const front = heldReplay()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser, stripe, owned } = await subscribedOwner(web, clock, api)
    const fifth = owned[4] ?? ''
    const downloadsBefore = (await downloadsOf(findJobs, fifth)).length
    const confirm = { blocks: 2, prorationDate: nowSeconds() }

    const adding = [addBlock(browser, confirm), addBlock(browser, confirm)]
    await Promise.race(adding)
    front.release(new Date())
    const answers = await Promise.all(adding)

    expect(answers.map(({ status }) => status)).toEqual([200, 200])
    expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual([
      { blocks: 2 },
      { blocks: 2 },
    ])
    const updates = stripe.requests.filter(
      ({ method, path }) => method === 'POST' && subscriptionPath.test(path),
    )
    expect(updates).toHaveLength(2)
    expect(new Set(updates.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(1)
    expect(stripe.subscriptionUpdates).toHaveLength(1)
    expect(await stripeQuantityOf(stripe)).toBe(2)
    expect((await entitlementsOf(browser)).blocks).toBe(2)
    expect(await downloadsOf(findJobs, fifth)).toHaveLength(downloadsBefore + 1)
  })

  test('a replay of the add leaves an unpaid subscription and its purge dates as they are, and is refused with blocks_changed', async ({
    web,
    clock,
  }) => {
    const front = heldReplay()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser, userId, stripe } = await subscribedOwner(web, clock, api)
    const confirm = { blocks: 2, prorationDate: nowSeconds() }
    const adding = [addBlock(browser, confirm), addBlock(browser, confirm)]
    expect((await Promise.race(adding)).status).toBe(200)

    const unpaid = { userId, quantity: 2, price: keptPrice, periodEnd, status: 'unpaid' } as const
    seedStripeSubscription(stripe, unpaid)
    const created = new Date(Date.now() + 2_000)
    await deliverStripeEvent(api, subscriptionUpdatedEvent({ ...unpaid, created }))
    const before = await entitlementsOf(browser)
    front.release(new Date(Date.now() + 4_000))
    const answers = await Promise.all(adding)

    expect(before.blocks).toBe(0)
    expect(before.channels[0]?.purgeDate).not.toBeNull()
    expect(await entitlementsOf(browser)).toEqual(before)
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409])
    expect(await answers.find(({ status }) => status === 409)?.json()).toEqual({
      refusal: 'blocks_changed',
    } satisfies RefusalAnswer)
  })

  test('a replay of the add keeps a block added since, and answers the blocks Stripe holds now', async ({
    web,
    clock,
  }) => {
    const front = heldReplay()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser, userId, stripe, owned } = await subscribedOwner(web, clock, api, 9)
    const confirm = { blocks: 2, prorationDate: nowSeconds() }
    const adding = [addBlock(browser, confirm), addBlock(browser, confirm)]
    expect((await Promise.race(adding)).status).toBe(200)

    const three = { userId, quantity: 3, price: keptPrice, periodEnd }
    seedStripeSubscription(stripe, three)
    const created = new Date(Date.now() + 2_000)
    await deliverStripeEvent(api, subscriptionUpdatedEvent({ ...three, created }))
    front.release(new Date(Date.now() + 4_000))
    const answers = await Promise.all((await Promise.all(adding)).map((answer) => answer.json()))

    expect(answers).toHaveLength(2)
    expect(answers).toContainEqual({ blocks: 2 })
    expect(answers).toContainEqual({ blocks: 3 })
    const after = await entitlementsOf(browser)
    expect(after.blocks).toBe(3)
    expect(tiersOf(after, owned)).toEqual(owned.map(() => 'paid'))
  })

  test("a replay of the add whose read of Stripe's subscription fails answers 500 and records nothing", async ({
    web,
    clock,
  }) => {
    const front = heldReplay()
    const api = await startApi(web, { billing: testBilling, stripeFront: front.start })
    const { browser, userId } = await subscribedOwner(web, clock, api)
    const confirm = { blocks: 2, prorationDate: nowSeconds() }
    const adding = [addBlock(browser, confirm), addBlock(browser, confirm)]
    await Promise.race(adding)
    const created = new Date(Date.now() + 2_000)
    await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ userId, quantity: 3, price: keptPrice, periodEnd, created }),
    )
    front.release(new Date(Date.now() + 4_000), 'fail')

    expect((await Promise.all(adding)).map(({ status }) => status).sort()).toEqual([200, 500])
    expect((await entitlementsOf(browser)).blocks).toBe(3)
  })

  test('a Stripe failure on the update answers 500 and records nothing', async ({ web, clock }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe, owned } = await subscribedOwner(web, clock, api)
    stripe.failUpdates(500)

    const response = await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })
    const answer = await entitlementsOf(browser)

    expect(response.status).toBe(500)
    expect(answer.blocks).toBe(1)
    expect(tiersOf(answer, owned)).toEqual(['paid', 'paid', 'paid', 'paid', 'free'])
  })
})

describe('seam 1: who may add a block (stillstats#22)', () => {
  test('the owner of a live paid subscription may add a block, and a member of their channel, who holds none, may not', async ({
    web,
    worker,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, owned } = await subscribedOwner(web, clock, api)
    const memberBrowser = await signIn(api, member)
    await addMember(web, worker, owned[0] ?? '')

    expect((await entitlementsOf(browser)).canAddBlock).toBe(true)
    expect(await entitlementsOf(memberBrowser)).toMatchObject({
      canAddBlock: false,
      canSubscribe: false,
    })
  })

  test('a member who holds no subscription is refused with not_subscribed, and Stripe is asked nothing', async ({
    web,
    worker,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { owned, stripe } = await subscribedOwner(web, clock, api)
    const memberBrowser = await signIn(api, member)
    await addMember(web, worker, owned[0] ?? '')
    const asked = stripe.requests.length

    const previewed = await preview(memberBrowser)
    const added = await addBlock(memberBrowser, { blocks: 2, prorationDate: nowSeconds() })

    expect([previewed.status, added.status]).toEqual([409, 409])
    expect(await previewed.json()).toEqual({ refusal: 'not_subscribed' } satisfies RefusalAnswer)
    expect(await added.json()).toEqual({ refusal: 'not_subscribed' } satisfies RefusalAnswer)
    expect(stripe.requests.slice(asked)).toEqual([])
  })

  test('an owner whose subscription ended is refused with not_subscribed, may subscribe through Checkout instead, and Stripe is asked nothing', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, stripe } = await subscribedOwner(web, clock, api)
    await deliverStripeEvent(api, subscriptionDeletedEvent({ userId, endedAt: new Date() }))
    const asked = stripe.requests.length

    const previewed = await preview(browser)
    const added = await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })

    expect([previewed.status, added.status]).toEqual([409, 409])
    expect(await added.json()).toEqual({ refusal: 'not_subscribed' } satisfies RefusalAnswer)
    expect(stripe.requests.slice(asked)).toEqual([])
    expect(await entitlementsOf(browser)).toMatchObject({ canAddBlock: false, canSubscribe: true })
  })

  test('a count other than one block more than Stripe holds is refused with blocks_changed, and nothing is updated', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)

    const response = await addBlock(browser, { blocks: 3, prorationDate: nowSeconds() })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ refusal: 'blocks_changed' } satisfies RefusalAnswer)
    expect(stripe.subscriptionUpdates).toEqual([])
  })

  test.for([
    [{}],
    [{ blocks: 0 }],
    [{ blocks: 1.5 }],
    [{ blocks: '2' }],
    [null],
    [{ blocks: 2 }],
    [{ blocks: 2, prorationDate: '1795000000' }],
    [{ blocks: 2, prorationDate: 1795000000.5 }],
  ])('a body of %j is refused with invalid_blocks', async ([body], { web, clock }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)

    const response = await addBlock(browser, body)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_blocks' })
    expect(stripe.subscriptionUpdates).toEqual([])
  })

  test('with Pro unset, both routes answer 404 as an unknown route does, and no one may add a block', async ({
    web,
  }) => {
    const api = await startApi(web)
    const browser = await signIn(api, owner)

    const previewed = await preview(browser)
    const added = await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })

    expect([previewed.status, added.status]).toEqual([404, 404])
    expect(await added.json()).toEqual({ error: 'not_found' })
    expect((await entitlementsOf(browser)).canAddBlock).toBe(false)
  })
})

describe('seam 1: an add and a pending block removal (stillstats#23)', () => {
  /** The owner's five channels on 2 blocks, as Stripe holds them and its event records them. */
  async function twoBlockOwner(web: WebDatabase, clock: TestClock, api: StartedApi) {
    const subscribed = await subscribedOwner(web, clock, api)
    const { userId, stripe } = subscribed
    stripe.addSubscription({
      id: 'sub_test_stillstats',
      customer: 'cus_test_stillstats',
      periodStart: new Date(periodEnd.getTime() - 30 * 86_400_000),
      periodEnd,
      amountPaid: 1200,
      metadata: { stillstats_user_id: userId },
      itemId: 'si_sub_test_stillstats',
      price: keptPrice,
      quantity: 2,
    })
    await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd }),
    )
    return subscribed
  }

  /** The owner on 2 blocks, with a removal of one confirmed, as remove-block.test.ts makes it. */
  async function removingOwner(web: WebDatabase, clock: TestClock, api: StartedApi) {
    const subscribed = await twoBlockOwner(web, clock, api)
    const { browser, stripe, owned } = subscribed
    // Five Pro channels on 2 blocks: the newest leaves.
    const removed = await browser.postJson('/api/me/block-removal', {
      blocks: 1,
      leaving: [owned[4]],
    })
    expect(removed.status).toBe(200)
    const schedule = stripe.scheduleRequests.find(({ action }) => action === 'update')?.schedule
    if (!schedule) throw new Error('The removal made no schedule')
    return { ...subscribed, schedule }
  }

  test('an add while a removal is pending is refused with removal_pending, and Stripe updates no subscription, since its next phase would overwrite the raise', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await removingOwner(web, clock, api)

    const previewed = await preview(browser)
    const added = await addBlock(browser, { blocks: 3, prorationDate: nowSeconds() })

    expect([previewed.status, added.status]).toEqual([409, 409])
    expect(await added.json()).toEqual({ refusal: 'removal_pending' } satisfies RefusalAnswer)
    expect(stripe.subscriptionUpdates).toEqual([])
    expect((await entitlementsOf(browser)).canAddBlock).toBe(false)
  })

  test('an add while Stripe holds a schedule Stillstats has no record of, as a removal whose phases and release both failed leaves, is refused with removal_pending, and Stripe updates no subscription', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe, owned } = await twoBlockOwner(web, clock, api)
    stripe.failSchedules(500, 'update', 'release')
    const removed = await browser.postJson('/api/me/block-removal', {
      blocks: 1,
      leaving: [owned[4]],
    })
    stripe.failSchedules(null)
    expect(removed.status).toBe(500)
    expect((await entitlementsOf(browser)).removal).toBeNull()

    const added = await addBlock(browser, { blocks: 3, prorationDate: nowSeconds() })

    expect(added.status).toBe(409)
    expect(await added.json()).toEqual({ refusal: 'removal_pending' } satisfies RefusalAnswer)
    expect(stripe.subscriptionUpdates).toEqual([])
  })

  test('a preview while Stripe holds a schedule Stillstats has no record of is refused with removal_pending, as the confirm after it is, and answers no price (stillstats#68)', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe, owned } = await twoBlockOwner(web, clock, api)
    stripe.failSchedules(500, 'update', 'release')
    const removed = await browser.postJson('/api/me/block-removal', {
      blocks: 1,
      leaving: [owned[4]],
    })
    stripe.failSchedules(null)
    expect(removed.status).toBe(500)
    expect((await entitlementsOf(browser)).removal).toBeNull()

    const previewed = await preview(browser)
    const added = await addBlock(browser, { blocks: 3, prorationDate: nowSeconds() })

    const refused = { status: 409, body: { refusal: 'removal_pending' } satisfies RefusalAnswer }
    expect({
      preview: { status: previewed.status, body: await previewed.json() },
      confirm: { status: added.status, body: await added.json() },
    }).toEqual({ preview: refused, confirm: refused })
  })

  test.for([
    { status: 'released', answers: [200, 200, 200] },
    { status: 'completed', answers: [200, 200, 200] },
    { status: 'canceled', answers: [409, 409, 409] },
  ])(
    'a preview, a removal and an add answer $answers when the schedule they read of is $status by the time they read it',
    async ({ status, answers }, { web, clock }) => {
      const api = await startApi(web, {
        billing: testBilling,
        stripeFront: inFrontOfStripe((req, res) => {
          if (req.method !== 'GET' || !req.url?.startsWith('/v1/subscription_schedules/')) {
            return false
          }
          res
            .writeHead(200, { 'content-type': 'application/json' })
            .end(JSON.stringify({ id: 'sub_sched_test', status, phases: [], metadata: {} }))
          return true
        }),
      })
      const { browser, stripe, owned } = await twoBlockOwner(web, clock, api)
      stripe.failSchedules(500, 'update', 'release')
      await browser.postJson('/api/me/block-removal', { blocks: 1, leaving: [owned[4]] })
      stripe.failSchedules(null)
      const requestsBefore = stripe.requests.length

      const previewed = await preview(browser)
      const removal = await browser.fetch('/api/me/block-removal')
      const added = await addBlock(browser, { blocks: 3, prorationDate: nowSeconds() })

      expect([previewed.status, removal.status, added.status]).toEqual(answers)
      expect(
        stripe.requests.slice(requestsBefore).filter(({ path }) => path.endsWith('/release')),
      ).toEqual([])
    },
  )

  test("an add after Stripe made the cut but before the cut's event is recorded is refused with removal_pending, and Stripe is asked nothing, so the event still clears the removal", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, userId, stripe, schedule } = await removingOwner(web, clock, api)
    stripe.enterNextPhase(schedule)
    const requestsBefore = stripe.requests.length

    // One block more than Stripe holds after the cut, so the count alone would pass.
    const added = await addBlock(browser, { blocks: 2, prorationDate: nowSeconds() })

    expect(added.status).toBe(409)
    expect(await added.json()).toEqual({ refusal: 'removal_pending' } satisfies RefusalAnswer)
    expect(stripe.requests.slice(requestsBefore)).toEqual([])
    const cut = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        quantity: 1,
        price: keptPrice,
        periodEnd: new Date('2027-01-17T12:00:00.000Z'),
        schedule,
      }),
    )
    expect(cut.status).toBe(200)
    const after = await entitlementsOf(browser)
    expect([after.blocks, after.canAddBlock]).toEqual([1, true])
  })

  test.for([
    { between: 'the webhook releases it first', status: 200 },
    { between: 'the release fails', status: 500 },
  ])(
    'an add that releases a finished schedule answers $status when $between',
    async ({ between, status }, { web, clock }) => {
      const afterCut = new Date(periodEnd.getTime() + 86_400_000)
      let onRelease: ((stripe: FakeStripe, path: string) => Promise<unknown>) | null = null
      const api = await startApi(web, {
        billing: testBilling,
        clock: () => afterCut,
        stripeFront: async (stripe) =>
          inFrontOfStripe(async (req) => {
            if (req.url?.endsWith('/release')) await onRelease?.(stripe, req.url)
            return false
          })(stripe),
      })
      const { browser, userId, stripe, schedule } = await removingOwner(web, clock, api)
      stripe.enterNextPhase(schedule)
      stripe.failSchedules(500, 'release')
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
      if (between === 'the webhook releases it first') {
        stripe.failSchedules(null)
        onRelease = (server, path) => fetch(`${server.origin}${path}`, { method: 'POST' })
      }

      const added = await addBlock(browser, {
        blocks: 2,
        prorationDate: Math.floor(afterCut.getTime() / 1000),
      })

      expect(added.status).toBe(status)
      expect((await entitlementsOf(browser)).blocks).toBe(status === 200 ? 2 : 1)
    },
  )

  test('an add after the cut, whose schedule the webhook failed to release, previews a price, releases the finished schedule first, then raises', async ({
    web,
    clock,
  }) => {
    // A day into the period the cut starts, so the add's proration date falls inside it.
    const afterCut = new Date(periodEnd.getTime() + 86_400_000)
    const api = await startApi(web, { billing: testBilling, clock: () => afterCut })
    const { browser, userId, stripe, schedule } = await removingOwner(web, clock, api)
    stripe.enterNextPhase(schedule)
    stripe.failSchedules(500, 'release')
    const cut = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        quantity: 1,
        price: keptPrice,
        periodEnd: new Date('2027-01-17T12:00:00.000Z'),
        schedule,
      }),
    )
    stripe.failSchedules(null)

    const requestsBefore = stripe.requests.length
    const previewed = await preview(browser)
    const releasedByPreview = stripe.requests
      .slice(requestsBefore)
      .some(({ path }) => path.endsWith('/release'))
    const added = await addBlock(browser, {
      blocks: 2,
      prorationDate: Math.floor(afterCut.getTime() / 1000),
    })

    expect([cut.status, previewed.status, added.status]).toEqual([500, 200, 200])
    expect(((await previewed.json()) as BlockPreviewAnswer).blocks).toBe(2)
    expect(releasedByPreview).toBe(false)
    const release = stripe.requests.findIndex(
      ({ path }, index) => index >= requestsBefore && path.endsWith('/release'),
    )
    const update = stripe.requests.findIndex(
      ({ method, path }) => method === 'POST' && path === '/v1/subscriptions/sub_test_stillstats',
    )
    expect(release).toBeGreaterThan(-1)
    expect(update).toBeGreaterThan(release)
    expect((await entitlementsOf(browser)).blocks).toBe(2)
  })
})
