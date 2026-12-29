// stillstats#868: what a list asked for one video, and a video's own page, read of a paid channel's
// stored history, and the time each warm request takes. Kept out of the suite like
// docs/reviews/stillstats-831/repro (creator-analytics#1037 runs no timing assertion in CI). Copy
// into apps/api/src/ and run from the repo root (Docker running):
//   pnpm exec vitest run apps/api/src/history-for-asked-videos.test.ts --silent=false
// It seeds 350 sample uploads, one a week, on real connections and committed rows, and prints a line
// per history and request: the median of RUNS warm totals (default 15) by Server-Timing, after 10
// unmeasured ones, the rows the history query answered, and from EXPLAIN (ANALYZE) of that query,
// with the parameters the request sent and in the same user's scope, the rows it scanned and its
// scan nodes.
// With REPRO_ANSWERS_DIR set, each request's answer goes there with fractions at 10 digits, since a
// float sum depends on the order its rows are read in, for a diff -r against a run on another commit.
// For the base, first run
//   git checkout origin/main -- apps/api/src/video-history.ts apps/api/src/video-list.ts
// On 60 days of 6 sources (124,176 rows), base then head, the medians of 15 at a load average of 9:
// a list asked for one video 52 then 12 ms in the last 28 days and 66 then 11 ms in lifetime, and
// that video's page 18 then 9 ms and 45 then 13 ms. The query scanned 58,332 then 168 rows, and
// 124,176 then 360. All 70 answers were the same (2026-12-28).
// Limits: a fake Google server and a Postgres container on the test machine, so it cannot show the
// time a real channel's request spends in production, or its plan on a cold disk. Every upload has
// a row from every source on every day after its publish day, more than a real channel stores. The
// staging cold-cache walk (`pnpm cold-cache-walk`) measures a real channel.

import { mkdir, writeFile } from 'node:fs/promises'
import { loadavg } from 'node:os'
import { join } from 'node:path'
import { addDays, sponsorReportFigures } from '@creator-analytics/api-types'
import { jobQueue, startJobRunner, webDatabase, workerDatabase } from '@creator-analytics/database'
import { databaseUrls, subscribeOwner } from '@creator-analytics/database/testing'
import type { FakeUpload } from '@creator-analytics/fake-google'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { expect, test } from 'vitest'
import { seedChannel, signIn } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { timingOfServerTiming } from './cold-cache-walk.ts'

const runs = Number(process.env.RUNS ?? 15)
const now = new Date('2026-10-07T19:00:00Z')
const newestDay = '2026-10-04'
const dayMs = 24 * 60 * 60 * 1000
const uploadCount = 350
const sourceCodes = [3, 5, 7, 14, 9, 24, 4, 8, 17]
const idOf = (n: number) => `video-${String(n).padStart(4, '0')}`

/** Upload n, published n weeks before now. */
const uploads = Array.from({ length: uploadCount }, (_, i): FakeUpload => {
  const n = i + 1
  return {
    videoId: idOf(n),
    title: `Upload ${n}`,
    publishedAt: new Date(now.getTime() - n * 7 * dayMs).toISOString(),
    metrics: {
      engagedViews: n * 10,
      views: n * 20,
      averageViewPercentage: 40,
      subscribersGained: n,
      estimatedMinutesWatched: n * 30,
    },
  }
})

interface HistoryQuery {
  text: string
  values: unknown[]
  rows: number
}

/** Every history query the pool's clients ran since the list was last emptied. */
const historyQueries: HistoryQuery[] = []

class RecordingClient extends pg.Client {
  // biome-ignore lint/suspicious/noExplicitAny: pg's query has nine overloads, all passed through.
  override query(...args: any[]): any {
    const [config, values] = args
    // biome-ignore lint/suspicious/noExplicitAny: as above.
    const answer = (super.query as any)(...args)
    const text: unknown = typeof config === 'string' ? config : config?.text
    if (typeof text === 'string' && text.includes('from "reach_history" ')) {
      const query: HistoryQuery = { text, values: values ?? config.values, rows: 0 }
      historyQueries.push(query)
      answer?.then?.(
        (result: pg.QueryResult) => {
          query.rows = result.rows.length
        },
        () => {},
      )
    }
    return answer
  }
}

