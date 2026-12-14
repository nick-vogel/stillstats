// Adversarial repro for stillstats#248, Issues 1 and 2. Each test runs with the comparison on, where
// it fails, and with it off, where it passes. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-248/repro/vitest.config.ts --root .
// Limits: the fake Google server stands in for Google, so these runs cannot show how often the real
// Analytics API answers a revenue report with a 403 for a channel inside the Partner Program, nor
// its real quota accounting. Nick reading his own channel on staging covers those.

import { describe, expect } from 'vitest'
import type { Browser } from '../../../../apps/api/test/browser.ts'
import { channelsOf, connect, giveRevenueConsent, signIn } from '../../../../apps/api/test/flows.ts'
import { type StartedApi, startApi } from '../../../../apps/api/test/start-api.ts'
import type {
  ChannelSummaryAnswer,
  ClientSettingsAnswer,
} from '../../../../packages/api-types/src/index.ts'
import { suiteFlags } from '../../../../packages/api-types/test/testing.ts'
import { quotaUsage, type WebDatabase } from '../../../../packages/database/src/index.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import type { FakeChannel, FakeRevenue } from '../../../../packages/fake-google/src/index.ts'
import { quotaDayOf } from '../../../../packages/youtube-gateway/src/index.ts'

const creator = { sub: '248001', email: 'breaker-248@example.com', name: 'A Breaker' }

// Noon on 2026-10-07 in Pacific Time, so today is 2026-10-07.
const noonToday = new Date('2026-10-07T19:00:00Z')
const hourMs = 60 * 60 * 1000

const channel: FakeChannel = {
  createdAt: '2019-03-01T06:00:00Z',
  uploads: [],
  totals: {
    engagedViews: 1200,
    views: 3400,
    estimatedMinutesWatched: 4500,
    subscribersGained: 46,
    averageViewDuration: 212,
  },
}

const channelRevenue: FakeRevenue = {
  estimatedRevenue: 42.8,
  estimatedAdRevenue: 30.5,
  estimatedRedPartnerRevenue: 4.25,
  days: { '2026-10-03': { estimatedRevenue: 1 } },
}

const comparing = { release_card_comparison: true, release_summary_rhythm: true }
const notComparing = { release_card_comparison: false, release_summary_rhythm: true }

function settingsWithFlags(flags: Record<string, boolean>): ClientSettingsAnswer {
  return {
    environment: 'production',
    version: null,
    commit: null,
    releasePath: null,
    openPanelClientId: null,
    flags: { ...suiteFlags(process.env.STILLSTATS_SUITE_FLAGS), ...flags },
  }
}

async function earningCreator(api: StartedApi, fakeChannel: FakeChannel = channel) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-breaker')
  api.google.setChannel('UC-breaker', fakeChannel)
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('The creator has no connected channel')
  api.google.setRevenue('UC-breaker', channelRevenue)
  api.google.setLastProcessedDay('2026-10-04')
  await giveRevenueConsent(browser, channelId)
  return { browser, channelId }
}

async function readSummary(browser: Browser, channelId: string, query: Record<string, string>) {
  const response = await browser.fetch(
    `/api/channels/${channelId}/summary?${new URLSearchParams(query)}`,
  )
  return { status: response.status, body: (await response.json()) as ChannelSummaryAnswer }
}

function revenueQueriesOf(api: StartedApi) {
  return api.google.analyticsRequests.filter((query) =>
    query.get('metrics')?.includes('estimatedRevenue'),
  )
}

// 90% of the Analytics API's 100,000 queries a day.
const usableAnalyticsQueries = 90_000

async function leaveAnalyticsQueries(web: WebDatabase, left: number) {
  await web.asUser('quota-writer', async (tx) => {
    await tx.sql.insert(quotaUsage).values({
      api: 'analytics',
      quotaDay: quotaDayOf(tx.now),
      units: usableAnalyticsQueries - left,
    })
  })
}

describe.for([
  ['the comparison on', comparing],
  ['the comparison off', notComparing],
] as const)('with %s', ([_name, flags]) => {
  test("a 403 on the earlier revenue read does not answer the range's own revenue reads once their 6 hours are over", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { clientSettings: settingsWithFlags(flags) })
    const { browser, channelId } = await earningCreator(api)
    // Every read lands at noon. The range's own reads are read again 23.9 hours later, so one
    // second past 24 hours only the earlier range's two entries have expired.
    await readSummary(browser, channelId, { window: 'last7' })
    clock.set(new Date(noonToday.getTime() + 23.9 * hourMs))
    await readSummary(browser, channelId, { window: 'last7' })
    clock.set(new Date(noonToday.getTime() + 24 * hourMs + 1000))
    api.google.setPartnerProgram('UC-breaker', false)
    const during = await readSummary(browser, channelId, { window: 'last7' })
    // Google answers revenue again, as after a 403 that was not about the Partner Program.
    api.google.setPartnerProgram('UC-breaker', true)
    // 6.6 hours after the range's own revenue was read: its entries are over, the earlier one's
    // 24 hours are not.
    clock.set(new Date(noonToday.getTime() + 30.5 * hourMs))
    const revenueQueriesBefore = revenueQueriesOf(api).length

    const after = await readSummary(browser, channelId, { window: 'last7' })

    expect(during.body.revenue).toMatchObject({ estimatedRevenue: 42.8 })
    expect(after.status).toBe(200)
    expect(after.body.revenue).toMatchObject({ estimatedRevenue: 42.8 })
    expect(revenueQueriesOf(api).length - revenueQueriesBefore).toBeGreaterThan(0)
  })

  test("a cold summary lands when the Analytics quota left covers exactly the summary's own six queries", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { clientSettings: settingsWithFlags(flags) })
    const { browser, channelId } = await earningCreator(api)
    await leaveAnalyticsQueries(web, 6)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.revenue).toMatchObject({ estimatedRevenue: 42.8 })
  })
})
