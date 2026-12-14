// Limits: these tests stand in for Google with packages/fake-google, so they cannot observe live
// YouTube quota enforcement, real API latency or real OAuth tokens. The human step is Nick signing
// in on the deployed product and reading his own channel.
import { connections, quotaUsage, readCache } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { quotaDayOf } from '@creator-analytics/youtube-gateway'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'

const creator = { sub: '3091001', email: 'gateway-scoped@example.com', name: 'Gateway Scoped' }
const outsider = { sub: '3091002', email: 'gateway-outsider@example.com', name: 'Gateway Outsider' }
const noonToday = new Date('2026-10-07T19:00:00Z')
const usableAnalyticsUnits = 90_000

describe('scoped YouTube gateway reads: quota, coalescing, pipelining and readCached', () => {
  test('a post-wave database failure keeps the answered call counted against the 90% cap', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-post-db-fail'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Post DB Fail',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
      days: { '2026-10-01': { engagedViews: 5, views: 10 } },
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    // Leave 2 usable Analytics units remaining today.
    await web.asUser(userId, (tx) =>
      tx.sql
        .insert(quotaUsage)
        .values({
          api: 'analytics',
          quotaDay: quotaDayOf(noonToday),
          units: usableAnalyticsUnits - 2,
        })
        .onConflictDoUpdate({
          target: [quotaUsage.api, quotaUsage.quotaDay],
          set: { units: usableAnalyticsUnits - 2 },
        }),
    )

    // Fail the 4th scope call (post-wave DB write) after Google already answered wave 1.
    let scopeCalls = 0
    const failingPostScope = <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
      scopeCalls += 1
      if (scopeCalls === 4) return Promise.reject(new Error('simulated post-wave db error'))
      return web.asUser(userId, work)
    }
    const okScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
    const range = { startDate: '2026-09-10', endDate: '2026-10-03' }

    await expect(
      api.gateway.readScoped(failingPostScope, channelId, 'channelTotals', range),
    ).rejects.toThrow('simulated post-wave db error')

    // Only 1 usable unit remains (wave 1 answered at Google); two more calls cannot both succeed.
    const [r1, r2] = await api.gateway.readManyScoped(okScope, channelId, [
      { name: 'channelDailySeries', request: range },
      { name: 'channelCountries', request: range },
    ] as const)

    expect([r1, r2].filter((r) => r.ok)).toHaveLength(1)
    expect([r1, r2].filter((r) => !r.ok && r.refusal === 'quota_reserved')).toHaveLength(1)
  })

  test('a pipelined videos.list failure during multi-page uploads produces no unhandled rejection', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-pipelined-uploads'
    const manyUploads = Array.from({ length: 110 }, (_, i) => ({
      videoId: `vid-${String(i).padStart(3, '0')}`,
      title: `Video ${i}`,
      publishedAt: '2026-09-01T12:00:00Z',
      duration: 'PT2M',
    }))
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Pipelined',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: manyUploads,
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    // Leave 3 Data API units: channels.list (1) + playlistItems page 1 (2) + page 2 (3), so the
    // pipelined videos.list batch rejects with quota_reserved while page 2 is still running.
    await web.asUser(userId, (tx) =>
      tx.sql
        .insert(quotaUsage)
        .values({ api: 'data', quotaDay: quotaDayOf(noonToday), units: 9_000 - 3 })
        .onConflictDoUpdate({
          target: [quotaUsage.api, quotaUsage.quotaDay],
          set: { units: 9_000 - 3 },
        }),
    )

    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)
    try {
      const result = await api.gateway.readScoped(
        (work) => web.asUser(userId, work),
        channelId,
        'uploads',
        {},
      )
      expect(result).toEqual({ ok: false, refusal: 'quota_reserved' })
      await new Promise((resolve) => setTimeout(resolve, 25))
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  test('concurrent cold readScoped calls coalesce into a single Google call', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-coalesce'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Coalesced',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
      days: { '2026-10-01': { engagedViews: 42, views: 84 } },
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    const before = api.google.analyticsRequests.length
    const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
    const req = { startDate: '2026-09-10', endDate: '2026-10-03' }

    const [a, b, c] = await Promise.all([
      api.gateway.readScoped(runScope, channelId, 'channelTotals', req),
      api.gateway.readScoped(runScope, channelId, 'channelTotals', req),
      api.gateway.readScoped(runScope, channelId, 'channelTotals', req),
    ])

    expect(a.ok && b.ok && c.ok).toBe(true)
    expect(api.google.analyticsRequests.length - before).toBe(1)
  })

  test("a non-member cannot join a member's active coalesced flight and gets not_connected", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)

    const creatorBrowser = await signIn(api, creator)
    api.google.pickChannel('UC-rls-member')
    api.google.setChannel('UC-rls-member', {
      title: 'Member Channel',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
      totals: { engagedViews: 42, views: 84, estimatedMinutesWatched: 120 },
    })
    await connect(creatorBrowser)
    const creatorChannelId = (await channelsOf(creatorBrowser)).channels[0]?.id
    if (!creatorChannelId) throw new Error('expected creator channel')
    const creatorId = await userIdOf(web, creator.email)

    const outsiderBrowser = await signIn(api, outsider)
    api.google.pickChannel('UC-rls-outsider')
    api.google.setChannel('UC-rls-outsider', {
      title: 'Outsider Channel',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
      totals: { engagedViews: 7, views: 14, estimatedMinutesWatched: 20 },
    })
    await connect(outsiderBrowser)
    const outsiderChannelId = (await channelsOf(outsiderBrowser)).channels[0]?.id
    if (!outsiderChannelId) throw new Error('expected outsider channel')
    const outsiderId = await userIdOf(web, outsider.email)

    // Hold the member's Google call open so the flight stays registered in `inFlight` while the
    // non-member requests the exact same channel + read + range.
    let markArrived = () => {}
    const arrived = new Promise<void>((resolve) => {
      markArrived = resolve
    })
    let releaseGoogle = () => {}
    const released = new Promise<void>((resolve) => {
      releaseGoogle = resolve
    })
    let heldFirst = false
    api.google.onYouTubeApiRequest(async () => {
      if (!heldFirst) {
        heldFirst = true
        markArrived()
        await released
      }
    })

    try {
      const req = { startDate: '2026-09-10', endDate: '2026-10-03' }
      const before = api.google.analyticsRequests.length

      const memberFlight = api.gateway.readScoped(
        (work) => web.asUser(creatorId, work),
        creatorChannelId,
        'channelTotals',
        req,
      )
      await arrived

      // While the member's flight is open, the non-member must be refused immediately by RLS.
      const refused = await api.gateway.readScoped(
        (work) => web.asUser(outsiderId, work),
        creatorChannelId,
        'channelTotals',
        req,
      )
      expect(refused).toEqual({ ok: false, refusal: 'not_connected' })

      releaseGoogle()
      const memberResult = await memberFlight
      expect(memberResult).toMatchObject({ ok: true, value: { engagedViews: 42 } })
      expect(api.google.analyticsRequests.length - before).toBe(1)

      // The non-member still reads their own seeded channel normally.
      const ownResult = await api.gateway.readScoped(
        (work) => web.asUser(outsiderId, work),
        outsiderChannelId,
        'channelTotals',
        req,
      )
      expect(ownResult).toMatchObject({ ok: true, value: { engagedViews: 7 } })
    } finally {
      api.google.onYouTubeApiRequest(null)
    }
  })

  test('readCached serves fresh cached entries and excludes expired entries and revoked connections', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    api.google.pickChannel('UC-cached-active')
    api.google.setChannel('UC-cached-active', {
      title: 'Active Title',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)
    api.google.pickChannel('UC-cached-revoked')
    api.google.setChannel('UC-cached-revoked', {
      title: 'Revoked Title',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)

    const { channels } = await channelsOf(browser)
    const activeId = channels.find((c) => c.youtubeChannelId === 'UC-cached-active')?.id
    const revokedId = channels.find((c) => c.youtubeChannelId === 'UC-cached-revoked')?.id
    if (!activeId || !revokedId) throw new Error('expected both channels')
    const userId = await userIdOf(web, creator.email)

    await web.asUser(userId, (tx) =>
      tx.sql
        .update(connections)
        .set({ status: 'revoked' })
        .where(eq(connections.channelId, revokedId)),
    )

    const hits = await web.asUser(userId, (tx) =>
      api.gateway.readCached(tx, [activeId, revokedId], 'channelSnippet', {}),
    )
    expect(hits.get(activeId)?.title).toBe('Active Title')
    expect(hits.has(revokedId)).toBe(false)

    await web.asUser(userId, (tx) =>
      tx.sql
        .update(readCache)
        .set({ expiresAt: new Date(noonToday.getTime() - 1000) })
        .where(eq(readCache.channelId, activeId)),
    )
    const afterExpiry = await web.asUser(userId, (tx) =>
      api.gateway.readCached(tx, [activeId], 'channelSnippet', {}),
    )
    expect(afterExpiry.size).toBe(0)
  })

  test('readManyScoped with gateMiss stops before calling Google for remaining misses when the gate fails', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-gate-miss'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Gate Miss',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    api.google.failAnalytics(500)
    const before = api.google.analyticsRequests.length
    const range = { startDate: '2026-09-10', endDate: '2026-10-03' }

    const [totals, series] = await api.gateway.readManyScoped(
      (work) => web.asUser(userId, work),
      channelId,
      [
        { name: 'channelTotals', request: range },
        { name: 'channelDailySeries', request: range },
      ] as const,
      { gateMiss: 'channelTotals' },
    )

    expect(totals).toEqual({ ok: false, refusal: 'google_failed' })
    expect(series).toEqual({ ok: false, refusal: 'google_failed' })
    expect(api.google.analyticsRequests.length - before).toBe(1)
  })

  test('readManyScoped with optionalMisses calls Google for them only after every other miss, so they spend only the quota left', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-optional-miss'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Optional Miss',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)
    await web.asUser('quota-writer', (tx) =>
      tx.sql.insert(quotaUsage).values({
        api: 'analytics',
        quotaDay: quotaDayOf(tx.now),
        units: usableAnalyticsUnits - 1,
      }),
    )
    const range = { startDate: '2026-10-01', endDate: '2026-10-03' }
    const earlierRange = { startDate: '2026-09-28', endDate: '2026-09-30' }

    // The optional read comes first in the batch, where it would take the one unit left.
    const [earlier, totals] = await api.gateway.readManyScoped(
      (work) => web.asUser(userId, work),
      channelId,
      [
        { name: 'earlierChannelTotals', request: earlierRange },
        { name: 'channelTotals', request: range },
      ] as const,
      { optionalMisses: new Set(['earlierChannelTotals']) },
    )

    expect([totals.ok, earlier]).toEqual([true, { ok: false, refusal: 'quota_reserved' }])
  })

  test('a leader scope failure does not fail an authorized follower waiting on the same flight', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-leader-fail'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Leader Fail',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
      days: { '2026-10-01': { engagedViews: 19, views: 38 } },
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    let leaderCalls = 0
    const leaderScope = <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
      leaderCalls += 1
      if (leaderCalls === 4) return Promise.reject(new Error('leader post-wave failure'))
      return web.asUser(userId, work)
    }
    const followerScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
    const range = { startDate: '2026-09-10', endDate: '2026-10-03' }

    const [leader, follower] = await Promise.allSettled([
      api.gateway.readScoped(leaderScope, channelId, 'channelTotals', range),
      api.gateway.readScoped(followerScope, channelId, 'channelTotals', range),
    ])

    expect(leader.status).toBe('rejected')
    expect(follower.status).toBe('fulfilled')
    if (follower.status === 'fulfilled') {
      expect(follower.value.ok).toBe(true)
    }
  })

  test('revoking revenue consent mid-flight only refuses monetary reads in a mixed wave', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-mixed-wave-revoke'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Mixed Wave',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
      days: { '2026-10-01': { engagedViews: 12, views: 24 } },
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    const grantedAt = noonToday.toISOString()
    // Grant the monetary scope so Step 1 (cache lookup) allows both reads into the wave.
    await web.asUser(userId, (tx) =>
      tx.sql
        .update(connections)
        .set({
          scopes: [
            { name: 'youtube.readonly', grantedAt },
            { name: 'yt-analytics.readonly', grantedAt },
            { name: 'yt-analytics-monetary.readonly', grantedAt },
          ],
        })
        .where(eq(connections.channelId, channelId)),
    )

    // Drop monetary scope right after Step 1 finishes, before wave authority runs.
    let scopeCalls = 0
    const revokingScope = async <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
      scopeCalls += 1
      if (scopeCalls === 2) {
        await web.asUser(userId, (tx) =>
          tx.sql
            .update(connections)
            .set({
              scopes: [
                { name: 'youtube.readonly', grantedAt },
                { name: 'yt-analytics.readonly', grantedAt },
              ],
            })
            .where(eq(connections.channelId, channelId)),
        )
      }
      return web.asUser(userId, work)
    }

    const range = { startDate: '2026-09-10', endDate: '2026-10-03' }
    const [totals, revenue] = await api.gateway.readManyScoped(revokingScope, channelId, [
      { name: 'channelTotals', request: range },
      { name: 'channelRevenue', request: range },
    ] as const)

    expect(totals.ok).toBe(true)
    expect(revenue).toEqual({ ok: false, refusal: 'consent_missing' })
  })

  test('an unexpected error in one wave read preserves sibling answered quota and refunds unused units', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-unexpected-wave-err'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Unexpected Wave Error',
      createdAt: '2020-01-01T00:00:00Z',
      days: { '2026-10-01': { engagedViews: 7, views: 14 } },
      uploads: Array.from({ length: 60 }, (_, i) => ({
        videoId: `ue-${i}`,
        title: `Video ${i}`,
        publishedAt: '2026-09-01T12:00:00Z',
        duration: 'PT2M',
      })),
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    // Scope calls: 1 = cache lookup, 2 = token vault load, 3 = pre-wave reserve,
    // 4 = uploads' extra reserveQuota (throws unexpected error while sibling channelTotals runs).
    let scopeCalls = 0
    const failingMidWaveScope = <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
      scopeCalls += 1
      if (scopeCalls === 4) return Promise.reject(new Error('mid-wave reserve db failure'))
      return web.asUser(userId, work)
    }

    const range = { startDate: '2026-09-10', endDate: '2026-10-03' }
    await expect(
      api.gateway.readManyScoped(failingMidWaveScope, channelId, [
        { name: 'channelTotals', request: range },
        { name: 'uploads', request: {} },
      ] as const),
    ).rejects.toThrow('mid-wave reserve db failure')

    // Sibling `channelTotals` answered at Google, so its 1 Analytics unit stays recorded.
    const [analyticsUsage] = await web.asUser(userId, (tx) =>
      tx.sql
        .select({ units: quotaUsage.units })
        .from(quotaUsage)
        .where(eq(quotaUsage.api, 'analytics')),
    )
    expect(analyticsUsage).toEqual({ units: 1 })
  })

  test('a failed quota refund after a wave error reports the refund error to the reporter', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const youtubeChannelId = 'UC-refund-fail'
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Refund Fail',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: Array.from({ length: 60 }, (_, i) => ({
        videoId: `rf-${i}`,
        title: `Video ${i}`,
        publishedAt: '2026-09-01T12:00:00Z',
        duration: 'PT2M',
      })),
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')
    const userId = await userIdOf(web, creator.email)

    // Drop Analytics so channelTotals goes unanswered (creating a 1-unit refund), then fail scope 4
    // (uploads' extra reserveQuota) and scope 5 (the error-path refund scope).
    api.google.dropAnalyticsApi()
    const refundFailure = new Error('refund db down')
    let scopeCalls = 0
    const failingRefundScope = <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
      scopeCalls += 1
      if (scopeCalls === 4) return Promise.reject(new Error('mid-wave failure'))
      if (scopeCalls === 5) return Promise.reject(refundFailure)
      return web.asUser(userId, work)
    }

    const range = { startDate: '2026-09-10', endDate: '2026-10-03' }
    await expect(
      api.gateway.readManyScoped(failingRefundScope, channelId, [
        { name: 'channelTotals', request: range },
        { name: 'uploads', request: {} },
      ] as const),
    ).rejects.toThrow('mid-wave failure')

    expect(api.reporter.reports).toContainEqual(
      expect.objectContaining({
        error: refundFailure,
      }),
    )
  })
})
