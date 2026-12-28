// Limits: these run the account deletion's cancellation job against the fake Stripe server, so they
// show which calls the canceller makes and what it does with Stripe's answers. They cannot prove
// that Stripe accepts the parameters, that Managed Payments lets Stillstats refund its customer,
// the exchange rate a refund of a payment in another currency takes, or that the customer is told:
// Nick's walk of Pro on production (creator-analytics#791) covers those. pg-boss
// spacing the retries an hour apart is the queue's options, which `jobs.test.ts` reads back; here
// each retry is a handler run on a clock the test moves.
import { randomUUID } from 'node:crypto'
import {
  accountCancellations,
  type DeletionReason,
  type Scoped,
  type ScopeKind,
  subscriptionCancellations,
  userSubscriptions,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import {
  test as databaseTest,
  type FindJobs,
  seedChannel,
  subscribeOwner,
  type TestClock,
} from '@creator-analytics/database/testing'
import { requestAccountCancellation } from '@creator-analytics/entitlements'
import {
  type FakeInvoicePayment,
  type FakeStripe,
  startFakeStripe,
} from '@creator-analytics/fake-stripe'
import { type RecordingReporter, recordingReporter } from '@creator-analytics/reporter'
import Stripe from 'stripe'
import { describe, expect } from 'vitest'
import {
  accountCancellationJobData,
  createRetention,
  type Retention,
  requestDeletion,
} from './retention-engine.ts'
import {
  createStripeCanceller,
  type SubscriptionCanceller,
  stripeSecretKeyOf,
} from './subscription-cancellation.ts'

const hourMs = 60 * 60 * 1000
const dayMs = 24 * hourMs
const periodStart = new Date('2026-11-01T00:00:00.000Z')
const periodEnd = new Date(periodStart.getTime() + 30 * dayMs)
const tenDaysIn = new Date(periodStart.getTime() + 10 * dayMs)

const test = databaseTest.extend<{
  $test: {
    reporter: RecordingReporter
    stripe: FakeStripe
    canceller: SubscriptionCanceller
    retention: ReturnType<typeof createRetention>
  }
}>({
  // biome-ignore lint/correctness/noEmptyPattern: Vitest reads a fixture's dependencies from this pattern.
  reporter: async ({}, use) => use(recordingReporter()),
  // biome-ignore lint/correctness/noEmptyPattern: Vitest reads a fixture's dependencies from this pattern.
  stripe: async ({}, use) => {
    const stripe = await startFakeStripe()
    await use(stripe)
    await stripe.close()
  },
  canceller: async ({ stripe }, use) =>
    use(
      createStripeCanceller({
        secretKey: 'sk_test_stillstats',
        stripeApi: {
          host: stripe.host,
          port: stripe.port,
          protocol: stripe.protocol,
          maxNetworkRetries: 0,
        },
      }),
    ),
  retention: async ({ reporter, canceller }, use) =>
    use(createRetention({ deletionLogKey: 'a deletion log key', reporter, canceller })),
})

/** The fixtures the helpers below share; each test destructures its own, as Vitest requires. */
interface Scene {
  web: WebDatabase
  worker: WorkerDatabase
  clock: TestClock
  stripe: FakeStripe
  retention: Retention
  findJobs: FindJobs
}

/**
 * An owner on Pro ten days into their 30-day period, paid $7.00, whose one channel is picked: the
 * owner's subscription is active, and the fake Stripe server holds it, its latest invoice and its
 * PaymentIntent, or one for each of `payments` when given. Both clocks read ten days in.
 */
async function paidOwner(
  { web, worker, clock, stripe }: Scene,
  owner: string,
  payments?: FakeInvoicePayment[],
) {
  const channelId = await seedChannel(web, worker, owner)
  clock.set(tenDaysIn)
  stripe.setNow(tenDaysIn)
  await subscribeOwner(web, worker, channelId)
  const { paymentIntent, paymentIntents } = stripe.addSubscription({
    id: `sub_${channelId}`,
    customer: `cus_${owner}`,
    periodStart,
    periodEnd,
    amountPaid: 700,
    ...(payments && { payments }),
  })
  return { channelId, paymentIntent, paymentIntents }
}

/** What the account deletion pends, in the owner's scope, and the cancellation jobs it sends. */
async function accountDeleted({ web, findJobs }: Scene, owner: string) {
  const pended = await web.asUser(owner, (tx) => requestAccountCancellation(tx))
  const jobs = await findJobs('cancelAccountSubscription')
  return {
    cancellationId: pended?.cancellationId,
    cancellationJobs: jobs.map((job) =>
      accountCancellationJobData('cancelAccountSubscription', job.data),
    ),
  }
}

function runCancellation({ worker, retention }: Scene, data: { cancellationId: string }) {
  return worker.asSystem((tx) => retention.cancelAccountSubscription(tx, data))
}

function pendingCancellations({ worker }: Scene) {
  return worker.asSystem((tx) => tx.sql.select().from(accountCancellations))
}

/** A channel deletion, which cancels nothing, and the cancellation jobs it sends. */
async function channelDeleted(
  { worker, retention, findJobs }: Scene,
  channelId: string,
  reason: DeletionReason,
) {
  const { requestId } = await worker.forChannel(channelId, (tx) =>
    requestDeletion(tx, channelId, reason),
  )
  await worker.forChannel(channelId, (tx) => retention.deleteChannel(tx, { requestId, channelId }))
  return [
    ...(await findJobs('cancelSubscription')),
    ...(await findJobs('cancelAccountSubscription')),
  ]
}

/**
 * The amount of every refund a worker from before stillstats#837 reads as the end of its
 * cancellation: it looks for this tag alone.
 */
function refundsAnOlderWorkerReadsAsDone(stripe: FakeStripe) {
  return stripe.refunds
    .filter((body) => body.has('metadata[stillstats_cancellation_id]'))
    .map((body) => Number(body.get('amount')))
}

/** The PaymentIntent and amount of every refund Stripe accepted, in order. */
function refundsOf(stripe: FakeStripe) {
  return stripe.refunds.map((body) => [body.get('payment_intent'), Number(body.get('amount'))])
}

// 700 x 20 of 30 days, 466.67 rounded to the cent.
const unusedTwentyDays = '467'

describe('seam 2: an account deletion cancels its subscription, and a channel deletion cancels nothing', () => {
  test('an account deletion cancels its subscription at once and refunds the unused part of the period', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    const { channelId, paymentIntent } = await paidOwner(scene, 'cancel-owner')

    const { cancellationId, cancellationJobs } = await accountDeleted(scene, 'cancel-owner')
    for (const data of cancellationJobs) await runCancellation(scene, data)

    expect(cancellationJobs).toEqual([{ cancellationId }])
    expect(
      stripe.cancellations.map(({ subscription, params }) => ({
        subscription,
        ...Object.fromEntries(params),
      })),
    ).toEqual([
      expect.objectContaining({
        subscription: `sub_${channelId}`,
        prorate: 'false',
        invoice_now: 'false',
      }),
    ])
    expect(stripe.refunds.map((body) => Object.fromEntries(body))).toEqual([
      expect.objectContaining({ payment_intent: paymentIntent, amount: unusedTwentyDays }),
    ])
    expect(await pendingCancellations(scene)).toEqual([])
  })

  test('an account deletion whose invoice is already partly refunded finishes on its first run and refunds only what is left', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
    reporter,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    const { paymentIntent } = await paidOwner(scene, 'cancel-owner')
    stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 500 })

    const { cancellationJobs } = await accountDeleted(scene, 'cancel-owner')
    for (const data of cancellationJobs) await runCancellation(scene, data)

    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([200])
    expect(stripe.refunds.map((body) => body.get('payment_intent'))).toEqual([paymentIntent])
    expect(await pendingCancellations(scene)).toEqual([])
    expect(reporter.reports).toEqual([])
  })

  test('an account deletion whose invoice two payments paid refunds the unused part across both and finishes on its first run', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
    reporter,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    const { paymentIntents } = await paidOwner(scene, 'cancel-owner', [
      { amount: 300 },
      { amount: 400 },
    ])

    const { cancellationJobs } = await accountDeleted(scene, 'cancel-owner')
    for (const data of cancellationJobs) await runCancellation(scene, data)

    expect(refundsOf(stripe)).toEqual([
      [paymentIntents[0], 300],
      [paymentIntents[1], 167],
    ])
    expect(await pendingCancellations(scene)).toEqual([])
    expect(reporter.reports).toEqual([])
  })

  test('a failure while reading a second page of refunds sends no refund, keeps the pending row for the alarm, and recovers on retry', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
    reporter,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    const { paymentIntent } = await paidOwner(scene, 'cancel-owner')
    for (let i = 0; i < 101; i += 1) {
      stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 3 })
    }
    stripe.failLaterRefundPages(503)
    const { cancellationId = '' } = await accountDeleted(scene, 'cancel-owner')
    const data = { cancellationId }

    await expect(runCancellation(scene, data)).rejects.toThrow()
    expect(
      stripe.requests.filter(({ method, path }) => method === 'POST' && path === '/v1/refunds'),
    ).toEqual([])
    expect(await pendingCancellations(scene)).toHaveLength(1)

    await worker.asSystem((tx) => retention.accountCancellationAlarm(tx, data))
    expect(reporter.reports).toEqual([
      {
        message: 'A subscription cancellation is still pending 12 hours after its account deletion',
        context: { cancellationId },
      },
    ])

    stripe.failLaterRefundPages(null)
    await runCancellation(scene, data)

    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([397])
    expect(await pendingCancellations(scene)).toEqual([])
  })

  for (const [reason, cause] of [
    ['google_revocation', 'a revocation'],
    ['in_app_revocation', 'a disconnect'],
  ] as const) {
    test(`${cause} of a paid channel cancels nothing, makes no Stripe call, and leaves the subscription running`, async ({
      web,
      worker,
      clock,
      stripe,
      retention,
      findJobs,
    }) => {
      const scene = { web, worker, clock, stripe, retention, findJobs }
      const { channelId } = await paidOwner(scene, 'cancel-owner')
      const requestsBefore = stripe.requests.length

      const jobs = await channelDeleted(scene, channelId, reason)

      expect(jobs).toEqual([])
      expect(stripe.requests).toHaveLength(requestsBefore)
      expect(
        await web.asUser('cancel-owner', (tx) =>
          tx.sql.select({ status: userSubscriptions.status }).from(userSubscriptions),
        ),
      ).toEqual([{ status: 'active' }])
    })
  }

  test('a user with no live subscription pends no cancellation, and its deletion makes no Stripe call', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    // The seeded owner's subscription is canceled, as every free user's that once paid is.
    await seedChannel(web, worker, 'cancel-owner')

    const { cancellationId, cancellationJobs } = await accountDeleted(scene, 'cancel-owner')

    expect(cancellationId).toBeUndefined()
    expect(cancellationJobs).toEqual([])
    expect(await pendingCancellations(scene)).toEqual([])
    expect(stripe.requests).toEqual([])
  })

  test('a Stripe outage retries the cancellation, and raises the alarm at 12 hours; the first run after it ends cancels and refunds once', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
    reporter,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    await paidOwner(scene, 'cancel-owner')
    stripe.failAll(503)

    const { cancellationId = '', cancellationJobs } = await accountDeleted(scene, 'cancel-owner')
    const data = { cancellationId }
    expect(cancellationJobs).toEqual([data])
    for (let run = 0; run < 12; run += 1) {
      await expect(runCancellation(scene, data)).rejects.toThrow()
      clock.advance(hourMs)
    }
    expect(await pendingCancellations(scene)).toHaveLength(1)
    const [alarm] = await findJobs('accountCancellationAlarm')
    expect(alarm?.data).toEqual(data)
    expect(alarm?.startAfter).toEqual(new Date(tenDaysIn.getTime() + 12 * hourMs))
    clock.set(alarm?.startAfter ?? new Date(0))

    await worker.asSystem((tx) => retention.accountCancellationAlarm(tx, data))

    expect(reporter.reports).toEqual([
      {
        message: 'A subscription cancellation is still pending 12 hours after its account deletion',
        context: { cancellationId },
      },
    ])

    stripe.failAll(null)
    stripe.setNow(clock.now())
    await runCancellation(scene, data)
    await worker.asSystem((tx) => retention.accountCancellationAlarm(tx, data))

    expect(stripe.cancellations).toHaveLength(1)
    // 700 x 19.5 of 30 days, exactly 455: the subscription ended in Stripe 12 hours after the
    // deletion.
    expect(stripe.refunds.map((body) => body.get('amount'))).toEqual(['455'])
    expect(await pendingCancellations(scene)).toEqual([])
    expect(reporter.reports).toHaveLength(1)
  })

  test('a retry after the cancellation succeeded and the refund failed cancels nothing again and refunds once', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    await paidOwner(scene, 'cancel-owner')
    stripe.failRefunds(503)
    const { cancellationId = '' } = await accountDeleted(scene, 'cancel-owner')
    const data = { cancellationId }

    await expect(runCancellation(scene, data)).rejects.toThrow()
    stripe.failRefunds(null)
    await runCancellation(scene, data)

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds.map((body) => body.get('amount'))).toEqual([unusedTwentyDays])
    expect(await pendingCancellations(scene)).toEqual([])
  })

  test('a cancellation pending with no Stripe key fails, keeps its pending row, and raises the alarm', async ({
    web,
    worker,
    clock,
    stripe,
    findJobs,
    reporter,
  }) => {
    const retention = createRetention({ deletionLogKey: 'a deletion log key', reporter })
    const scene = { web, worker, clock, stripe, retention, findJobs }
    await paidOwner(scene, 'cancel-owner')
    const { cancellationId = '' } = await accountDeleted(scene, 'cancel-owner')
    const data = { cancellationId }

    const running = worker.asSystem((tx) => retention.cancelAccountSubscription(tx, data))

    await expect(running).rejects.toThrow('Stripe is not configured')
    expect(await pendingCancellations(scene)).toHaveLength(1)
    await worker.asSystem((tx) => retention.accountCancellationAlarm(tx, data))
    expect(reporter.reports.map(({ message }) => message)).toEqual([
      'A subscription cancellation is still pending 12 hours after its account deletion',
    ])
  })

  test('only the system scope reads a pending account cancellation, and a user pends only their own subscription', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
    findJobs,
  }) => {
    const scene = { web, worker, clock, stripe, retention, findJobs }
    const { channelId } = await paidOwner(scene, 'cancel-owner')
    await seedChannel(web, worker, 'cancel-stranger')
    await accountDeleted(scene, 'cancel-owner')
    const read = (scope: Scoped<ScopeKind>) => scope.sql.select().from(accountCancellations)
    const pendOthers = (scope: Scoped<ScopeKind>) =>
      scope.sql
        .transaction((attempt) =>
          attempt.insert(accountCancellations).values({
            id: randomUUID(),
            stripeSubscriptionId: `sub_${channelId}`,
            createdAt: scope.now,
          }),
        )
        .then(
          () => undefined,
          (error: unknown) => error,
        )

    expect(await worker.asSystem(read)).toHaveLength(1)
    expect(await worker.forChannel(channelId, read)).toEqual([])
    expect(await web.asUser('cancel-owner', read)).toEqual([])
    expect(await web.asAnonymous(read)).toEqual([])
    expect(await web.asUser('cancel-stranger', pendOthers)).toMatchObject({
      cause: {
        message: 'new row violates row-level security policy for table "account_cancellations"',
      },
    })
  })

  test('a channel cancellation an old worker left pending is still cancelled and refunded, with its channel in the refund', async ({
    web,
    worker,
    clock,
    stripe,
    retention,
  }) => {
    const { channelId, paymentIntent } = await paidOwner(
      { web, worker, clock, stripe, retention, findJobs: async () => [] },
      'cancel-owner',
    )
    const requestId = randomUUID()
    await worker.forChannel(channelId, (tx) =>
      tx.sql.insert(subscriptionCancellations).values({
        channelId,
        deletionRequestId: requestId,
        stripeSubscriptionId: `sub_${channelId}`,
        createdAt: tx.now,
      }),
    )

    await worker.forChannel(channelId, (tx) =>
      retention.cancelSubscription(tx, { requestId, channelId }),
    )

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds.map((body) => Object.fromEntries(body))).toEqual([
      expect.objectContaining({
        payment_intent: paymentIntent,
        'metadata[stillstats_channel_id]': channelId,
      }),
    ])
  })
})

