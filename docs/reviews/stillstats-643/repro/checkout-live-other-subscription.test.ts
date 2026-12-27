// stillstats#643 adversarial pass, the break at the API seam: POST /api/me/checkout finds a live
// paid subscription in Stripe that the stored row does not hold, and records it at once
// (apps/api/src/routes/billing.ts:246-254), stamped at the subscription's own creation. When the
// row holds another subscription that ended after that creation, the record is refused, so the
// user stays Free while Stripe bills them.
import { expect } from 'vitest'
import { seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { testBilling } from '../../../../apps/api/test/stripe.ts'
import { userSubscriptions } from '../../../../packages/database/src/index.ts'
import { recordUserSubscription, test } from '../../../../packages/database/test/harness.ts'

const day = 24 * 60 * 60 * 1000
const owner = { sub: '964729', email: 'break-643@example.com', name: 'An Owner' }

test('a live paid subscription older than the stored ended one is recorded when the user clicks Subscribe', async ({
  web,
  clock,
}) => {
  clock.set(new Date(Math.floor(Date.now() / 1000) * 1000))
  const api = await startApi(web, { billing: testBilling, clock: clock.now })
  const stripe = api.fakeStripe
  if (!stripe) throw new Error('Pro unset')
  stripe.setNow(clock.now())
  const browser = await signIn(api, owner)
  const channelId = await seedChannel(api, browser, 'UC-break-643')
  const userId = await userIdOf(web, owner.email)

  const now = clock.now().getTime()
  const bCreated = new Date(now - 10 * day)
  const cCreated = new Date(now - 10 * day + 60_000)
  const bEnded = new Date(now - 1 * day)
  const metadata = { stillstats_user_id: userId }
  stripe.addSubscription({
    id: 'sub_b',
    customer: 'cus_break',
    status: 'canceled',
    periodStart: bCreated,
    periodEnd: new Date(now + 20 * day),
    canceledAt: bEnded,
    endedAt: bEnded,
    amountPaid: 700,
    metadata,
    price: testBilling.prices.monthly,
  })
  stripe.addSubscription({
    id: 'sub_c',
    customer: 'cus_break',
    periodStart: cCreated,
    periodEnd: new Date(now + 20 * day),
    amountPaid: 700,
    metadata,
    price: testBilling.prices.monthly,
  })
  const event = (
    subscription: string,
    status: string,
    eventCreated: Date,
    purgeAfter: Date | null = null,
  ) =>
    web.asAnonymous((scope) =>
      recordUserSubscription(scope, {
        userId,
        legacyChannelId: null,
        customer: 'cus_break',
        subscription,
        plan: 'monthly',
        status,
        periodEnd: new Date(now + 20 * day),
        quantity: 1,
        purgeAfter,
        eventCreated,
      }),
    )
  await event('sub_b', 'active', bCreated)
  expect(await event('sub_c', 'active', cCreated)).toMatchObject({ outcome: 'other_subscription' })
  await event('sub_b', 'canceled', bEnded, new Date(bEnded.getTime() + 30 * day))

  // The fake indexes a subscription for search a minute after it took it, as Stripe does.
  clock.advance(2 * 60 * 1000)
  stripe.setNow(clock.now())

  const response = await browser.postJson('/api/me/checkout', { plan: 'monthly' })

  expect(response.status).toBe(409)
  expect(await response.json()).toEqual({ refusal: 'already_subscribed' })
  expect(
    await web.asUser(userId, (scope) =>
      scope.sql
        .select({
          subscription: userSubscriptions.stripeSubscriptionId,
          status: userSubscriptions.status,
        })
        .from(userSubscriptions),
    ),
  ).toEqual([{ subscription: 'sub_c', status: 'active' }])
  const entitlements = await (await browser.fetch('/api/me/entitlements')).json()
  expect(entitlements).toMatchObject({ canSubscribe: false, canManage: true, blocks: 1 })
  expect(channelId).toBeTruthy()
})
