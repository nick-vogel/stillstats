// The channel summary's history sums a video's impressions on one day across its traffic sources
// and casts the sum to a 32-bit integer (apps/api/src/channel-history.ts:42), the twin of the cast
// stillstats#803 took out of apps/api/src/video-history.ts.

import { expect } from 'vitest'
import { seedChannel, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import type { ChannelSummaryAnswer } from '../../../../packages/api-types/src/index.ts'
import { reachHistory, reachHistoryDays } from '../../../../packages/database/src/index.ts'
import { subscribeOwner, test } from '../../../../packages/database/test/harness.ts'

const creator = { sub: '803101', email: 'summary-int32@example.com', name: 'A' }
const noonToday = new Date('2026-10-07T19:00:00Z')
const metrics = { engagedViews: 10, views: 10, averageViewPercentage: 50, subscribersGained: 0 }

test('a video whose traffic sources add past a 32-bit integer on one day is answered whole on the summary', async ({
  web,
  worker,
  clock,
}) => {
  clock.set(noonToday)
  const api = await startApi(web)
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-int32')
  api.google.setChannel('UC-int32', {
    createdAt: '2019-03-01T06:00:00Z',
    uploads: [
      {
        videoId: 'v1',
        title: 'A video',
        publishedAt: '2026-01-01T12:00:00Z',
        creatorContentType: 'videoOnDemand',
        metrics,
      },
    ],
    totals: { engagedViews: 1200, views: 3400, estimatedMinutesWatched: 4500 },
  })
  api.google.setLastProcessedDay('2026-10-04')
  const channelId = await seedChannel(api, browser, 'UC-int32')
  await subscribeOwner(web, worker, channelId)
  await worker.forChannel(channelId, async (tx) => {
    const row = { channelId, videoId: 'v1', day: '2026-10-02', ctr: 0.1 }
    await tx.sql.insert(reachHistory).values([
      { ...row, trafficSourceType: 5, impressions: 1_500_000_000 },
      { ...row, trafficSourceType: 8, impressions: 1_500_000_000 },
    ])
    await tx.sql
      .insert(reachHistoryDays)
      .values({ channelId, day: '2026-10-02', reportCreatedAt: tx.now })
  })

  const response = await browser.fetch(
    `/api/channels/${channelId}/summary?window=custom&from=2026-10-01&to=2026-10-04`,
  )
  const body = (await response.json()) as ChannelSummaryAnswer

  expect(response.status).toBe(200)
  expect(body.history).toMatchObject({ impressions: 3_000_000_000, ctr: 0.1 })
})
