import type { EntitlementsAnswer } from '@creator-analytics/api-types'
import { proEnds, proPicks } from '@creator-analytics/database'
import { grantBlocks, test } from '@creator-analytics/database/testing'
import { expect } from 'vitest'
import {
  connectEachItsOwnMinute,
  seedChannel,
  signIn,
  userIdOf,
} from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  deliverStripeEvent,
  subscriptionCheckoutEvent,
  subscriptionUpdatedEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const periodEnd = new Date('2026-12-17T12:00:00.000Z')
const keptPrice = 'price_test_repro_non_paid'

test.for(['trialing', 'paused'] as const)(
  'a paid user turning %s via customer.subscription.updated dates and unpicks the channel past granted capacity',
  async (status, { web, clock }) => {
    const api = await startApi(web, { billing: testBilling })
    const owner = {
      sub: `978102-${status}`,
      email: `repro-non-paid-${status}@example.com`,
      name: `Repro ${status}`,
    }
    const browser = await signIn(api, owner)
    const owned = await connectEachItsOwnMinute(clock, 5, (n) =>
      seedChannel(api, browser, `UC-repro-${status}-${n}`),
    )
    const userId = await userIdOf(web, owner.email)
    await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))
    await grantBlocks(web, { email: owner.email, blocks: 1 })
    const changedAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 60_000)

    const webhook = await deliverStripeEvent(
      api,
      subscriptionUpdatedEvent({
        userId,
        status,
        price: keptPrice,
        periodEnd,
        created: changedAt,
      }),
    )
    expect(webhook.status).toBe(200)

    const entitlements = (await (
      await browser.fetch('/api/me/entitlements')
    ).json()) as EntitlementsAnswer
    const ends = await web.asUser(userId, (tx) => tx.sql.select().from(proEnds))
    const picks = await web.asUser(userId, (tx) => tx.sql.select().from(proPicks))
    const fifth = entitlements.channels.find(({ channelId }) => channelId === owned[4])

    expect(entitlements.blocks).toBe(0)
    expect(ends).toHaveLength(1)
    expect(picks).toHaveLength(4)
    expect({ tier: fifth?.tier, picked: fifth?.picked, purgeDate: fifth?.purgeDate }).toEqual({
      tier: 'free',
      picked: false,
      purgeDate: new Date(changedAt.getTime() + 30 * 86_400_000).toISOString(),
    })
  },
)
