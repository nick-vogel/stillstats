import type { EntitlementsAnswer, RefusalAnswer } from '@creator-analytics/api-types'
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
  inFrontOfStripe,
  seedStripeSubscription,
  subscriptionCheckoutEvent,
  testBilling,
} from '../../../../apps/api/test/stripe.ts'

const owner = {
  sub: '978101',
  email: 'repro-add-unpaid-200@example.com',
  name: 'Repro Add Unpaid',
}
const keptPrice = 'price_test_repro_add_unpaid'
const periodEnd = new Date('2026-12-17T12:00:00.000Z')

test('POST /api/me/blocks refuses with 409 not_subscribed instead of 200 { blocks } when Stripe answers unpaid', async ({
  web,
  clock,
}) => {
  const answeredAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 60_000)
  const api = await startApi(web, {
    billing: testBilling,
    stripeFront: inFrontOfStripe((_req, res) => {
      res.setHeader('date', answeredAt.toUTCString())
      return false
    }),
  })
  const browser = await signIn(api, owner)
  const owned = await connectEachItsOwnMinute(clock, 5, (n) =>
    seedChannel(api, browser, `UC-repro-unpaid-${n}`),
  )
  const userId = await userIdOf(web, owner.email)
  const stripe = api.fakeStripe
  if (!stripe) throw new Error('fakeStripe absent')
  stripe.addPrice({ id: keptPrice, unitAmount: 600, interval: 'month' })
  seedStripeSubscription(stripe, { userId, price: keptPrice, periodEnd })
  stripe.setProration('sub_test_stillstats', 350)
  await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))
  await grantBlocks(web, { email: owner.email, blocks: 1 })
  stripe.addSubscription({
    id: 'sub_test_stillstats',
    customer: 'cus_test_stillstats',
    status: 'unpaid',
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
  const body: unknown = await response.json()
  const entitlements = (await (
    await browser.fetch('/api/me/entitlements')
  ).json()) as EntitlementsAnswer
  const fifth = entitlements.channels.find(({ channelId }) => channelId === owned[4])

  expect(entitlements.blocks).toBe(0)
  expect({ tier: fifth?.tier, picked: fifth?.picked, purgeDate: fifth?.purgeDate }).toEqual({
    tier: 'free',
    picked: false,
    purgeDate: new Date(answeredAt.getTime() + 30 * 86_400_000).toISOString(),
  })
  expect(response.status).toBe(409)
  expect(body).toEqual({ refusal: 'not_subscribed' } satisfies RefusalAnswer)
})
