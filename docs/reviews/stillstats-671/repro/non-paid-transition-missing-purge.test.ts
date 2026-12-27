import { proEnds, proPicks } from '@creator-analytics/database'
import { grantBlocks, test } from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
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
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'
import { recordUserSubscription } from '../../../../packages/database/test/pro.ts'

const owner = { sub: '992202', email: 'repro-nonpaid-nopurge@example.com', name: 'NonPaid Owner' }
const periodEnd = new Date('2027-02-01T12:00:00.000Z')

describe('paid user turning to a non-paid status without purgeAfter dates and unpicks nothing (stillstats#75)', () => {
  test.for(['paused', 'trialing', 'incomplete_expired'] as const)(
    'customer.subscription.updated turning a paid user to %s leaves paid channels with no purgeDate and leaves over-grant picks picked',
    async (nonPaidStatus, { web, clock }) => {
      const api = await startApi(web, { billing: testBilling })
      const browser = await signIn(api, owner)
      const owned = await connectEachItsOwnMinute(clock, 5, (n) =>
        seedChannel(api, browser, `UC-repro-np-${nonPaidStatus}-${n}`),
      )
      const userId = await userIdOf(web, owner.email)
      const stripe = api.fakeStripe
      if (!stripe) throw new Error('missing fakeStripe')
      seedStripeSubscription(stripe, { userId, periodEnd })

      const subRes = await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))
      expect(subRes.status).toBe(200)
      await grantBlocks(web, { email: owner.email, blocks: 1 })

      const updatedAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 60_000)
      const res = await deliverStripeEvent(
        api,
        subscriptionUpdatedEvent({
          userId,
          status: nonPaidStatus,
          periodEnd,
          created: updatedAt,
        }),
      )
      expect(res.status).toBe(200)

      const entitlements = await (await browser.fetch('/api/me/entitlements')).json()
      const fifth = entitlements.channels.find(
        (ch: { channelId: string }) => ch.channelId === owned[4],
      )
      const expectedPurge = new Date(updatedAt.getTime() + 30 * 86_400_000).toISOString()

      expect({ tier: fifth.tier, picked: fifth.picked, purgeDate: fifth.purgeDate }).toEqual({
        tier: 'free',
        picked: false,
        purgeDate: expectedPurge,
      })
    },
  )

  test('record_user_subscription turning paid -> unpaid with ends_purge_after = NULL dates and unpicks nothing', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const browser = await signIn(api, owner)
    const owned = await connectEachItsOwnMinute(clock, 5, (n) =>
      seedChannel(api, browser, `UC-repro-np-sql-${n}`),
    )
    const userId = await userIdOf(web, owner.email)
    const t0 = new Date('2027-01-01T12:00:00.000Z')
    const t1 = new Date('2027-01-02T12:00:00.000Z')

    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, {
        userId,
        customer: 'cus_repro_np',
        subscription: 'sub_repro_np',
        plan: 'monthly',
        status: 'active',
        periodEnd,
        quantity: 1,
        eventCreated: t0,
      }),
    )
    await grantBlocks(web, { email: owner.email, blocks: 1 })

    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, {
        userId,
        customer: 'cus_repro_np',
        subscription: 'sub_repro_np',
        plan: 'monthly',
        status: 'unpaid',
        periodEnd,
        quantity: 1,
        purgeAfter: null,
        eventCreated: t1,
      }),
    )

    const ends = await web.asUser(userId, (scope) =>
      scope.sql.select().from(proEnds).where(eq(proEnds.channelId, owned[4]!)),
    )
    const picks = await web.asUser(userId, (scope) =>
      scope.sql.select({ channelId: proPicks.channelId }).from(proPicks),
    )

    expect(ends).toHaveLength(1)
    expect(picks.map((p) => p.channelId)).not.toContain(owned[4])
  })
})