interface PlanNode {
  'Node Type': string
  'Relation Name'?: string
  'Index Name'?: string
  'Actual Rows'?: number
  'Actual Loops'?: number
  'Rows Removed by Filter'?: number
  'Rows Removed by Index Recheck'?: number
  Plans?: PlanNode[]
}

const nodesOf = (node: PlanNode): PlanNode[] => [node, ...(node.Plans ?? []).flatMap(nodesOf)]

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN
}

const tenDigits = (body: string) =>
  JSON.stringify(
    JSON.parse(body),
    (_, value) =>
      typeof value === 'number' && !Number.isInteger(value) ? Number(value.toPrecision(10)) : value,
    1,
  )

test.for([
  { days: 60, sources: 6 },
  { days: 97, sources: 9 },
])('$days days of $sources traffic sources', { timeout: 900_000 }, async ({ days, sources }) => {
  const label = `${days}x${sources}`
  const pool = new pg.Pool({ connectionString: databaseUrls().app, Client: RecordingClient })
  const admin = new pg.Pool({ connectionString: databaseUrls().admin })
  const boss = await startJobRunner(pool)
  try {
    const options = { jobs: jobQueue(boss), clock: () => now }
    const web = webDatabase(drizzle({ client: pool }), options)
    const worker = workerDatabase(drizzle({ client: pool }), options)
    const api = await startApi(web, { clock: () => now })
    const browser = await signIn(api, {
      sub: `868${label}`,
      email: `asked-${label}@example.com`,
      name: 'A Reader',
    })
    const youtubeChannelId = `UC-asked-${label}`
    api.google.setChannel(youtubeChannelId, { createdAt: '2019-03-01T06:00:00Z', uploads })
    api.google.setLastProcessedDay(newestDay)
    const channelId = await seedChannel(api, browser, youtubeChannelId, { revenue: true })
    await subscribeOwner(web, worker, channelId)

    const firstDay = addDays(newestDay, 1 - days)
    // Upload 350, the oldest, has no history.
    await admin.query(
      `insert into reach_history
         (channel_id, video_id, day, traffic_source_type, impressions, ctr)
       select $1, 'video-' || lpad(n::text, 4, '0'), $2::date + d, ($3::integer[])[s],
         50 + n + d, 0.01 * s + 0.0001 * n
       from generate_series(1, $4::integer - 1) n,
         generate_series(0, $5::integer - 1) d,
         generate_series(1, $6::integer) s
       where $2::date + d >= ($7::timestamptz - n * interval '7 days')::date`,
      [channelId, firstDay, sourceCodes, uploadCount, days, sources, now.toISOString()],
    )
    await admin.query(
      `insert into reach_history_days (channel_id, day, report_created_at)
       select $1, $2::date + d, now() from generate_series(0, $3::integer - 1) d`,
      [channelId, firstDay, days],
    )
    await admin.query('vacuum analyze')
    const stored = await admin.query('select count(*) from reach_history where channel_id = $1', [
      channelId,
    ])
    const { rows: members } = await admin.query(
      'select user_id from memberships where channel_id = $1',
      [channelId],
    )
    console.log(`${label}: ${stored.rows[0].count} rows, load ${loadavg()[0]?.toFixed(1)}`)

    const route = `/api/channels/${channelId}/videos`
    const list = (query: Record<string, string>) => `${route}?${new URLSearchParams(query)}`
    const asked = idOf(200)
    const windows = ['last28', 'lifetime']
    const timed: [name: string, path: string][] = [
      ...windows.map((window): [string, string] => [
        `list-one-${window}`,
        list({ ids: asked, window }),
      ]),
      ...windows.map((window): [string, string] => [
        `page-${window}`,
        `${route}/${asked}?window=${window}`,
      ]),
      ...windows.map((window): [string, string] => [`list-all-${window}`, list({ window })]),
    ]
    const answered: [name: string, path: string][] = [
      ...[...windows, 'last365', 'first7', 'first28'].flatMap((window): [string, string][] => [
        [`several-${window}`, list({ ids: [2, 5, 200, 349].map(idOf).join(','), window })],
        [`no-history-${window}`, list({ ids: idOf(350), window })],
        [`unknown-${window}`, list({ ids: 'not-an-upload', window })],
        [`one-source-${window}`, list({ ids: asked, window, trafficSource: 'YT_SEARCH' })],
        [`new-page-${window}`, `${route}/${idOf(2)}?window=${window}`],
      ]),
      [
        'fifty',
        list({
          ids: Array.from({ length: 50 }, (_, i) => idOf(i * 7 + 1)).join(','),
          window: 'lifetime',
        }),
      ],
      ...['first7', 'first28'].map((window): [string, string] => [
        `list-one-${window}`,
        list({ ids: asked, window }),
      ]),
      ['sponsor', `${route}/${idOf(5)}/sponsor-report?figures=${sponsorReportFigures.join(',')}`],
    ]

    const answersDir = process.env.REPRO_ANSWERS_DIR
    if (answersDir) await mkdir(answersDir, { recursive: true })
    const fetchBody = async (path: string) => {
      const response = await browser.fetch(path)
      const body = await response.text()
      expect([path, response.status]).toEqual([path, 200])
      return { body, timing: timingOfServerTiming(response.headers.get('Server-Timing')) }
    }
    const keep = async (name: string, body: string) => {
      if (!answersDir) return
      const text = tenDigits(body).replaceAll(channelId, 'CHANNEL')
      await writeFile(join(answersDir, `${label}-${name}.json`), `${text}\n`)
    }

    for (const [name, path] of timed) {
      for (let i = 0; i < 10; i += 1) await fetchBody(path)
      await api.gateway.refreshesSettled()
      const totals: number[] = []
      let body = ''
      for (let i = 0; i < runs; i += 1) {
        historyQueries.length = 0
        const answer = await fetchBody(path)
        expect(answer.timing.reads.filter(({ googleMs }) => googleMs > 0)).toEqual([])
        body = answer.body
        totals.push(answer.timing.totalMs ?? Number.NaN)
      }
      await keep(name, body)
      expect(historyQueries).toHaveLength(1)
      const query = historyQueries[0]
      if (!query) throw new Error('No history query')

      const explained = async () => {
        const client = await pool.connect()
        try {
          await client.query('begin')
          await client.query(
            `select set_config('role', 'app_web', true), set_config('app.scope', 'user', true),
               set_config('app.user_id', $1, true)`,
            [members[0].user_id],
          )
          const { rows } = await client.query(
            `explain (analyze, format json) ${query.text}`,
            query.values,
          )
          return rows[0]['QUERY PLAN'][0] as { Plan: PlanNode; 'Execution Time': number }
        } finally {
          await client.query('rollback')
          client.release()
        }
      }
      const plan = await explained()
      const nodes = nodesOf(plan.Plan)
      const scans = nodes.filter((node) => node['Relation Name'] === 'reach_history')
      const scanned = scans.reduce(
        (sum, node) =>
          sum +
          ((node['Actual Rows'] ?? 0) +
            (node['Rows Removed by Filter'] ?? 0) +
            (node['Rows Removed by Index Recheck'] ?? 0)) *
            (node['Actual Loops'] ?? 1),
        0,
      )
      const shape = nodes
        .filter((node) => /Scan/.test(node['Node Type']) && /reach/.test(JSON.stringify(node)))
        .map((node) => [node['Node Type'], node['Index Name']].filter(Boolean).join(' on '))
        .join(' < ')
      console.log(
        `${label} ${name}: median ${median(totals).toFixed(1)} ms (min ${Math.min(...totals).toFixed(1)}, max ${Math.max(...totals).toFixed(1)}, n ${totals.length}); history answered ${query.rows} rows, scanned ${Math.round(scanned)}, ${plan['Execution Time'].toFixed(1)} ms under EXPLAIN; ${shape}`,
      )
    }
    for (const [name, path] of answered) await keep(name, (await fetchBody(path)).body)
    console.log(`${label}: load ${loadavg()[0]?.toFixed(1)}`)
  } finally {
    // The next history's table scans count its own rows alone.
    await admin.query('truncate reach_history, reach_history_days')
    await boss.stop({ graceful: false })
    await pool.end()
    await admin.end()
  }
})
