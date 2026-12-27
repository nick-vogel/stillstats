import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import {
  connectEachItsOwnMinute,
  seedChannel,
  signIn,
  userIdOf,
} from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  inFrontOfStripe,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = { sub: '992203', email: 'repro-add-ended@example.com', name: 'Add Ended Owner' }
const keptPrice = 'price_repro_ae_kept'
const periodEnd = new Date(Date.now() + 15 * 86_400_000)

describe('POST /api/me/blocks answers 200 { blocks: 2 } when Stripe answers unpaid or canceled', () => {
  test.for(['unpaid', 'canceled'] as const)(
    'Stripe answering %s ends Pro in the database yet POST /api/me/blocks still answers 200',
    async (status, { web, clock }) => {
      const answeredAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 60_000)
      const api = await startApi(web, {
        billing: testBilling,
        stripeFront: inFrontOfStripe((_req, res) => {
          res.setHeader('date', answeredAt.toUTCString())
          return false
        }),
      })
      const browser = await signIn(api, owner)
      await connectEachItsOwnMinute(clock, 5, (n) =>
        seedChannel(api, browser, `UC-repro-ae-${status}-${n}`),
      )
      const userId = await userIdOf(web, owner.email)
      const stripe = api.fakeStripe
      if (!stripe) throw new Error('missing fakeStripe')
      stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
      seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
      await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))

      stripe.addSubscription({
        id: 'sub_test_stillstats',
        customer: 'cus_test_stillstats',
        status,
        periodStart: new Date(periodEnd.getTime() - 30 * 86_400_000),
        periodEnd,
        amountPaid: 600,
        metadata: { stillstats_user_id: userId },
        itemId: 'si_sub_test_stillstats',
        price: keptPrice,
      })

      const response = await browser.postJson('/api/me/blocks', {
        blocks: 2,
        prorationDate: Math.floor(Date.now() / 1000),
      })
      const body = await response.json()

      expect(response.status, `body was ${JSON.stringify(body)}`).toBe(409)
      expect(body).toEqual({ refusal: 'not_subscribed' })
    },
  )
})
