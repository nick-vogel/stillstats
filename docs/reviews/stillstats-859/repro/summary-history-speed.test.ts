// What a warm channel summary asks of Postgres, and how long it takes, on a paid channel with
// stored history (stillstats#859): the rows its history reads return, every statement it sends, and
// its median time inside the API process. It reads through the route alone, so the same file runs
// on the commit before the change and after it. Kept out of the suite like
// docs/reviews/stillstats-831/repro (creator-analytics#1037 runs no timing assertion in CI). Copy
// into apps/api/src/ and run from the repo root (Docker running):
//   pnpm exec vitest run apps/api/src/summary-history-speed.test.ts --silent=false
// Each line: the stored history, the window, the format, the rows of each history read in order,
// the statements of one summary, then the median, the lowest and the highest of 9 warm summaries.
// With REPRO_ANSWERS_DIR set, each last answer goes to a file there, the channel's ID replaced and
// each fraction rounded to 10 digits (the order of a float sum is not fixed), for a diff -r against
// a run on another commit.
// Limits: it reads from the fake Google server on the test machine, with synthetic history, so it
// cannot show what a real channel's summary spends on the production box, whose CPU differs. The
// request timings a week after the release show that. A "statement" is every message sent to
// Postgres while the summary is answered, a transaction's begin, settings and commit included.

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { addDays } from '@creator-analytics/api-types'
import { jobQueue, startJobRunner, webDatabase, workerDatabase } from '@creator-analytics/database'
import { databaseUrls, subscribeOwner } from '@creator-analytics/database/testing'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { expect, test, vi } from 'vitest'
import { seedChannel, signIn } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { timingOfServerTiming } from './cold-cache-walk.ts'

const now = new Date('2026-10-07T19:00:00Z')
const lastDay = '2026-10-04'
const uploadCount = 350
const runs = 9
const contentTypes = ['videoOnDemand', 'shorts', 'videoOnDemand', 'story'] as const

// One upload a week, and history rows from each upload's publish day on, as a real channel has.
const uploads = Array.from({ length: uploadCount }, (_, i) => ({
  videoId: `video-${i + 1}`,
  title: `Upload ${i + 1}`,
  publishedAt: new Date(now.getTime() - (i + 1) * 7 * 24 * 60 * 60 * 1000).toISOString(),
  creatorContentType: contentTypes[i % contentTypes.length] ?? 'videoOnDemand',
  metrics: { engagedViews: i + 1, views: i + 2, averageViewPercentage: 40, subscribersGained: 1 },
}))

const median = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0

const rounded = (_key: string, value: unknown) =>
  typeof value === 'number' && !Number.isInteger(value) ? Number(value.toPrecision(10)) : value

test.each([
  { days: 60, sources: 6 },
  { days: 97, sources: 9 },
])('$days days of $sources traffic sources', { timeout: 120_000 }, async ({ days, sources }) => {
  // Committed rows and an analyze, not the harness's open transaction, so Postgres plans the reads
  // with the statistics a running database has.
  const pool = new pg.Pool({ connectionString: databaseUrls().app })
  const admin = new pg.Pool({ connectionString: databaseUrls().admin })
  const boss = await startJobRunner(pool)
  const options = { jobs: jobQueue(boss), clock: () => now }
  const web = webDatabase(drizzle({ client: pool }), options)
  const worker = workerDatabase(drizzle({ client: pool }), options)
  try {
    const api = await startApi(web, { clock: () => now })
    const name = `summary-speed-${days}`
    const browser = await signIn(api, { sub: `8590${days}`, email: `${name}@example.com`, name })
    api.google.setChannel(`UC-${name}`, { createdAt: '2019-03-01T06:00:00Z', uploads })
    api.google.setLastProcessedDay(lastDay)
    const channelId = await seedChannel(api, browser, `UC-${name}`, { revenue: true })
    await subscribeOwner(web, worker, channelId)
    const firstDay = addDays(lastDay, 1 - days)
    await admin.query(
      `insert into reach_history (channel_id, video_id, day, traffic_source_type, impressions, ctr)
       select $1, 'video-' || v, $2::date + d, (array[3,5,7,14,9,24,4,8,17])[s],
              50 + v + d, 0.01 + ((v * 7 + d * 3 + s) % 90) / 1000.0
       from generate_series(1, $3::int) v, generate_series(0, $4::int - 1) d,
            generate_series(1, $5::int) s
       where $2::date + d >= ($6::timestamptz - v * interval '7 days')::date`,
      [channelId, firstDay, uploadCount, days, sources, now.toISOString()],
    )
    await admin.query(
      `insert into reach_history_days (channel_id, day, report_created_at)
       select $1, $2::date + d, now() from generate_series(0, $3::int - 1) d`,
      [channelId, firstDay, days],
    )
    await admin.query('vacuum analyze reach_history')
    await admin.query('analyze')

    for (const window of ['last28', 'lifetime']) {
      for (const format of ['all', 'short']) {
        const path = `/api/channels/${channelId}/summary?window=${window}&format=${format}`
        const read = async () => {
          const response = await browser.fetch(path)
          expect(response.status).toBe(200)
          return {
            answer: await response.text(),
            timing: timingOfServerTiming(response.headers.get('Server-Timing')),
          }
        }
        await read()
        await read()

        const totals: number[] = []
        let answer = ''
        for (let i = 0; i < runs; i++) {
          const warm = await read()
          expect(warm.timing.reads.filter(({ googleMs }) => googleMs > 0)).toEqual([])
          totals.push(warm.timing.totalMs ?? Number.NaN)
          answer = warm.answer
        }

        // Counted apart from the timed reads, so the count costs them nothing.
        const sent = vi.spyOn(pg.Client.prototype, 'query')
        await read()
        const results = sent.mock.results.map(({ value }) => value)
        const historyReads = sent.mock.calls.flatMap(([query], i) =>
          (query as { text?: string }).text?.includes('from "reach_history"') ? [results[i]] : [],
        )
        const statements = sent.mock.calls.length
        sent.mockRestore()
        const rows = (await Promise.all(historyReads)).map(
          (result) => (result as unknown as pg.QueryResult).rows.length,
        )

        const ms = [median(totals), Math.min(...totals), Math.max(...totals)].map(Math.round)
        console.log(
          `${days}x${sources} ${window} ${format}: rows ${rows.join(' + ')}, statements ${statements}, median ${ms[0]} ms (${ms[1]} to ${ms[2]})`,
        )
        const dir = process.env.REPRO_ANSWERS_DIR
        if (dir) {
          await mkdir(dir, { recursive: true })
          await writeFile(
            join(dir, `${days}x${sources}-${window}-${format}.json`),
            JSON.stringify(JSON.parse(answer.replaceAll(channelId, 'CHANNEL')), rounded, 1),
          )
        }
      }
    }
  } finally {
    await boss.stop({ graceful: false })
    await pool.end()
    await admin.end()
  }
})
