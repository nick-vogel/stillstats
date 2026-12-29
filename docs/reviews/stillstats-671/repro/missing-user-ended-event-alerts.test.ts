import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  subscriptionCreatedEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

describe('repro: ended and incomplete subscription events for a missing user must not alert', () => {
  test.for([
    [
      'customer.subscription.updated with status canceled',
      subscriptionUpdatedEvent({
        userId: 'signed-up-after-the-backup',
        subscription: 'sub_upd_canceled',
        status: 'canceled',
      }),
    ],
    [
      'customer.subscription.updated with status incomplete_expired',
      subscriptionUpdatedEvent({
        userId: 'signed-up-after-the-backup',
        subscription: 'sub_upd_incomplete_expired',
        status: 'incomplete_expired',
      }),
    ],
    [
      'customer.subscription.created with status incomplete',
      subscriptionCreatedEvent({
        userId: 'signed-up-after-the-backup',
        subscription: 'sub_cre_incomplete',
        status: 'incomplete',
      }),
    ],
  ] as const)('%s reports nothing for a missing user', async ([, body], { web }) => {
    const api = await startApi(web, { billing: testBilling })

    const response = await deliverStripeEvent(api, body)

    expect(response.status).toBe(200)
    expect(api.reporter.reports).toEqual([])
  })
})
