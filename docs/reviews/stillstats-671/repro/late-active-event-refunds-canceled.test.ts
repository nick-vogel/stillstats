import { accountCancellations } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { recordingReporter } from '@creator-analytics/reporter'
import { createRetention, createStripeCanceller } from '@creator-analytics/retention-engine'
import { describe, expect } from 'vitest'
import { seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  subscriptionCreatedEvent,
  subscriptionDeletedEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const dayMs = 24 * 60 * 60 * 1000
const periodStart = new Date('2026-11-01T00:00:00.000Z')
const periodEnd = new Date(periodStart.getTime() + 30 * dayMs)
const tenDaysIn = new Date(periodStart.getTime() + 10 * dayMs)
const twelveDaysIn = new Date(periodStart.getTime() + 12 * dayMs)

describe('repro: late active webhook event for an already-canceled subscription of a deleted account', () => {
  test('does not pend a cancellation or issue a refund for a subscription already canceled in Stripe before account deletion', async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    clock.set(tenDaysIn)
    const api = await startApi(web, { billing: testBilling })
    const stripe = api.fakeStripe
    if (!stripe) throw new Error('Expected fakeStripe on test API')
    stripe.setNow(tenDaysIn)

    const browser = await signIn(api, {
      sub: 'repro-late-active-sub',
      email: 'repro-late-active@example.com',
      name: 'Late Active Repro',
    })
    await seedChannel(api, browser, 'UC-repro-late-active')
    const userId = await userIdOf(web, 'repro-late-active@example.com')

    stripe.addSubscription({
      id: 'sub_canceled_before_delete',
      customer: 'cus_repro_late_active',
      status: 'canceled',
      periodStart,
      periodEnd,
      amountPaid: 700,
      canceledAt: tenDaysIn,
      endedAt: tenDaysIn,
      metadata: { stillstats_user_id: userId },
    })

    await deliverStripeEvent(
      api,
      subscriptionCreatedEvent({
        userId,
        customer: 'cus_repro_late_active',
        subscription: 'sub_canceled_before_delete',
        status: 'active',
        created: periodStart,
      }),
    )
    await deliverStripeEvent(
      api,
      subscriptionDeletedEvent({
        userId,
        customer: 'cus_repro_late_active',
        subscription: 'sub_canceled_before_delete',
        endedAt: tenDaysIn,
        created: tenDaysIn,
      }),
    )

    clock.set(twelveDaysIn)
    stripe.setNow(twelveDaysIn)
    expect((await browser.fetch('/api/me', { method: 'DELETE' })).status).toBe(200)
    expect(await worker.asSystem((tx) => tx.sql.select().from(accountCancellations))).toEqual([])

    const late = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        customer: 'cus_repro_late_active',
        subscription: 'sub_canceled_before_delete',
        status: 'active',
        created: new Date(periodStart.getTime() + 60_000),
      }),
    )
    expect(late.status).toBe(200)

    const pended = await worker.asSystem((tx) => tx.sql.select().from(accountCancellations))
    const jobs = await findJobs('cancelAccountSubscription')

    const canceller = createStripeCanceller({
      secretKey: 'sk_test_stillstats',
      stripeApi: {
        host: stripe.host,
        port: stripe.port,
        protocol: stripe.protocol,
        maxNetworkRetries: 0,
      },
    })
    const retention = createRetention({
      deletionLogKey: 'repro-key',
      reporter: recordingReporter(),
      canceller,
    })
    for (const job of jobs) {
      await worker.asSystem((tx) =>
        retention.cancelAccountSubscription(tx, {
          cancellationId: String(job.data.cancellationId),
        }),
      )
    }

    expect(pended).toEqual([])
    expect(stripe.refunds).toEqual([])
  })
})
