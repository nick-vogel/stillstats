// Limits: the API uses fake uploads and synthetic reach rows. Nick's walk on a paid channel
// checks live report values and availability. Scan counts describe only this Postgres fixture.
import { createRequire } from 'node:module'
import { expect, vi } from 'vitest'
import { connectedCreator } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { addDays } from '../../../../packages/api-types/src/index.ts'
import { reachHistory, reachHistoryDays } from '../../../../packages/database/src/index.ts'
import {
  databaseUrls,
  seedChannel,
  subscribeOwner,
  test,
} from '../../../../packages/database/test/harness.ts'

const fromApi = createRequire(new URL('../../../../apps/api/package.json', import.meta.url))
const pg = fromApi('pg')
const { sql } = fromApi('drizzle-orm')
const creator = { sub: '705123', name: 'Reader', email: 'reader@example.com' }
function uploads(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    videoId: `upload-${index}`,
    title: `Sample ${index}`,
    publishedAt: '2025-12-01T15:00:00Z',
    creatorContentType: 'videoOnDemand' as const,
    metrics: { engagedViews: 5, views: 6, averageViewPercentage: 50, subscribersGained: 0 },
  }))
}

test('one active upload among 350 reads only its own history', async ({
  web,
  worker,
  transaction,
  clock,
}) => {
  clock.set(new Date('2026-10-07T19:00:00Z'))
  const api = await startApi(web)
  const videos = uploads(350)
  const { channelId, browser } = await connectedCreator(api, creator, 'UC-read-check', videos)
  api.google.setLastProcessedDay('2026-10-04')
  await subscribeOwner(web, worker, channelId)
  const other = await seedChannel(web, worker, 'different-owner')
  const days = Array.from({ length: 180 }, (_, i) => addDays('2026-10-04', -i))
  const sources = [3, 4, 5, 7, 8, 9, 14, 17, 24]
  await worker.forChannel(other, (tx) =>
    tx.sql.insert(reachHistory).values({
      channelId: other,
      videoId: 'upload-0',
      day: days[0],
      trafficSourceType: 5,
      impressions: 900,
      ctr: 0.5,
    }),
  )
  await worker.forChannel(channelId, async (tx) => {
    await tx.sql
      .insert(reachHistoryDays)
      .values(days.map((day) => ({ channelId, day, reportCreatedAt: tx.now })))
    const rows = days.flatMap((day, i) =>
      videos.flatMap(({ videoId }, j) => {
        const codes = j === 0 ? sources : (i + j) % 30 === 0 ? [5] : []
        return codes.map((trafficSourceType) => ({
          channelId,
          videoId,
          day,
          trafficSourceType,
          impressions: 100,
          ctr: 0.1,
        }))
      }),
    )
    await tx.sql.insert(reachHistory).values(rows)
  })

  const admin = new pg.Client({ connectionString: databaseUrls().admin })
  await admin.connect()
  try {
    await admin.query('grant maintain on reach_history to app_test')
    try {
      await transaction.execute(sql`set local role none`)
      await transaction.execute(sql`analyze reach_history`)
    } finally {
      await admin.query('revoke maintain on reach_history from app_test')
    }
  } finally {
    await admin.end()
  }
  const count = async () => {
    const { rows } = await transaction.execute(sql`
      select (seq_tup_read + coalesce(idx_tup_fetch, 0))::integer as n
      from pg_stat_xact_user_tables where relname = 'reach_history'`)
    return rows[0].n
  }
  const path = `/api/channels/${channelId}/videos`
  for (const [window, expected] of [
    ['lifetime', 1620],
    ['last28', 252],
  ] as const) {
    for (const suffix of [`?ids=upload-0&window=${window}`, `/upload-0?window=${window}`]) {
      const before = await count()
      const response = await browser.fetch(path + suffix)
      expect(response.status).toBe(200)
      const answer = await response.json()
      const reach = answer.videos?.[0] ?? answer.history
      expect(reach.impressions).toBe(expected * 100)
      expect(reach.ctr).toBeCloseTo(0.1, 10)
      expect.soft((await count()) - before, suffix).toBe(expected)
    }
  }
}, 30000)

test('omitting ids keeps the original query on a six-upload channel', async ({
  web,
  worker,
  clock,
}) => {
  clock.set(new Date('2026-10-07T19:00:00Z'))
  const api = await startApi(web)
  const videos = uploads(6)
  const { channelId, browser } = await connectedCreator(api, creator, 'UC-list-check', videos)
  api.google.setLastProcessedDay('2026-10-04')
  await subscribeOwner(web, worker, channelId)
  const day = '2026-10-03'
  const other = await seedChannel(web, worker, 'other-list-owner')
  await worker.forChannel(other, (tx) =>
    tx.sql.insert(reachHistory).values({
      channelId: other,
      videoId: 'upload-0',
      day,
      trafficSourceType: 5,
      impressions: 900,
      ctr: 0.5,
    }),
  )
  await worker.forChannel(channelId, async (tx) => {
    await tx.sql.insert(reachHistoryDays).values({ channelId, day, reportCreatedAt: tx.now })
    await tx.sql.insert(reachHistory).values(
      videos.map(({ videoId }) => ({
        channelId,
        videoId,
        day,
        trafficSourceType: 5,
        impressions: 100,
        ctr: 0.1,
      })),
    )
  })
  const queries = vi.spyOn(pg.Client.prototype, 'query')
  try {
    const response = await browser.fetch(`/api/channels/${channelId}/videos?window=lifetime`)
    expect(response.status).toBe(200)
    const answer = await response.json()
    expect(answer.videos.map((video) => video.impressions)).toEqual([100, 100, 100, 100, 100, 100])
    const reads = queries.mock.calls.filter(([query]) =>
      query.text?.includes('from "reach_history"'),
    )
    expect(reads).toHaveLength(1)
    const binds = reads[0][1]
    expect(binds.filter(Array.isArray).map((values) => values.length)).toEqual([6, 6, 6])
    expect(binds.filter((value) => !Array.isArray(value))).toHaveLength(3)
  } finally {
    queries.mockRestore()
  }
})