describe('the Stripe canceller', () => {
  test('a second run for one cancellation refunds nothing more, though Stripe has forgotten its idempotency key', async ({
    stripe,
    canceller,
  }) => {
    stripe.addSubscription({
      id: 'sub_twice',
      customer: 'cus_twice',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.setNow(tenDaysIn)
    const cancellation = { cancellationId: randomUUID(), channelId: randomUUID() }

    await canceller.cancelAndRefund('sub_twice', cancellation)
    await canceller.cancelAndRefund('sub_twice', cancellation)

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds).toHaveLength(1)
  })

  test('a retry recognizes an earlier refund of the same cancellation on a second page and sends no second refund', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_match_page_two',
      customer: 'cus_match_page_two',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    const cancellation = { cancellationId: randomUUID() }
    stripe.addRefund({
      paymentIntent: paymentIntent ?? '',
      amount: 100,
      metadata: { stillstats_cancellation_id: cancellation.cancellationId },
    })
    for (let i = 0; i < 100; i += 1) {
      stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 1 })
    }
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_match_page_two', cancellation)

    expect(
      stripe.requests.filter(({ method, path }) => method === 'POST' && path === '/v1/refunds'),
    ).toEqual([])
    expect(stripe.refunds).toEqual([])
  })

  test('a second cancellation of a subscription the first one refunded refunds nothing more (stillstats#671)', async ({
    stripe,
    canceller,
  }) => {
    stripe.addSubscription({
      id: 'sub_pended_twice',
      customer: 'cus_pended_twice',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_pended_twice', { cancellationId: randomUUID() })
    await canceller.cancelAndRefund('sub_pended_twice', { cancellationId: randomUUID() })

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds.map((body) => body.get('amount'))).toEqual([unusedTwentyDays])
  })

  test('a subscription Stripe already ended at its period end is not canceled again, and nothing is refunded', async ({
    stripe,
    canceller,
  }) => {
    // The owner canceled at period end on day 5, and the channel is deleted after the period ended:
    // Stripe's `canceled_at` is day 5, but the period was used in full.
    stripe.addSubscription({
      id: 'sub_ended',
      customer: 'cus_ended',
      status: 'canceled',
      periodStart,
      periodEnd,
      amountPaid: 700,
      canceledAt: new Date(periodStart.getTime() + 5 * dayMs),
      endedAt: periodEnd,
    })

    await canceller.cancelAndRefund('sub_ended', {
      cancellationId: randomUUID(),
      channelId: randomUUID(),
    })

    expect(stripe.cancellations).toEqual([])
    expect(stripe.refunds).toEqual([])
  })

  test("a block added and charged at once in the period leaves the refund the unused share of the period's own charge, against its payment, not the add's invoice", async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_added',
      customer: 'cus_added',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    // The add five days in, which Stillstats charges at once: its invoice is the latest.
    const fiveDaysIn = new Date(periodStart.getTime() + 5 * dayMs)
    const { host, port, protocol } = stripe
    const client = new Stripe('sk_test_stillstats', { host, port, protocol, maxNetworkRetries: 0 })
    stripe.setProration('sub_added', 580)
    stripe.setNow(fiveDaysIn)
    await client.subscriptions.update('sub_added', {
      items: [{ id: 'si_sub_added', quantity: 2 }],
      proration_behavior: 'always_invoice',
      proration_date: fiveDaysIn.getTime() / 1000,
    })
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_added', { cancellationId: randomUUID() })

    expect(stripe.refunds.map((body) => Object.fromEntries(body))).toEqual([
      expect.objectContaining({ payment_intent: paymentIntent, amount: unusedTwentyDays }),
    ])
  })

  test("a subscription whose current period's invoice is unpaid is canceled and nothing is refunded, though the invoice took a partial payment", async ({
    stripe,
    canceller,
  }) => {
    stripe.addSubscription({
      id: 'sub_unpaid',
      customer: 'cus_unpaid',
      status: 'past_due',
      periodStart,
      periodEnd,
      amountPaid: 300,
      invoicePaid: false,
    })
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_unpaid', {
      cancellationId: randomUUID(),
      channelId: randomUUID(),
    })

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds).toEqual([])
  })

  test('an earlier partial refund that leaves room keeps the refund at the full unused share', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_small_partial',
      customer: 'cus_small_partial',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 100 })
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_small_partial', { cancellationId: randomUUID() })

    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([467])
  })

  test('an invoice already refunded in full asks for no refund and finishes the cancellation', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_fully_refunded',
      customer: 'cus_fully_refunded',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 700 })
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_fully_refunded', { cancellationId: randomUUID() })

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([])
    expect(
      stripe.requests.filter(({ method, path }) => method === 'POST' && path === '/v1/refunds'),
    ).toEqual([])
  })

  test('an earlier refund that failed or was canceled does not lower what is left', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_failed_refund',
      customer: 'cus_failed_refund',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 300, status: 'failed' })
    stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 300, status: 'canceled' })
    stripe.setNow(tenDaysIn)

    await canceller.cancelAndRefund('sub_failed_refund', { cancellationId: randomUUID() })

    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([467])
  })

  test('a retry after a failed refund attempt still succeeds when a partial refund was made by hand in between, and refunds once', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_retry_partial',
      customer: 'cus_retry_partial',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.setNow(tenDaysIn)
    stripe.failRefunds(500)
    const cancellation = { cancellationId: randomUUID() }

    await expect(canceller.cancelAndRefund('sub_retry_partial', cancellation)).rejects.toThrow()
    stripe.addRefund({ paymentIntent: paymentIntent ?? '', amount: 500 })
    stripe.failRefunds(null)
    await canceller.cancelAndRefund('sub_retry_partial', cancellation)
    await canceller.cancelAndRefund('sub_retry_partial', cancellation)

    expect(stripe.cancellations).toHaveLength(1)
    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([200])
  })

  test('a repeated run refunds the rest once a refund made by hand, which had left room for a part only, is canceled', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_reopened',
      customer: 'cus_reopened',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    const byHand = stripe.addRefund({
      paymentIntent: paymentIntent ?? '',
      amount: 500,
      status: 'pending',
    })
    stripe.setNow(tenDaysIn)
    const cancellation = { cancellationId: randomUUID() }

    await canceller.cancelAndRefund('sub_reopened', cancellation)
    stripe.setRefundStatus(byHand, 'canceled')
    await canceller.cancelAndRefund('sub_reopened', cancellation)
    await canceller.cancelAndRefund('sub_reopened', cancellation)

    expect(stripe.refunds.map((body) => Number(body.get('amount')))).toEqual([200, 267])
  })

  test('a refund the worker before stillstats#837 asked for, and Stripe answered with an error, is replayed and not asked for afresh', async ({
    stripe,
    canceller,
  }) => {
    const { paymentIntent } = stripe.addSubscription({
      id: 'sub_across_release',
      customer: 'cus_across_release',
      periodStart,
      periodEnd,
      amountPaid: 700,
    })
    stripe.setNow(tenDaysIn)
    const cancellation = { cancellationId: randomUUID() }
    const { host, port, protocol } = stripe
    const before = new Stripe('sk_test_stillstats', { host, port, protocol, maxNetworkRetries: 0 })
    stripe.failRefunds(500)
    await expect(
      before.refunds.create(
        {
          payment_intent: paymentIntent ?? '',
          amount: Number(unusedTwentyDays),
          metadata: { stillstats_cancellation_id: cancellation.cancellationId },
        },
        { idempotencyKey: `refund-${cancellation.cancellationId}-${unusedTwentyDays}` },
      ),
    ).rejects.toMatchObject({ statusCode: 500 })
    stripe.failRefunds(null)

    await expect(
      canceller.cancelAndRefund('sub_across_release', cancellation),
    ).rejects.toMatchObject({ statusCode: 500 })

    expect(stripe.refunds).toEqual([])
  })
})

