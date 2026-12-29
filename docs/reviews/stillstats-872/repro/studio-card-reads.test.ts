// The Google calls and the time of the Studio card's two list reads on a cold cache: the video's own
// lifetime figure, asked for with `ids`, then the 10 newest of its format in their first 7 days
// (stillstats#872). Run it from the repo root with Docker running, at the commit to measure:
//   pnpm exec vitest run --config docs/reviews/stillstats-872/repro/vitest.config.ts
// For the code before the change, put main's product code in place first, and take it back after:
//   git checkout <main's commit> -- apps packages
//   git checkout HEAD -- apps packages
// RUNS sets how many cold cards it times, 9 by default. PRODUCT_API names another product-api.ts to
// read with, such as a released extension's, written out of its tag.
// Limits: the fake Google holds each read for a fixed time, so this shows which reads the answer
// waits for, not what a real card waits. The times are production's medians of Google's own time for
// each read, from the request timings of 14 to 27 December 2026, taken from stillstats#872 and the
// bench its design was tested with: n=40 to 49 for the first list's reads, n=395 for the daily rows.
// The uploads and the channel's name stay cached, as they do between cards. The harness runs every
// scope on one connection, so database work that production runs side by side takes turns here.
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { expect } from 'vitest'
import { seedChannel, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { readCache } from '../../../../packages/database/src/index.ts'
import { subscribeOwner, test } from '../../../../packages/database/test/harness.ts'

const runs = Number(process.env.RUNS ?? 9)
const uploadCount = 350
const now = new Date('2026-10-07T19:00:00Z')
const dayMs = 24 * 60 * 60 * 1000

/** A report query's read name, and how long the fake Google holds it, in milliseconds. */
function heldReadOf({ searchParams }: URL): [name: string, ms: number] {
  const dimensions = searchParams.get('dimensions') ?? ''
  const byDay = dimensions === 'video,day'
  if (searchParams.get('metrics')?.includes('estimatedRevenue'))
    return byDay ? ['videoDailyRevenueRows', 293] : ['videoRevenue', 1011]
  if (dimensions === 'video,creatorContentType') return ['videoContentTypes', 177]
  if (byDay) return ['videoDailyRows', 186]
  if (dimensions === 'video') return ['videoMetrics', 272]
  if (dimensions === 'day') return ['lastProcessedDay', 271]
  throw new Error(`No held time for a read by "${dimensions}"`)
}

/** Upload n of 350, one every 3.3 days, with one day of numbers. */
function upload(n: number) {
  const publishedAt = new Date(now.getTime() - n * 3.3 * dayMs)
  return {
    videoId: `video-${n}`,
    title: `Upload ${n}`,
    publishedAt: publishedAt.toISOString(),
    metrics: {
      engagedViews: n * 10,
      views: n * 20,
      averageViewPercentage: 40,
      subscribersGained: n,
      estimatedMinutesWatched: n * 30,
      estimatedRevenue: n / 100,
    },
    days: [
      {
        day: new Date(publishedAt.getTime() - 7 * 60 * 60 * 1000).toISOString().slice(0, 10),
        engagedViews: n,
        views: n * 2,
        estimatedRevenue: n / 100,
      },
    ],
  }
}

const medianOf = (times: number[]) =>
  Math.round(times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)] ?? Number.NaN)

function countsOf(names: string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1
  return counts
}

test('the two reads of a cold Studio card', { timeout: 120_000 }, async ({
  web,
  worker,
  clock,
}) => {
  const { createProductApi } = await import(
    process.env.PRODUCT_API
      ? pathToFileURL(process.env.PRODUCT_API).href
      : '../../../../apps/extension/src/product-api.ts'
  )
  clock.set(now)
  const api = await startApi(web)
  const browser = await signIn(api, {
    sub: '872001',
    email: 'card-reader@example.com',
    name: 'A Card Reader',
  })
  const youtubeChannelId = 'UC-card-reader'
  api.google.setChannel(youtubeChannelId, {
    createdAt: '2019-03-01T06:00:00Z',
    uploads: Array.from({ length: uploadCount }, (_, i) => upload(i + 1)),
  })
  api.google.setLastProcessedDay('2026-10-04')
  const channelId = await seedChannel(api, browser, youtubeChannelId, { revenue: true })
  await subscribeOwner(web, worker, channelId)
  const own = { youtubeChannelId, ids: ['video-2'], window: 'lifetime' }
  const newest = { youtubeChannelId, format: 'video', newest: 10, window: 'first7' }
  const cardReader = () =>
    createProductApi({
      origin: '',
      fetch: (path: string) => browser.fetch(path),
      now: () => Date.now(),
    })
  expect((await cardReader().readVideos(own)).state).toBe('read')

  let calls: string[] = []
  api.google.onYouTubeApiRequest(async (url) => {
    const [name, ms] = heldReadOf(url)
    calls.push(name)
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
  const times = { first: [] as number[], second: [] as number[], both: [] as number[] }
  const seen = { first: new Set<string>(), second: new Set<string>() }
  let revenue: unknown
  try {
    for (let run = 0; run < runs; run++) {
      const cached = await worker.forChannel(channelId, (tx) =>
        tx.sql.select({ key: readCache.key }).from(readCache),
      )
      expect(cached.some(({ key }) => key.startsWith('uploads'))).toBe(true)
      await worker.forChannel(channelId, async (tx) => {
        const kept = await tx.sql.select().from(readCache)
        await tx.sql.delete(readCache)
        const between = kept.filter(({ key }) => /^(uploads|channelSnippet)/.test(key))
        await tx.sql.insert(readCache).values(between)
      })
      const card = cardReader()
      await card.readChannels()

      calls = []
      const started = performance.now()
      const figure = await card.readVideos(own)
      const answered = performance.now()
      seen.first.add(JSON.stringify(countsOf(calls)))
      calls = []
      const comparison = await card.readVideos(newest)
      const ended = performance.now()
      seen.second.add(JSON.stringify(countsOf(calls)))

      expect([figure.state, comparison.state]).toEqual(['read', 'read'])
      expect(figure.answer.videos.map(({ engagedViews }) => engagedViews)).toEqual([20])
      expect(comparison.answer.videos).toHaveLength(10)
      revenue = [figure.answer.revenue, comparison.answer.revenue]
      times.first.push(answered - started)
      times.second.push(ended - answered)
      times.both.push(ended - started)
    }
  } finally {
    api.google.onYouTubeApiRequest(null)
  }
  console.log(
    JSON.stringify(
      {
        uploads: uploadCount,
        runs,
        calls: { first: [...seen.first], second: [...seen.second] },
        medianMs: {
          first: medianOf(times.first),
          second: medianOf(times.second),
          both: medianOf(times.both),
        },
        revenue,
      },
      null,
      2,
    ),
  )
})
