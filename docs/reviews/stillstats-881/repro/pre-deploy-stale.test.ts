import { readCache, type WebDatabase } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import {
  channelsOf,
  connect,
  giveRevenueConsent,
  signIn,
  userIdOf,
} from '../../../../apps/api/test/flows.ts'
import { type StartedApi, startApi } from '../../../../apps/api/test/start-api.ts'

const hourMs = 60 * 60 * 1000
const creator = { sub: '881001', email: 'repro-881@example.com', name: 'Repro 881' }

const fivePrefixes = [
  'earlierChannelTotals',
  'earlierChannelDailySeries',
  'earlierChannelRevenue',
  'earlierChannelDailyRevenue',
  'endedYearTotals',
]

async function setupChannel(web: WebDatabase, api: StartedApi) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-881')
  api.google.setChannel('UC-881', {
    createdAt: '2020-01-01T00:00:00Z',
    uploads: [
      {
        videoId: 'v-881-1',
        title: 'Video 1',
        publishedAt: '2025-05-01T12:00:00Z',
        duration: 'PT5M',
      },
    ],
  })
  api.google.setLastProcessedDay('2026-10-04')
  api.google.setRevenue('UC-881', {
    estimatedRevenue: 123.45,
    estimatedAdRevenue: 100,
    estimatedRedPartnerRevenue: 23.45,
  })
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('expected channel')
  await giveRevenueConsent(browser, channelId)
  const userId = await userIdOf(web, creator.email)
  const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
  return { browser, channelId, runScope }
}

async function setPreDeployExpiry(
  runScope: <T>(work: Parameters<WebDatabase['asUser']>[1]) => Promise<T>,
  channelId: string,
  expiresAt: Date,
) {
  await runScope(async (tx) => {
    const rows = await tx.sql
      .select({ key: readCache.key })
      .from(readCache)
      .where(eq(readCache.channelId, channelId))
    for (const { key } of rows) {
      if (fivePrefixes.some((prefix) => key.startsWith(prefix))) {
        await tx.sql.update(readCache).set({ expiresAt }).where(eq(readCache.key, key))
      }
    }
  })
}

describe('stillstats#881 repro: pre-deploy 24h rows answered stale without staleWindowMs', () => {
  test('a read without staleWindowMs waits on Google past its 23h window even on a pre-deploy 24h row', async ({
    web,
    clock,
  }) => {
    const t0 = new Date('2026-10-07T19:00:00Z')
    clock.set(t0)
    const api = await startApi(web)
    const { browser, channelId, runScope } = await setupChannel(web, api)

    expect((await browser.fetch(`/api/channels/${channelId}/summary?window=last7`)).status).toBe(
      200,
    )
    expect((await browser.fetch(`/api/channels/${channelId}/year-report?year=2025`)).status).toBe(
      200,
    )
    await setPreDeployExpiry(runScope, channelId, new Date(t0.getTime() + 24 * hourMs))

    clock.set(new Date(t0.getTime() + 23.5 * hourMs))
    const scopedResult = await api.gateway.readScoped(runScope, channelId, 'earlierChannelTotals', {
      startDate: '2026-09-21',
      endDate: '2026-09-27',
    })
    const yrRes = await browser.fetch(`/api/channels/${channelId}/year-report?year=2025`)
    const yrTiming = yrRes.headers.get('Server-Timing') ?? ''
    await api.gateway.refreshesSettled()

    expect(scopedResult.ok && scopedResult.fromCache).toBe(false)
    expect(yrTiming).not.toContain('endedYearTotals stale')
    expect(yrTiming).not.toContain('earlierChannelRevenue stale')
  })

  test('pre-deploy 24h earlier revenue rows do not bypass probeMissGroup when the channel left YPP', async ({
    web,
    clock,
  }) => {
    const t0 = new Date('2026-10-07T19:00:00Z')
    clock.set(t0)
    const api = await startApi(web)
    const { browser, channelId, runScope } = await setupChannel(web, api)

    expect((await browser.fetch(`/api/channels/${channelId}/summary?window=last7`)).status).toBe(
      200,
    )
    await setPreDeployExpiry(runScope, channelId, new Date(t0.getTime() + 24 * hourMs))

    api.google.setPartnerProgram('UC-881', false)
    clock.set(new Date(t0.getTime() + 23.5 * hourMs))
    const before = api.google.analyticsRequests.length
    const res = await browser.fetch(`/api/channels/${channelId}/summary?window=last7`)
    const body = (await res.json()) as {
      revenue: unknown
      earlier?: { totals?: { revenue?: unknown } }
    }
    await api.gateway.refreshesSettled()
    const revCalls = api.google.analyticsRequests
      .slice(before)
      .filter((q) => (q.get('metrics') ?? '').includes('estimatedRevenue'))

    expect(body.revenue).toEqual({ refusal: 'not_monetized' })
    expect(body.earlier?.totals?.revenue).toEqual({ refusal: 'not_monetized' })
    expect(revCalls).toHaveLength(1)
  })
})
