// Pre-PR review 1, finding 1 (stillstats#218): the 100 ms bound in a window after publish that
// reads a year of daily rows. A copy of docs/reviews/creator-analytics-1037/repro/
// video-list-speed.test.ts with two changes: each upload holds 365 days of rows, not 28, and the
// one window is first365. Kept out of the suite like that file (creator-analytics#1037 runs no
// timing assertion in CI). Copy into apps/api/src/ and run from the repo root (Docker running):
//   pnpm exec vitest run apps/api/src/video-list-speed-first365.test.ts
// Red on 29af5b1d: warm median 242 ms against 100, of which 147 ms is the reads' database time
// (2026-12-04, a dev Mac under load, Node 26.3.0).
// Limits: it reads from the fake Google server on the test machine, so it cannot show the time a
// real channel's list spends on the production or staging box, whose CPU differs, or Google's own
// time. The creator gave no revenue consent, so no revenue row is read or added up: with consent
// the same fixture measured 384 and 405 ms. The staging cold-cache walk (`pnpm cold-cache-walk`)
// measures a real channel.
import { test } from '@creator-analytics/database/testing'
import type { FakeUpload } from '@creator-analytics/fake-google'
import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'
import { timingOfServerTiming } from './cold-cache-walk.ts'

// Emails no other test file signs in with. Test files run in parallel against one database, and
// two files that sign in the same emails in a different order deadlock on the unique email index.
const creator = {
  sub: '905818',
  email: 'speed-lister-first365@example.com',
  name: 'A Speed Lister',
}

const noonToday = new Date('2026-10-07T19:00:00Z')
const dayMs = 24 * 60 * 60 * 1000

/** Upload n, published n days before 2026-10-01, with a daily row for each of its first 365 days. */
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
    days: Array.from({ length: 365 }, (_, i) => ({
      day: new Date(publishedAt + i * dayMs).toISOString().slice(0, 10),
      engagedViews: n + i,
      views: n,
    })),
  }
}

describe('a warm video list answers in under 100 ms, its database time included', () => {
  // The ticket's bound, on the ticket's 1,000 uploads, held to the whole answer: the reads run
  // concurrently, so subtracting their times from the total would understate the time in process.
  // A window after publish over a year of each video's own days. The
  // window is read once cold, then five times warm, and the median warm answer is held to the
  // bound, so one slow run on a busy machine does not fail it.
  test.for([{ window: 'first365', sort: '-engagedViews' }])(
    'on 1,000 uploads in $window',
    { timeout: 120_000 },
    async (query, { web, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const browser = await signIn(api, creator)
      api.google.pickChannel('UC-speed-lister-first365')
      api.google.setChannel('UC-speed-lister-first365', {
        createdAt: '2019-03-01T06:00:00Z',
        uploads: Array.from({ length: 1000 }, (_, i) => upload(i + 1)),
      })
      api.google.setLastProcessedDay('2026-10-04')
      await connect(browser)
      const { channels } = await channelsOf(browser)
      const path = `/api/channels/${channels[0]?.id}/videos?${new URLSearchParams(query)}`

      const answers = []
      for (let i = 0; i < 6; i++) {
        const response = await browser.fetch(path)
        expect(response.status).toBe(200)
        await response.arrayBuffer()
        answers.push(timingOfServerTiming(response.headers.get('Server-Timing')))
      }

      const [, ...warm] = answers
      // Warm: no read went to Google. The revenue reads answer a miss with no Google time, since the
      // creator gave no revenue consent and the gateway refuses them before calling Google.
      expect(warm.flatMap(({ reads }) => reads.filter(({ googleMs }) => googleMs > 0))).toEqual([])
      const totals = warm.map(({ totalMs }) => totalMs ?? Number.NaN).toSorted((a, b) => a - b)
      expect(totals[2]).toBeLessThan(100)
    },
  )
})
