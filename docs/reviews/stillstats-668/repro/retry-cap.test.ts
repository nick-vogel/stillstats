// Adversarial pass on stillstats#668: the retry cap of a joined read (maxCoalescedRetries = 8).
import { setImmediate as nextTurn } from 'node:timers/promises'
import { expect } from 'vitest'
import { eq } from '../../../../apps/api/node_modules/drizzle-orm/index.js'
import { seedChannel, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { memberships, quotaUsage } from '../../../../packages/database/src/index.ts'
import { test } from '../../../../packages/database/test/harness.ts'

const noonToday = new Date('2026-10-07T19:00:00Z')
const young = {
  createdAt: '2026-05-01T12:00:00Z',
  uploads: [],
  totals: { engagedViews: 1, views: 1 },
}

test('A6: two users with units left, queued behind eight users at their limits, ask Google once', async ({
  web,
  worker,
  clock,
}) => {
  clock.set(noonToday)
  const api: any = await startApi(web, { userAnalyticsDailyLimit: 1 })
  const owner = { sub: '980000', email: 'break-668-cap-0@example.com', name: 'Cap 0' }
  const browser = await signIn(api, owner)
  api.google.setChannel('UC-break-668-cap', young)
  const channelId = await seedChannel(api, browser, 'UC-break-668-cap')
  const users = [await userIdOf(web, owner.email)]
  for (let n = 1; n <= 9; n++) {
    const user = { sub: `98000${n}`, email: `break-668-cap-${n}@example.com`, name: `Cap ${n}` }
    await signIn(api, user)
    const userId = await userIdOf(web, user.email)
    await worker.forChannel(channelId, (scope: any) =>
      scope.sql.insert(memberships).values({ channelId, userId, role: 'member' }),
    )
    users.push(userId)
  }
  // Users 0 to 7 spend their one unit. Users 8 and 9 keep theirs.
  for (let n = 0; n < 8; n++) {
    const read = await api.gateway.readScoped(
      (w: any) => web.asUser(users[n], w),
      channelId,
      'channelTotals',
      {
        startDate: '2026-06-01',
        endDate: `2026-06-${String(n + 2).padStart(2, '0')}`,
      },
    )
    expect(read.ok).toBe(true)
  }
  const analyticsUnits = async () => {
    const [row] = await web.asUser('quota-reader', (tx: any) =>
      tx.sql
        .select({ units: quotaUsage.units })
        .from(quotaUsage)
        .where(eq(quotaUsage.api, 'analytics')),
    )
    return row?.units ?? 0
  }

  const req = { startDate: '2026-06-01', endDate: '2026-06-30' }
  const googleBefore = api.google.analyticsRequests.length
  const sharedBefore = await analyticsUnits()

  const inFlight = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let leaderScopes = 0
  const leaderScope = async (work: any) => {
    leaderScopes += 1
    if (leaderScopes === 2) {
      inFlight.resolve()
      await release.promise
    }
    return web.asUser(users[0], work)
  }
  const reads = [api.gateway.readScoped(leaderScope, channelId, 'channelTotals', req)]
  await inFlight.promise
  // Users 1 to 7 join first, in order, then the two with units left.
  for (let n = 1; n <= 9; n++) {
    const checked = Promise.withResolvers<void>()
    let scopes = 0
    const scope = async (work: any) => {
      scopes += 1
      const result = await web.asUser(users[n], work)
      if (scopes === 1) checked.resolve()
      return result
    }
    reads.push(api.gateway.readScoped(scope, channelId, 'channelTotals', req))
    await checked.promise
    await nextTurn()
  }
  release.resolve()
  const results = await Promise.all(reads)

  const outcome = results.map((r: any) => (r.ok ? 'ok' : r.refusal))
  console.log(`A6 outcome ${JSON.stringify(outcome)}`)
  expect(outcome).toEqual([...Array(8).fill('quota_reserved'), 'ok', 'ok'])
  expect({
    googleCalls: api.google.analyticsRequests.length - googleBefore,
    sharedSpent: (await analyticsUnits()) - sharedBefore,
  }).toEqual({ googleCalls: 1, sharedSpent: 1 })
})
