// Pre-PR review 1, finding 2 (stillstats#831): the 100 ms bound on a paid channel's warm video list,
// which counts each upload's held history days, in windows from 28 days to the channel's lifetime.
// The seed is the shape of docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts on
// 400 uploads, with 120 history days written straight into the history tables as the seam-1
// describes in video-history.test.ts write them. Kept out of the suite like that file
// (creator-analytics#1037 runs no timing assertion in CI). Copy into apps/api/src/ and run from the
// repo root (Docker running):
//   pnpm exec vitest run apps/api/src/video-list-history-speed.test.ts --silent=false
// Each window logs its five warm totals, sorted. With REPRO_ANSWERS_DIR set, each window's last
// answer body, the channel's ID replaced, goes to <dir>/<window>.json, for a diff -r against a run
// on another commit.
// Red on b35c322f: warm medians in last365 157, 164 and 128 ms, in lifetime 166, 247 and 200 ms,
// in the custom 350 days 147, 173 and 249 ms, against 100; last28 passes there (72, 46, 35 ms).
// Green at f1d51e44: last28 42, 25 and 54 ms, last365 24, 26 and 124 ms, lifetime 34, 32 and 82 ms,
// custom 71, 59 and 47 ms. Three runs each, alternated, each median of five warm reads, on one dev
// Mac at a load average of about 25 (2026-12-28, Node 26.3.0); at a load average near 100 the fix
// read 113 to 157 ms on every window. The answers on both commits were byte for byte the same.
// Limits: it reads from the fake Google server on the test machine, so it cannot show the time a
// real channel's list spends on the production or staging box, whose CPU differs, or Google's own
// time. It bounds no channel larger than its seed, no revenue consent, and only the answer's first
// page; the history is written as the worker's download stores it, so the download is not covered.
// The staging cold-cache walk (`pnpm cold-cache-walk`) measures a real channel, and production's
// warm request timings a week after the release.

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { addDays } from '@creator-analytics/api-types'
import { reachHistory, reachHistoryDays } from '@creator-analytics/database'
import { subscribeOwner, test } from '@creator-analytics/database/testing'
import type { FakeUpload } from '@creator-analytics/fake-google'
import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { timingOfServerTiming } from './cold-cache-walk.ts'

// Emails no other test file signs in with. Test files run in parallel against one database, and
// two files that sign in the same emails in a different order deadlock on the unique email index.
const creator = {
  sub: '905831',
  email: 'speed-lister-history@example.com',
  name: 'A Speed Lister',
}

const noonToday = new Date('2026-10-07T19:00:00Z')
const dayMs = 24 * 60 * 60 * 1000
const historyStart = '2026-06-07'
const historyDays = Array.from({ length: 120 }, (_, i) => addDays(historyStart, i))
const held = new Set(historyDays)

/** Upload n, published n days before 2026-10-01, with a daily row for each of its first 28 days. */
function upload(n: number): FakeUpload {
  const publishedAt = Date.UTC(2026, 9, 1 - n, 15)
  return {
    videoId: `video-${n}`,
    title: `Upload ${n}`,
    publishedAt: new Date(publishedAt).toISOString(),
    metrics: {
      engagedViews: n * 10,
      views: n * 20,
      averageViewPercentage: 40 + (n % 10),
      subscribersGained: n,
      estimatedMinutesWatched: n * 30,
    },
    days: Array.from({ length: 28 }, (_, i) => ({
      day: new Date(publishedAt + i * dayMs).toISOString().slice(0, 10),
      engagedViews: n + i,
      views: n,
    })),
  }
}

const uploads = Array.from({ length: 400 }, (_, i) => upload(i + 1))

describe("a paid channel's warm video list answers in under 100 ms on any window's length", () => {
  test.for([
    { window: 'last28' },
    { window: 'last365' },
    { window: 'lifetime' },
    { window: 'custom', from: '2025-10-20', to: '2026-10-04' },
  ])(
    'on 400 uploads and 120 history days in $window',
    { timeout: 120_000 },
    async (query, { web, worker, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const browser = await signIn(api, creator)
      api.google.pickChannel('UC-speed-lister-history')
      api.google.setChannel('UC-speed-lister-history', {
        createdAt: '2019-03-01T06:00:00Z',
        uploads,
      })
      api.google.setLastProcessedDay('2026-10-04')
      await connect(browser)
      const { channels } = await channelsOf(browser)
      const channelId = channels[0]?.id ?? ''
      await subscribeOwner(web, worker, channelId)
      await worker.forChannel(channelId, async (tx) => {
        const rows = uploads.flatMap(({ videoId, days = [] }, i) =>
          days
            .filter(({ day }) => held.has(day))
            .map(({ day }, d) => ({
              channelId,
              videoId,
              day,
              trafficSourceType: d % 2 === 0 ? 5 : 7,
              impressions: 100 + i + d,
              ctr: 0.05,
            })),
        )
        await tx.sql.insert(reachHistory).values(rows)
        await tx.sql
          .insert(reachHistoryDays)
          .values(historyDays.map((day) => ({ channelId, day, reportCreatedAt: tx.now })))
      })
      const path = `/api/channels/${channelId}/videos?${new URLSearchParams({ sort: '-engagedViews', ...query })}`

      const answers = []
      let body = ''
      for (let i = 0; i < 6; i++) {
        const response = await browser.fetch(path)
        expect(response.status).toBe(200)
        body = await response.text()
        answers.push(timingOfServerTiming(response.headers.get('Server-Timing')))
      }

      const answersDir = process.env.REPRO_ANSWERS_DIR
      if (answersDir) {
        await mkdir(answersDir, { recursive: true })
        await writeFile(
          join(answersDir, `${query.window}.json`),
          body.replaceAll(channelId, 'CHANNEL'),
        )
      }

      const [, ...warm] = answers
      expect(warm.flatMap(({ reads }) => reads.filter(({ googleMs }) => googleMs > 0))).toEqual([])
      const totals = warm.map(({ totalMs }) => totalMs ?? Number.NaN).toSorted((a, b) => a - b)
      console.log(query.window, totals.map((ms) => Math.round(ms)).join(' '))
      expect(totals[2]).toBeLessThan(100)
    },
  )
})