describe('the Stripe canceller, on an invoice more than one payment paid', () => {
  /** A $7.00 subscription whose invoice `payments` paid, ten days into its 30-day period. */
  function splitSubscription(stripe: FakeStripe, payments: FakeInvoicePayment[]) {
    const { paymentIntents } = stripe.addSubscription({
      id: 'sub_split',
      customer: 'cus_split',
      periodStart,
      periodEnd,
      amountPaid: 700,
      payments,
    })
    stripe.setNow(tenDaysIn)
    return paymentIntents.map((paymentIntent) => paymentIntent ?? '')
  }

  test('only the refund that finishes the cancellation carries the tag an older worker reads as done, so a rollback in between keeps the job pending', async ({
    stripe,
    canceller,
  }) => {
    const [, second] = splitSubscription(stripe, [{ amount: 300 }, { amount: 400 }])
    const cancellation = { cancellationId: randomUUID() }

    stripe.failRefunds(503, second)
    await expect(canceller.cancelAndRefund('sub_split', cancellation)).rejects.toThrow()
    expect(stripe.refunds).toHaveLength(1)
    expect(refundsAnOlderWorkerReadsAsDone(stripe)).toEqual([])
    stripe.failRefunds(null)
    await canceller.cancelAndRefund('sub_split', cancellation)

    expect(stripe.refunds).toHaveLength(2)
    expect(refundsAnOlderWorkerReadsAsDone(stripe)).toEqual([167])
  })

  /** Half the period is unused then, 350 of the 700. */
  const halfway = new Date(periodStart.getTime() + 15 * dayMs)

  test('a retry after the first payment was refunded and the second failed refunds only the second', async ({
    stripe,
    canceller,
  }) => {
    const [first = '', second = ''] = splitSubscription(stripe, [{ amount: 300 }, { amount: 400 }])
    const cancellation = { cancellationId: randomUUID() }

    stripe.failRefunds(503, second)
    await expect(canceller.cancelAndRefund('sub_split', cancellation)).rejects.toThrow()
    expect(refundsOf(stripe)).toEqual([[first, 300]])
    stripe.failRefunds(null)
    await canceller.cancelAndRefund('sub_split', cancellation)
    await canceller.cancelAndRefund('sub_split', cancellation)
    await canceller.cancelAndRefund('sub_split', { cancellationId: randomUUID() })

    expect(refundsOf(stripe)).toEqual([
      [first, 300],
      [second, 167],
    ])
  })

  test.for(['canceled', 'failed'] as const)(
    'a refund made by hand that is %s between attempts gives back the room it took on a payment already refunded, once',
    async (status, { stripe, canceller }) => {
      const [first = '', second = ''] = splitSubscription(stripe, [
        { amount: 300 },
        { amount: 400 },
      ])
      stripe.setNow(periodStart)
      const byHand = stripe.addRefund({ paymentIntent: first, amount: 150, status: 'pending' })
      const cancellation = { cancellationId: randomUUID() }
      const attempt = () => canceller.cancelAndRefund('sub_split', cancellation)

      stripe.failRefunds(503, second)
      await expect(attempt()).rejects.toMatchObject({ statusCode: 503 })
      stripe.setRefundStatus(byHand, status)
      stripe.failRefunds(503, first)
      await expect(attempt()).rejects.toMatchObject({ statusCode: 503 })
      expect(refundsOf(stripe)).toEqual([
        [first, 150],
        [second, 400],
      ])
      stripe.failRefunds(null)
      await attempt()
      await attempt()

      expect(refundsOf(stripe)).toEqual([
        [first, 150],
        [second, 400],
        [first, 150],
      ])
    },
  )

  test.for([
    { held: 'the first payment', payments: [350, 350], paidBack: [] },
    { held: 'a later payment', payments: [100, 300, 300], paidBack: [100] },
  ])(
    'a refund Stripe answered with a 500 is not asked for on $held instead, once a refund by hand there is canceled',
    async ({ payments, paidBack }, { stripe, canceller }) => {
      const paymentIntents = splitSubscription(
        stripe,
        payments.map((amount) => ({ amount })),
      )
      // The payment a refund by hand holds is passed over, and the last one is asked for the rest.
      stripe.setNow(halfway)
      const held = payments.length - 2
      const byHand = stripe.addRefund({
        paymentIntent: paymentIntents[held] ?? '',
        amount: payments[held] ?? 0,
        status: 'pending',
      })
      const cancellation = { cancellationId: randomUUID() }
      const attempt = () => canceller.cancelAndRefund('sub_split', cancellation)

      stripe.failRefunds(500, paymentIntents.at(-1))
      await expect(attempt()).rejects.toMatchObject({ statusCode: 500 })
      stripe.failRefunds(null)
      stripe.setRefundStatus(byHand, 'canceled')

      await expect(attempt()).rejects.toMatchObject({ type: 'StripeIdempotencyError' })
      expect(refundsOf(stripe).map(([, amount]) => amount)).toEqual(paidBack)
    },
  )

  test('a refund of ours that failed keeps its amount on its payment for the person who pays it out, though a refund by hand there was canceled', async ({
    stripe,
    canceller,
  }) => {
    const [first = '', second = ''] = splitSubscription(stripe, [{ amount: 300 }, { amount: 400 }])
    stripe.setNow(periodStart)
    const cancellation = { cancellationId: randomUUID() }
    stripe.addRefund({ paymentIntent: first, amount: 150, status: 'canceled' })
    stripe.addRefund({ paymentIntent: second, amount: 100 })
    stripe.addRefund({
      paymentIntent: first,
      amount: 300,
      status: 'failed',
      metadata: { stillstats_cancellation_id: cancellation.cancellationId },
    })

    await canceller.cancelAndRefund('sub_split', cancellation)

    expect(refundsOf(stripe)).toEqual([[second, 300]])
  })

  test('two payments of the same amount are each refunded in full when the whole period is unused', async ({
    stripe,
    canceller,
  }) => {
    const [first, second] = splitSubscription(stripe, [{ amount: 350 }, { amount: 350 }])
    stripe.setNow(periodStart)

    await canceller.cancelAndRefund('sub_split', { cancellationId: randomUUID() })

    expect(refundsOf(stripe)).toEqual([
      [first, 350],
      [second, 350],
    ])
  })

  test('a part refunded by hand moves what it no longer holds to the other payment, and never refunds more than is left', async ({
    stripe,
    canceller,
  }) => {
    const [first = '', second = ''] = splitSubscription(stripe, [{ amount: 300 }, { amount: 400 }])
    stripe.addRefund({ paymentIntent: first, amount: 250 })
    stripe.addRefund({ paymentIntent: second, amount: 100 })

    await canceller.cancelAndRefund('sub_split', { cancellationId: randomUUID() })

    expect(refundsOf(stripe)).toEqual([
      [first, 50],
      [second, 300],
    ])
  })

  test('a payment listed first that never went through is passed over for the one that paid', async ({
    stripe,
    canceller,
  }) => {
    const [, , paid] = splitSubscription(stripe, [
      { amount: 700, status: 'canceled' },
      { amount: 700, status: 'open' },
      { amount: 700 },
    ])

    await canceller.cancelAndRefund('sub_split', { cancellationId: randomUUID() })

    expect(refundsOf(stripe)).toEqual([[paid, 467]])
  })

  test("payments past the ones the invoice's own read holds are refunded too", async ({
    stripe,
    canceller,
  }) => {
    const paymentIntents = splitSubscription(
      stripe,
      Array.from({ length: 14 }, () => ({ amount: 50 })),
    )
    stripe.setNow(periodStart)

    await canceller.cancelAndRefund('sub_split', { cancellationId: randomUUID() })

    expect(refundsOf(stripe)).toEqual(paymentIntents.map((paymentIntent) => [paymentIntent, 50]))
  })

  test('a share only a payment outside Stripe covers is left for the alarm, after what Stripe can refund, once', async ({
    stripe,
    canceller,
  }) => {
    const [collected] = splitSubscription(stripe, [
      { amount: 400, recordedOnly: true },
      { amount: 300 },
    ]).filter(Boolean)
    const cancellation = { cancellationId: randomUUID() }

    await expect(canceller.cancelAndRefund('sub_split', cancellation)).rejects.toThrow('167')
    await expect(canceller.cancelAndRefund('sub_split', cancellation)).rejects.toThrow('167')

    expect(refundsOf(stripe)).toEqual([[collected, 300]])
    expect(refundsAnOlderWorkerReadsAsDone(stripe)).toEqual([])
  })
})

describe("the worker's Stripe key", () => {
  test('is undefined when unset, and a secret or restricted key when set', () => {
    expect(stripeSecretKeyOf({})).toBeUndefined()
    expect(stripeSecretKeyOf({ STRIPE_SECRET_KEY: 'sk_live_a' })).toBe('sk_live_a')
    expect(stripeSecretKeyOf({ STRIPE_SECRET_KEY: 'rk_live_a' })).toBe('rk_live_a')
  })

  test('throws for a key that is neither a secret nor a restricted key', () => {
    expect(() => stripeSecretKeyOf({ STRIPE_SECRET_KEY: 'pk_live_a' })).toThrow()
  })
})
