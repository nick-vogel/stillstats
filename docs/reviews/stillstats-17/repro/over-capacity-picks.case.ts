// Pre-PR review 4 of stillstats#17, finding 2: over-capacity picks (`tier: 'free', picked: true`)
// left in `pro_picks` after a Pro grant ends while a paid block remains cause Settings to show
// "Take out of Pro" on Free channels and block swapping a Pro channel out for another channel
// (`unpick_pro_channel` silently promotes the oldest over-capacity pick, `PUT` on a still-picked
// Free channel answers `unchanged`, and `PUT` on an unpicked channel answers `409 no_free_slot`).
// Not a test file where it stands. Copy it into apps/api/src/ as a .test.ts, then run from the
// repo root:
//   cp docs/reviews/stillstats-17/repro/over-capacity-picks.case.ts apps/api/src/over-capacity-picks.test.ts
//   pnpm exec vitest run apps/api/src/over-capacity-picks.test.ts
// Red at HEAD 38a1cddd: C5 and C6 stay `picked: true` while Free, unpicking C1 silently promotes
// C5 leaving `slotsInUse: 4`, and picking C6 leaves it Free. Delete the copy afterwards; the
// remediation adds its own tests in packages/database/test/ and apps/api/src/.
import type { EntitlementsAnswer } from '@creator-analytics/api-types'
import { memberships, type WorkerDatabase } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import { deliverStripeEvent, subscriptionCheckoutEvent, testBilling } from '../test/stripe.ts'

const owner = { sub: '994411', email: 'overcap-owner@example.com', name: 'Overcap Owner' }
const adminUser = { sub: '994412', email: 'overcap-admin@example.com', name: 'Overcap Admin' }

async function connectChannels(
  api: StartedApi,
  browser: Awaited<ReturnType<typeof signIn>>,
  worker: WorkerDatabase,
  count: number,
) {
  const owned: string[] = []
  for (let n = 1; n <= count; n++) {
    const before = new Set((await channelsOf(browser)).channels.map(({ id }) => id))
    api.google.pickChannel(`UC-overcap-${n}`)
    await connect(browser)
    const added = (await channelsOf(browser)).channels.find(({ id }) => !before.has(id))
    if (!added) throw new Error('The connect flow connected no channel')
    owned.push(added.id)
  }
  for (const [n, channelId] of owned.entries()) {
    await worker.forChannel(channelId, (tx) =>
      tx.sql
        .update(memberships)
        .set({ createdAt: new Date(Date.UTC(2026, 10, 1, 12, n)) })
        .where(eq(memberships.channelId, channelId)),
    )
  }
  return owned
}

describe('review stillstats-17 round 4 #2: over-capacity picks after a grant ends', () => {
  test('after a grant ends while 1 paid block remains, unpicking C1 frees a slot so the owner can pick C6 back before its purge date', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(new Date('2026-11-27T12:00:00.000Z'))
    const setupApi = await startApi(web, { billing: testBilling })
    await signIn(setupApi, adminUser)
    const adminId = await userIdOf(web, adminUser.email)
    const api = await startApi(web, { billing: testBilling, adminUserIds: new Set([adminId]) })
    const adminBrowser = await signIn(api, adminUser)
    const browser = await signIn(api, owner)
    const owned = await connectChannels(api, browser, worker, 7)
    const userId = await userIdOf(web, owner.email)
    expect((await deliverStripeEvent(api, subscriptionCheckoutEvent({ userId }))).status).toBe(200)
    clock.advance(60_000)
    const created = await adminBrowser.postJson('/api/admin/grants', {
      email: owner.email,
      blocks: 1,
      endsOn: null,
    })
    expect(created.status).toBe(201)
    const grantId = ((await created.json()) as { grants: { id: string }[] }).grants[0]?.id ?? ''
    // Unpick C7 so C1..C6 are Pro and C7 is unpicked Free.
    expect(
      (await browser.fetch(`/api/channels/${owned[6]}/pro-pick`, { method: 'DELETE' })).status,
    ).toBe(200)
    // End the grant: capacity drops from 8 to 4, so C5 and C6 leave Pro with a purge date.
    expect(
      (await adminBrowser.fetch(`/api/admin/grants/${grantId}`, { method: 'DELETE' })).status,
    ).toBe(200)

    const afterEnd = (await (
      await browser.fetch('/api/me/entitlements')
    ).json()) as EntitlementsAnswer
    expect(
      owned.slice(4, 6).map((id) => {
        const entry = afterEnd.channels.find((channel) => channel.channelId === id)
        return entry && { tier: entry.tier, picked: entry.picked }
      }),
    ).toEqual([
      { tier: 'free', picked: false },
      { tier: 'free', picked: false },
    ])

    // Unpick C1 to free slot 4, then pick C6 back to keep its history.
    const unpickedRes = await browser.fetch(`/api/channels/${owned[0]}/pro-pick`, {
      method: 'DELETE',
    })
    expect(unpickedRes.status).toBe(200)
    const unpicked = (await unpickedRes.json()) as EntitlementsAnswer
    expect(unpicked.slotsInUse).toBe(3)

    const pickedC6Res = await browser.fetch(`/api/channels/${owned[5]}/pro-pick`, {
      method: 'PUT',
    })
    expect(pickedC6Res.status).toBe(200)
    const pickedC6 = (await pickedC6Res.json()) as EntitlementsAnswer
    expect(pickedC6.channels.find((channel) => channel.channelId === owned[5])).toMatchObject({
      tier: 'paid',
      picked: true,
      purgeDate: null,
    })
  })
})
