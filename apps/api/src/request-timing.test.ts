// Limits: these tests read from the fake Google server on this machine, so they show which reads a
// request made and how they were answered, never how long Google or main-box's Postgres takes. No
// test bounds a measured duration's size: a timing bound in CI would fail on a slow runner and pass
// on a fast one. The one exact split runs on a stubbed clock. The baseline (#1056) reads the real
// durations on production.
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import type { AdminRequestTimingsAnswer } from '@creator-analytics/api-types'
import {
  reachHistory,
  reachHistoryDays,
  requestTimings,
  type WebDatabase,
} from '@creator-analytics/database'
import { subscribeOwner, test } from '@creator-analytics/database/testing'
import type { FakeUpload } from '@creator-analytics/fake-google'
import {
  type RequestRead,
  type RequestTimingEntry,
  recordingReporter,
} from '@creator-analytics/reporter'
import { asc } from 'drizzle-orm'
import { describe, expect, vi } from 'vitest'
import { Browser } from '../test/browser.ts'
import { connectedCreator, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import { createRequestTimingWriter } from './request-timing.ts'

const creator = { sub: '1051001', email: 'timed-reader@example.com', name: 'A Timed Reader' }

const youtubeChannelId = 'UC-timed-reader'
const videoId = 'timedvideo1'

// Noon on 2026-10-07 in Pacific Time.
const noonToday = new Date('2026-10-07T19:00:00Z')

const uploads: FakeUpload[] = [
  {
    videoId,
    title: 'A timed upload',
    publishedAt: '2026-09-01T15:00:00Z',
    duration: 'PT4M30S',
    metrics: {
      engagedViews: 10,
      views: 20,
      averageViewPercentage: 41,
      subscribersGained: 1,
      estimatedMinutesWatched: 30,
    },
  },
]

interface TimingEntry {
  name: string
  description: string | undefined
  durationMs: number
}

/** The response's `Server-Timing` entries, in their order, as a user agent reads them. */
function serverTimingOf(response: Response): TimingEntry[] {
  const header = response.headers.get('server-timing')
  if (header === null) return []
  return header.split(',').map((entry) => {
    const [name = '', ...parameters] = entry.trim().split(';')
    const parameter = (key: string) =>
      parameters.find((part) => part.startsWith(`${key}=`))?.slice(key.length + 1)
    return {
      name,
      description: parameter('desc')?.replace(/^"|"$/g, ''),
      durationMs: Number(parameter('dur')),
    }
  })
}

interface HeaderRead {
  name: string
  cache: string
  googleMs: number
  databaseMs: number
}

/** Each read the header names, from its Google entry and its database entry. */
function headerReadsOf(entries: TimingEntry[]): HeaderRead[] {
  const reads: HeaderRead[] = []
  for (const entry of entries.filter(({ name }) => name.endsWith('-google'))) {
    const [name = '', cache = ''] = (entry.description ?? '').split(' ')
    const database = entries.find(
      ({ name: other }) => other === entry.name.replace(/-google$/, '-db'),
    )
    expect(database?.description).toBe(`${name} ${cache} database`)
    reads.push({ name, cache, googleMs: entry.durationMs, databaseMs: database?.durationMs ?? NaN })
  }
  return reads
}

interface LoggedRequest {
  method: string
  route: string
  status: number
  totalMs: number
  channelId?: string
  reads: RequestRead[]
  /** The line's stored history entries, which the gateway's reads leave out. */
  history: unknown[]
}

/** Every request line the API logged, in order. */
function requestLinesOf(api: StartedApi): LoggedRequest[] {
  return api.logs
    .map((line) => JSON.parse(line) as { message: string; request?: LoggedRequest })
    .filter(({ message }) => message === 'API request')
    .map(({ request }) => {
      const { reads, ...line } = request as Omit<LoggedRequest, 'reads'> & {
        reads: RequestTimingEntry[]
      }
      return {
        ...line,
        reads: reads.filter((read) => read.name !== 'storedHistory') as RequestRead[],
        history: reads.filter((read) => read.name === 'storedHistory'),
      }
    })
}

const isDuration = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/**
 * Fetches the path and reads back its timing: the answer's status, its header's total and reads,
 * and the one request line it logged.
 */
async function timed(api: StartedApi, browser: Browser, path: string) {
  const before = requestLinesOf(api).length
  const response = await browser.fetch(path)
  const header = response.headers.get('server-timing')
  const entries = serverTimingOf(response)
  const lines = requestLinesOf(api).slice(before)
  expect(lines).toHaveLength(1)
  const line = lines[0] as LoggedRequest
  return {
    status: response.status,
    header,
    total: entries[0],
    headerReads: headerReadsOf(entries),
    line,
  }
}

/**
 * The header and the line agree: the total first, each duration a number at or above 0, and the
 * same reads with the same cache results in the same order.
 */
function expectOneBreakdown({ total, headerReads, line }: Awaited<ReturnType<typeof timed>>) {
  expect(total?.name).toBe('total')
  expect(isDuration(total?.durationMs)).toBe(true)
  expect(isDuration(line.totalMs)).toBe(true)
  for (const read of [...headerReads, ...line.reads]) {
    expect(isDuration(read.googleMs) && isDuration(read.databaseMs)).toBe(true)
  }
  expect(line.reads.map(({ name, cache }) => ({ name, cache }))).toEqual(
    headerReads.map(({ name, cache }) => ({ name, cache })),
  )
}

const namesOf = (reads: readonly { name: string }[]) => reads.map(({ name }) => name)

describe('seam 1: a budget screen read reports where its time went', () => {
  test('the video list answers its total and each read in Server-Timing, and logs one line with its route, status, total and the same reads', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)

    const read = await timed(api, browser, `/api/channels/${channelId}/videos?window=lifetime`)

    expect(read.status).toBe(200)
    expectOneBreakdown(read)
    expect(namesOf(read.headerReads)).toEqual(expect.arrayContaining(['uploads', 'videoMetrics']))
    expect(read.line).toMatchObject({
      method: 'GET',
      route: '/api/channels/:channelId/videos',
      status: 200,
      channelId,
    })
  })

  test("the channel summary reports its totals' and series' reads", async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)

    const read = await timed(api, browser, `/api/channels/${channelId}/summary?window=last28`)

    expect(read.status).toBe(200)
    expectOneBreakdown(read)
    expect(namesOf(read.line.reads)).toEqual(
      expect.arrayContaining(['channelTotals', 'channelDailySeries']),
    )
    expect(read.line).toMatchObject({ route: '/api/channels/:channelId/summary', status: 200 })
  })

  test("a video's detail reports its reads", async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)

    const read = await timed(
      api,
      browser,
      `/api/channels/${channelId}/videos/${videoId}?window=lifetime`,
    )

    expect(read.status).toBe(200)
    expectOneBreakdown(read)
    expect(read.line.reads.length).toBeGreaterThan(0)
    expect(read.line).toMatchObject({
      route: '/api/channels/:channelId/videos/:videoId',
      status: 200,
    })
  })

  test('the Audience reports each breakdown read', async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)

    const read = await timed(api, browser, `/api/channels/${channelId}/audience?window=last28`)

    expect(read.status).toBe(200)
    expectOneBreakdown(read)
    expect(namesOf(read.line.reads)).toEqual(
      expect.arrayContaining(['channelCountries', 'channelAgeGroups', 'channelDevices']),
    )
    expect(read.line).toMatchObject({ route: '/api/channels/:channelId/audience', status: 200 })
  })

  test('the retention comparison reports its uploads read, which it makes on the gateway itself', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    await subscribeOwner(web, worker, channelId)

    const read = await timed(
      api,
      browser,
      `/api/channels/${channelId}/retention-curves?ids=${videoId}`,
    )

    expect(read.status).toBe(200)
    expectOneBreakdown(read)
    expect(namesOf(read.line.reads)).toContain('uploads')
    expect(read.line).toMatchObject({
      route: '/api/channels/:channelId/retention-curves',
      status: 200,
    })
  })
})

describe('seam 2: a cold read and a warm read differ in their cache result', () => {
  test('the same list twice reads from Google first, then from the cache with no Google time, in the header and the line', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    const path = `/api/channels/${channelId}/videos?window=lifetime`

    const cold = await timed(api, browser, path)
    const warm = await timed(api, browser, path)

    expectOneBreakdown(cold)
    expectOneBreakdown(warm)
    expect(namesOf(warm.line.reads)).toEqual(namesOf(cold.line.reads))
    // The list's revenue read is refused before the cache, as the channel gave no revenue consent,
    // so it is a miss both times; every read Google answered is a hit the second time.
    const answered = ['uploads', 'lastProcessedDay', 'videoMetrics', 'videoContentTypes']
    for (const reads of [cold.headerReads, cold.line.reads]) {
      expect(reads.filter(({ name }) => answered.includes(name))).toEqual(
        answered.map((name) => expect.objectContaining({ name, cache: 'miss' })),
      )
    }
    for (const reads of [warm.headerReads, warm.line.reads]) {
      expect(reads.filter(({ name }) => answered.includes(name))).toEqual(
        answered.map((name) => expect.objectContaining({ name, cache: 'hit', googleMs: 0 })),
      )
    }
    // The split itself, not a size: a read Google answered spent time there, and every read spent
    // time in the database, as a round trip is never 0 at performance.now()'s resolution.
    for (const read of cold.line.reads.filter(({ name }) => answered.includes(name))) {
      expect({ name: read.name, google: read.googleMs > 0 }).toEqual({
        name: read.name,
        google: true,
      })
    }
    for (const read of [...cold.line.reads, ...warm.line.reads]) {
      expect({ name: read.name, database: read.databaseMs > 0 }).toEqual({
        name: read.name,
        database: true,
      })
    }
  })

  test('the same list 7 hours on answers its uploads stale, with no Google time, in the header and the line', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    const path = `/api/channels/${channelId}/videos?window=lifetime`

    await timed(api, browser, path)
    clock.advance(7 * 60 * 60 * 1000)
    const later = await timed(api, browser, path)
    await api.gateway.refreshesSettled()

    expectOneBreakdown(later)
    for (const reads of [later.headerReads, later.line.reads]) {
      expect(reads.find(({ name }) => name === 'uploads')).toEqual(
        expect.objectContaining({ cache: 'stale', googleMs: 0 }),
      )
    }
  })
})

describe("the split: a read's database time leaves out its Google time", () => {
  test('on a clock that moves only while Google answers, each read is all Google time and no database time, in the header and the line', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    // With the last processed day in the cache, the list asks for its metrics alone and then for its
    // content types, so no two calls overlap and no step counts for two reads.
    const userId = await userIdOf(web, creator.email)
    const day = await api.gateway.readScoped(
      (work) => web.asUser(userId, work),
      channelId,
      'lastProcessedDay',
      { startDate: '2026-07-10', endDate: '2026-10-07' },
    )
    expect(day.ok).toBe(true)
    // Each YouTube API call moves the stubbed clock by one step, and nothing else moves it, so the
    // request's whole time is its reads' Google time.
    const stepMs = 7
    let now = 0
    let calls = 0
    const stubbed = vi.spyOn(performance, 'now').mockImplementation(() => now)
    api.google.onYouTubeApiRequest(() => {
      calls += 1
      now += stepMs
    })
    const read = await timed(
      api,
      browser,
      `/api/channels/${channelId}/videos?window=lifetime`,
    ).finally(() => {
      api.google.onYouTubeApiRequest(null)
      stubbed.mockRestore()
    })

    expect(read.status).toBe(200)
    expect(calls).toBeGreaterThan(0)
    expect(read.line.totalMs).toBe(calls * stepMs)
    for (const reads of [read.headerReads, read.line.reads]) {
      expect(reads.reduce((sum, { googleMs }) => sum + googleMs, 0)).toBe(calls * stepMs)
      expect(reads.map(({ name, databaseMs }) => ({ name, databaseMs }))).toEqual(
        reads.map(({ name }) => ({ name, databaseMs: 0 })),
      )
    }
  })
})

describe('seam 3: the header carries no ID', () => {
  test("no budget screen's header holds the channel's ID, its YouTube ID, a video's ID or the user's ID, though the line holds the channel's", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    await subscribeOwner(web, worker, channelId)
    const userId = await userIdOf(web, creator.email)

    const reads = await Promise.all(
      [
        `/api/channels/${channelId}/summary?window=last28`,
        `/api/channels/${channelId}/videos?window=lifetime`,
        `/api/channels/${channelId}/videos/${videoId}?window=lifetime`,
        `/api/channels/${channelId}/audience?window=last28`,
        `/api/channels/${channelId}/retention-curves?ids=${videoId}`,
      ].map((path) => browser.fetch(path)),
    )

    for (const response of reads) {
      expect(response.status).toBe(200)
      const header = response.headers.get('server-timing') ?? ''
      expect(header).toMatch(/^total;dur=/)
      for (const id of [channelId, youtubeChannelId, videoId, userId]) {
        expect(header).not.toContain(id)
      }
    }
    expect(requestLinesOf(api).filter((line) => line.channelId === channelId)).toHaveLength(5)
  })
})

describe('seam 4: a refusal and an error answer are timed too', () => {
  test('a channel the user does not hold is refused not_connected, with the header and the line', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser } = await connectedCreator(api, creator, youtubeChannelId, uploads)

    const read = await timed(api, browser, `/api/channels/${randomUUID()}/videos?window=lifetime`)

    expect(read.status).toBe(404)
    expectOneBreakdown(read)
    expect(read.line).toMatchObject({ route: '/api/channels/:channelId/videos', status: 404 })
  })

  test('a read Google answers with an error gets google_failed, with the header and the line, its read a miss', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    api.google.failAnalytics(500)

    const read = await timed(api, browser, `/api/channels/${channelId}/videos?window=lifetime`)

    expect(read.status).toBe(502)
    expectOneBreakdown(read)
    expect(read.line.reads.length).toBeGreaterThan(0)
    expect(read.line.reads.at(-1)?.cache).toBe('miss')
    expect(read.line).toMatchObject({ route: '/api/channels/:channelId/videos', status: 502 })
  })

  test('a window the summary does not offer is refused invalid_window, with the header and the line', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)

    const read = await timed(api, browser, `/api/channels/${channelId}/summary?window=last9`)

    expect(read.status).toBe(400)
    expectOneBreakdown(read)
    expect(read.line).toMatchObject({
      route: '/api/channels/:channelId/summary',
      status: 400,
      reads: [],
    })
  })

  test('a signed-out request is refused 401, with the header and a line under the signed-in routes', async ({
    web,
  }) => {
    const api = await startApi(web)

    const read = await timed(
      api,
      new Browser(api.origin),
      `/api/channels/${randomUUID()}/videos?window=lifetime`,
    )

    expect(read.status).toBe(401)
    expectOneBreakdown(read)
    expect(read.line).toMatchObject({ method: 'GET', route: '/api/*', status: 401, reads: [] })
  })
})

describe('seam 5: only API requests are timed', () => {
  test("an API request is timed, and the web app's entry page and /health carry no header and log no line", async ({
    web,
  }) => {
    const api = await startApi(web)
    const browser = new Browser(api.origin)

    const [settings, ...others] = await Promise.all(
      ['/api/client-settings', '/app/', '/health'].map((path) => browser.fetch(path)),
    )

    expect(settings?.status).toBe(200)
    expect(settings?.headers.get('server-timing')).toMatch(/^total;dur=/)
    for (const response of others) {
      expect(response.status).toBe(200)
      expect(response.headers.get('server-timing')).toBeNull()
    }
    expect(requestLinesOf(api)).toEqual([
      expect.objectContaining({ route: '/api/client-settings', status: 200, reads: [] }),
    ])
  })
})

/** Every timing row stored so far, oldest first, read in the admin scope. */
function storedTimingsOf(web: WebDatabase) {
  return web.asAdmin('request-timing-admin', (scope) =>
    scope.sql
      .select({
        finishedAt: requestTimings.finishedAt,
        method: requestTimings.method,
        route: requestTimings.route,
        status: requestTimings.status,
        totalMs: requestTimings.totalMs,
        reads: requestTimings.reads,
      })
      .from(requestTimings)
      .orderBy(asc(requestTimings.finishedAt), asc(requestTimings.id)),
  )
}

describe('seam 6: API requests persist their timing rows in batches (stillstats#392)', () => {
  test('a budget screen read writes one row with its finish time, route pattern, status, total and reads, readable from the admin route with no IDs', async ({
    web,
    clock,
  }) => {
    const setupTime = new Date('2026-10-07T18:00:00.000Z')
    clock.set(setupTime)
    const adminUserIds = new Set<string>()
    const api = await startApi(web, { adminUserIds, clock: clock.now })
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    const userId = await userIdOf(web, creator.email)
    adminUserIds.add(userId)
    await api.timingsSettled()

    clock.set(noonToday)
    const read = await timed(api, browser, `/api/channels/${channelId}/videos?window=lifetime`)
    // Advance the clock before flushing so scope.now differs from the request's finish time, and
    // past the one-minute window-close allowance before reading it back from the admin route.
    clock.advance(65_000)
    await api.timingsSettled()

    const query = `?from=${encodeURIComponent(noonToday.toISOString())}&to=${encodeURIComponent(new Date(noonToday.getTime() + 1).toISOString())}`
    const response = await browser.fetch(`/api/admin/request-timings${query}`)
    expect(response.status).toBe(200)
    const body = (await response.json()) as AdminRequestTimingsAnswer
    expect(body).toEqual({
      timings: [
        {
          finishedAt: noonToday.toISOString(),
          method: 'GET',
          route: '/api/channels/:channelId/videos',
          status: 200,
          totalMs: read.line.totalMs,
          reads: read.line.reads,
        },
      ],
    })
    const serialized = JSON.stringify(body)
    for (const id of [channelId, youtubeChannelId, videoId, userId]) {
      expect(serialized).not.toContain(id)
    }
  })

  test('refusals and errors under /api/ each write one row, and requests outside /api/ write none', async ({
    web,
    clock,
  }) => {
    const setupTime = new Date('2026-10-07T18:00:00.000Z')
    clock.set(setupTime)
    let failUserScope = false
    const flakeyUserWeb: WebDatabase = {
      asAnonymous: web.asAnonymous.bind(web),
      asAdmin: web.asAdmin.bind(web),
      asUser: (userId, work) =>
        failUserScope ? Promise.reject(new Error('handler exploded')) : web.asUser(userId, work),
    }
    const api = await startApi(flakeyUserWeb, { clock: clock.now })
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    await api.timingsSettled()

    clock.set(noonToday)
    const signedOut = new Browser(api.origin)
    const invalidWindow = await browser.fetch(`/api/channels/${channelId}/summary?window=last9`)
    const notConnected = await browser.fetch(`/api/channels/${randomUUID()}/videos?window=lifetime`)
    const unauthenticated = await signedOut.fetch(`/api/channels/${randomUUID()}/videos`)
    api.google.failAnalytics(500)
    const googleFailed = await browser.fetch(`/api/channels/${channelId}/videos?window=lifetime`)
    failUserScope = true
    const internalError = await browser.fetch('/api/channels')
    failUserScope = false
    const health = await signedOut.fetch('/health')
    const webApp = await signedOut.fetch('/app/')
    await api.timingsSettled()

    expect([
      invalidWindow.status,
      notConnected.status,
      unauthenticated.status,
      googleFailed.status,
      internalError.status,
      health.status,
      webApp.status,
    ]).toEqual([400, 404, 401, 502, 500, 200, 200])
    const rows = (await storedTimingsOf(web)).filter(
      ({ finishedAt }) => finishedAt.getTime() === noonToday.getTime(),
    )
    expect(rows.map(({ method, route, status }) => ({ method, route, status }))).toEqual(
      expect.arrayContaining([
        { method: 'GET', route: '/api/channels/:channelId/summary', status: 400 },
        { method: 'GET', route: '/api/channels/:channelId/videos', status: 404 },
        { method: 'GET', route: '/api/*', status: 401 },
        { method: 'GET', route: '/api/channels/:channelId/videos', status: 502 },
        { method: 'GET', route: '/api/channels', status: 500 },
      ]),
    )
    expect(rows).toHaveLength(5)
    expect(JSON.stringify(rows)).not.toContain(channelId)
  })

  test('a burst of API requests persists every row in one anonymous insert transaction, not one per request', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    let anonymousTransactions = 0
    const countedWeb: WebDatabase = {
      asUser: web.asUser.bind(web),
      asAdmin: web.asAdmin.bind(web),
      asAnonymous: (work) => {
        anonymousTransactions += 1
        return web.asAnonymous(work)
      },
    }
    const api = await startApi(countedWeb, {
      clock: clock.now,
      // Long enough that no periodic tick lands mid-test and splits the batch.
      timingWriter: { flushIntervalMs: 3_600_000 },
    })
    const browser = new Browser(api.origin)

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => browser.fetch('/api/client-settings')),
    )
    await api.timingsSettled()

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200])
    expect(anonymousTransactions).toBe(1)
    expect(await storedTimingsOf(web)).toHaveLength(5)
  })

  test('each row records when its request finished, not when the batch transaction opened', async ({
    web,
    clock,
  }) => {
    const firstFinish = new Date('2026-10-07T19:00:00.000Z')
    const secondFinish = new Date('2026-10-07T19:00:05.000Z')
    const flushTime = new Date('2026-10-07T19:00:30.000Z')
    const api = await startApi(web, {
      clock: clock.now,
      // Long enough that no periodic tick flushes before clock.set(flushTime).
      timingWriter: { flushIntervalMs: 3_600_000 },
    })
    const browser = new Browser(api.origin)

    clock.set(firstFinish)
    await browser.fetch('/api/client-settings')
    clock.set(secondFinish)
    await browser.fetch('/api/client-settings')
    clock.set(flushTime)
    await api.timingsSettled()

    const rows = await storedTimingsOf(web)
    expect(rows.map(({ finishedAt }) => finishedAt)).toEqual([firstFinish, secondFinish])
  })

  test('a slow flush does not delay responses and runs at most one flush in flight at a time', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    // Fake only setInterval/clearInterval, so the periodic tick lands when the test says.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    let inFlight = 0
    let maxInFlight = 0
    let flushCalls = 0
    const slowAnonymous: WebDatabase = {
      asUser: web.asUser.bind(web),
      asAdmin: web.asAdmin.bind(web),
      asAnonymous: async (work) => {
        flushCalls += 1
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        try {
          if (flushCalls === 1) await firstFlushBlocked
          return await web.asAnonymous(work)
        } finally {
          inFlight -= 1
        }
      },
    }
    const api = await startApi(slowAnonymous, {
      clock: clock.now,
      timingWriter: { batchSize: 1, flushIntervalMs: 15 },
    })
    const browser = new Browser(api.origin)

    try {
      const first = await browser.fetch('/api/client-settings')
      const second = await browser.fetch('/api/client-settings')
      // One periodic timer tick while flush 1 is still blocked, so the timer path also exercises
      // the single-in-flight guard.
      vi.advanceTimersByTime(15)

      expect([first.status, second.status]).toEqual([200, 200])
      expect(first.headers.get('server-timing')).toMatch(/^total;dur=/)
      // Both responses returned while the first flush was still blocked, and neither the second
      // request nor the periodic timer started a concurrent flush.
      expect(flushCalls).toBe(1)
      expect(maxInFlight).toBe(1)
      expect(await storedTimingsOf(web)).toEqual([])
    } finally {
      releaseFirstFlush()
      vi.useRealTimers()
    }
    await api.timingsSettled()

    expect(maxInFlight).toBe(1)
    expect(await storedTimingsOf(web)).toHaveLength(2)
  })

  test('a failed flush leaves responses unchanged and reports once per flush with ID-free context', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const failure = new Error('request_timings insert failed')
    const failingAnonymous: WebDatabase = {
      asUser: web.asUser.bind(web),
      asAdmin: web.asAdmin.bind(web),
      asAnonymous: () => Promise.reject(failure),
    }
    const api = await startApi(failingAnonymous, {
      clock: clock.now,
      // Long enough that no periodic tick lands mid-test and splits the failed batch.
      timingWriter: { flushIntervalMs: 3_600_000 },
    })
    const browser = new Browser(api.origin)
    const channelId = randomUUID()

    const first = await browser.fetch('/api/client-settings')
    const second = await browser.fetch(`/api/channels/${channelId}/videos`)
    const third = await browser.fetch('/api/client-settings')
    await api.timingsSettled()

    expect([first.status, second.status, third.status]).toEqual([200, 401, 200])
    expect(first.headers.get('server-timing')).toMatch(/^total;dur=/)
    expect(await first.json()).toMatchObject({ environment: 'production' })
    expect(api.reporter.reports).toEqual([
      {
        message: 'Request timings could not be saved',
        context: { timingRows: '3' },
        error: failure,
      },
    ])
    expect(JSON.stringify(api.reporter.reports)).not.toContain(channelId)
  })

  test('a synchronous throw from the database adapter is caught and reported without failing the response, and later flushes still run', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const failure = new Error('synchronous adapter failure')
    let shouldThrow = true
    const throwingAnonymous: WebDatabase = {
      asUser: web.asUser.bind(web),
      asAdmin: web.asAdmin.bind(web),
      asAnonymous: (work) => {
        if (shouldThrow) {
          shouldThrow = false
          throw failure
        }
        return web.asAnonymous(work)
      },
    }
    const api = await startApi(throwingAnonymous, {
      clock: clock.now,
      timingWriter: { batchSize: 1 },
    })
    const browser = new Browser(api.origin)

    const first = await browser.fetch('/api/client-settings')
    await api.timingsSettled()
    const second = await browser.fetch('/api/client-settings')
    await api.timingsSettled()

    expect([first.status, second.status]).toEqual([200, 200])
    expect(await first.json()).toMatchObject({ environment: 'production' })
    expect(api.reporter.reports).toEqual([
      {
        message: 'Request timings could not be saved',
        context: { timingRows: '1' },
        error: failure,
      },
    ])
    expect(await storedTimingsOf(web)).toHaveLength(1)
  })

  test('the buffer cap drops the oldest rows when a flush is stalled and reports once when the next flush succeeds', async ({
    web,
    clock,
  }) => {
    const start = new Date('2026-10-07T19:00:00.000Z')
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    let flushCalls = 0
    const stalledAnonymous: WebDatabase = {
      asUser: web.asUser.bind(web),
      asAdmin: web.asAdmin.bind(web),
      asAnonymous: async (work) => {
        flushCalls += 1
        if (flushCalls === 1) await firstFlushBlocked
        return web.asAnonymous(work)
      },
    }
    const api = await startApi(stalledAnonymous, {
      clock: clock.now,
      timingWriter: { batchSize: 1, maxBuffered: 2 },
    })
    const browser = new Browser(api.origin)
    const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)

    try {
      // Request 1 starts flush 1 and blocks; requests 2..5 arrive while flush 1 is in flight, so
      // the oldest two buffered rows (2 and 3) are dropped to stay within maxBuffered = 2.
      for (const second of [0, 1, 2, 3, 4]) {
        clock.set(at(second))
        const response = await browser.fetch('/api/client-settings')
        expect(response.status).toBe(200)
      }
    } finally {
      releaseFirstFlush()
    }
    await api.timingsSettled()

    // A later flush with no new drops must not report the earlier drop count again.
    clock.set(at(5))
    expect((await browser.fetch('/api/client-settings')).status).toBe(200)
    await api.timingsSettled()

    expect((await storedTimingsOf(web)).map(({ finishedAt }) => finishedAt)).toEqual([
      at(0),
      at(3),
      at(4),
      at(5),
    ])
    expect(api.reporter.reports).toEqual([
      {
        message: 'Dropped buffered request timings because the buffer reached its cap',
        context: { droppedTimings: '2' },
      },
    ])
  })

  test('a failed flush after rows were dropped at the cap includes the drop count in its single error report', async () => {
    const start = new Date('2026-10-07T19:00:00.000Z')
    const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)
    const failure = new Error('database still down')
    const reporter = recordingReporter()
    const writer = createRequestTimingWriter({
      database: { asAnonymous: () => Promise.reject(failure) },
      reporter,
      batchSize: 10,
      maxBuffered: 2,
      // Long enough that no periodic tick lands before settled() flushes the single batch.
      flushIntervalMs: 3_600_000,
    })
    try {
      for (const second of [0, 1, 2, 3]) {
        writer.record({
          finishedAt: at(second),
          method: 'GET',
          route: '/api/client-settings',
          status: 200,
          totalMs: 1,
          reads: [],
        })
      }
      await writer.settled()
    } finally {
      await writer.close()
    }

    expect(reporter.reports).toEqual([
      {
        message: 'Request timings could not be saved',
        context: { timingRows: '2', droppedTimings: '2' },
        error: failure,
      },
    ])
  })

  test('the periodic timer flushes buffered rows', async ({ web, clock }) => {
    clock.set(noonToday)
    const reporter = recordingReporter()
    const { promise: timerFlushed, resolve: flushAttempted } = Promise.withResolvers<void>()
    const timerWriter = createRequestTimingWriter({
      database: {
        asAnonymous: async (work) => {
          try {
            return await web.asAnonymous(work)
          } finally {
            flushAttempted()
          }
        },
      },
      reporter,
      flushIntervalMs: 25,
      batchSize: 50,
    })
    try {
      timerWriter.record({
        finishedAt: noonToday,
        method: 'GET',
        route: '/api/client-settings',
        status: 200,
        totalMs: 1.5,
        reads: [],
      })
      await timerFlushed
      await timerWriter.settled()
      expect(reporter.reports).toEqual([])
      expect(await storedTimingsOf(web)).toHaveLength(1)
    } finally {
      await timerWriter.close()
    }
  })

  test('flushes triggered during a request run outside the request async context', async () => {
    const requestContext = new AsyncLocalStorage<string>()
    const observedStores: (string | undefined)[] = []
    const detachedWriter = createRequestTimingWriter({
      database: {
        asAnonymous: () => {
          observedStores.push(requestContext.getStore())
          return Promise.reject(new Error('detached flush failed'))
        },
      },
      reporter: {
        report() {
          observedStores.push(requestContext.getStore())
        },
      },
      flushIntervalMs: 60_000,
      batchSize: 1,
    })
    try {
      requestContext.run('channel-uuid-in-request-scope', () => {
        detachedWriter.record({
          finishedAt: noonToday,
          method: 'GET',
          route: '/api/channels/:channelId/videos',
          status: 200,
          totalMs: 2,
          reads: [],
        })
      })
      await detachedWriter.settled()
    } finally {
      await detachedWriter.close()
    }

    expect(observedStores).toEqual([undefined, undefined])
  })

  const sampleTiming = (route: string, offsetSeconds: number) => ({
    finishedAt: new Date(noonToday.getTime() + offsetSeconds * 1000),
    method: 'GET',
    route,
    status: 200,
    totalMs: 1,
    reads: [] as RequestRead[],
  })

  test('a full batch buffered during an in-flight flush chains immediately once the first flush succeeds', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    const { promise: firstFlushFinished, resolve: firstFlushDone } = Promise.withResolvers<void>()
    const { promise: secondFlushFinished, resolve: secondFlushDone } = Promise.withResolvers<void>()
    let flushCalls = 0
    const writer = createRequestTimingWriter({
      database: {
        asAnonymous: async (work) => {
          flushCalls += 1
          const call = flushCalls
          if (call === 1) await firstFlushBlocked
          const result = await web.asAnonymous(work)
          if (call === 1) firstFlushDone()
          if (call === 2) secondFlushDone()
          return result
        },
      },
      reporter: recordingReporter(),
      batchSize: 2,
      // Long enough that no periodic tick lands mid-test and changes the flush count.
      flushIntervalMs: 3_600_000,
    })

    try {
      writer.record(sampleTiming('/api/one', 1))
      writer.record(sampleTiming('/api/two', 2))
      writer.record(sampleTiming('/api/three', 3))
      writer.record(sampleTiming('/api/four', 4))
      expect(flushCalls).toBe(1)

      releaseFirstFlush()
      await firstFlushFinished
      // Let flush 1's finally handler run and start the chained flush without waiting on the timer.
      await new Promise((resolve) => setImmediate(resolve))
      expect(flushCalls).toBe(2)
      await secondFlushFinished

      expect((await storedTimingsOf(web)).map(({ route }) => route)).toEqual([
        '/api/one',
        '/api/two',
        '/api/three',
        '/api/four',
      ])
    } finally {
      releaseFirstFlush()
      await writer.close()
    }
  })

  test('a failed flush does not immediately chain another flush even when a full batch is waiting', async () => {
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    const { promise: firstFlushDone, resolve: firstFlushRejected } = Promise.withResolvers<void>()
    let flushCalls = 0
    const reporter = recordingReporter()
    const writer = createRequestTimingWriter({
      database: {
        asAnonymous: async () => {
          flushCalls += 1
          if (flushCalls === 1) {
            await firstFlushBlocked
            firstFlushRejected()
            throw new Error('database unavailable')
          }
          throw new Error('unexpected chained flush')
        },
      },
      reporter,
      batchSize: 2,
      // Long enough that no periodic tick lands mid-test and changes the flush count.
      flushIntervalMs: 3_600_000,
    })

    try {
      writer.record(sampleTiming('/api/one', 1))
      writer.record(sampleTiming('/api/two', 2))
      writer.record(sampleTiming('/api/three', 3))
      writer.record(sampleTiming('/api/four', 4))
      expect(flushCalls).toBe(1)

      releaseFirstFlush()
      await firstFlushDone
      await new Promise((resolve) => setImmediate(resolve))

      expect(flushCalls).toBe(1)
      expect(reporter.reports).toHaveLength(1)
    } finally {
      releaseFirstFlush()
      await writer.close()
    }
  })

  test('rows buffered below batchSize while a flush is in flight wait for the next periodic timer tick rather than chaining immediately', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    // Fake only setInterval/clearInterval so the test controls when the periodic tick lands by
    // ordering rather than wall-clock time, while Postgres I/O and setImmediate stay real.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const flushIntervalMs = 5_000
    const reporter = recordingReporter()
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    const { promise: firstFlushFinished, resolve: firstFlushDone } = Promise.withResolvers<void>()
    const { promise: secondFlushFinished, resolve: secondFlushDone } = Promise.withResolvers<void>()
    let flushCalls = 0
    const writer = createRequestTimingWriter({
      database: {
        asAnonymous: async (work) => {
          flushCalls += 1
          const call = flushCalls
          if (call === 1) await firstFlushBlocked
          try {
            return await web.asAnonymous(work)
          } finally {
            if (call === 1) firstFlushDone()
            if (call === 2) secondFlushDone()
          }
        },
      },
      reporter,
      batchSize: 2,
      flushIntervalMs,
    })

    try {
      writer.record(sampleTiming('/api/one', 1))
      writer.record(sampleTiming('/api/two', 2))
      writer.record(sampleTiming('/api/three', 3))
      expect(flushCalls).toBe(1)

      releaseFirstFlush()
      await firstFlushFinished
      // Flush 1's finally runs on the next tick without chaining a partial batch immediately.
      await new Promise((resolve) => setImmediate(resolve))
      expect(flushCalls).toBe(1)

      vi.advanceTimersByTime(flushIntervalMs)
      expect(flushCalls).toBe(2)
      await secondFlushFinished
      await writer.settled()

      expect(reporter.reports).toEqual([])
      expect((await storedTimingsOf(web)).map(({ route }) => route)).toEqual([
        '/api/one',
        '/api/two',
        '/api/three',
      ])
    } finally {
      releaseFirstFlush()
      await writer.close()
      vi.useRealTimers()
    }
  })

  test('settled flushes rows buffered below batchSize while a flush was in flight', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    let flushCalls = 0
    const writer = createRequestTimingWriter({
      database: {
        asAnonymous: async (work) => {
          flushCalls += 1
          if (flushCalls === 1) await firstFlushBlocked
          return web.asAnonymous(work)
        },
      },
      reporter: recordingReporter(),
      batchSize: 2,
      flushIntervalMs: 3_600_000,
    })

    try {
      writer.record(sampleTiming('/api/one', 1))
      writer.record(sampleTiming('/api/two', 2))
      writer.record(sampleTiming('/api/three', 3))
      expect(flushCalls).toBe(1)

      const settled = writer.settled()
      releaseFirstFlush()
      await settled

      expect(flushCalls).toBe(2)
      expect((await storedTimingsOf(web)).map(({ route }) => route)).toEqual([
        '/api/one',
        '/api/two',
        '/api/three',
      ])
    } finally {
      releaseFirstFlush()
      await writer.close()
    }
  })

  test('record keeps nothing and starts no flush once close has started', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const { promise: firstFlushBlocked, resolve: releaseFirstFlush } = Promise.withResolvers<void>()
    let flushCalls = 0
    const writer = createRequestTimingWriter({
      database: {
        asAnonymous: async (work) => {
          flushCalls += 1
          if (flushCalls === 1) await firstFlushBlocked
          return web.asAnonymous(work)
        },
      },
      reporter: recordingReporter(),
      batchSize: 1,
      flushIntervalMs: 3_600_000,
    })

    try {
      writer.record(sampleTiming('/api/before-close', 1))
      expect(flushCalls).toBe(1)

      const closing = writer.close()
      writer.record(sampleTiming('/api/during-close', 2))
      releaseFirstFlush()
      await closing

      writer.record(sampleTiming('/api/after-close', 3))
      await new Promise((resolve) => setImmediate(resolve))
      await writer.settled()

      expect(flushCalls).toBe(1)
      expect((await storedTimingsOf(web)).map(({ route }) => route)).toEqual(['/api/before-close'])
    } finally {
      releaseFirstFlush()
      await writer.close()
    }
  })
})

describe("seam 7: a paid channel's stored history read is timed under its own name (stillstats#886)", () => {
  test("the list, a video's detail and the summary carry it in the header, the line and the stored row on a paid channel, and none on a free one", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { clock: clock.now })
    const { browser, channelId } = await connectedCreator(api, creator, youtubeChannelId, uploads)
    const paths = [
      `/api/channels/${channelId}/videos?window=lifetime`,
      `/api/channels/${channelId}/videos/${videoId}?window=lifetime`,
      `/api/channels/${channelId}/summary?window=lifetime`,
    ]
    // Each screen's stored history entries: the header's, the line's, and the stored row's.
    const historyOf = async () => {
      const carried = []
      for (const path of paths) {
        const read = await timed(api, browser, path)
        expect(read.status).toBe(200)
        expectOneBreakdown(read)
        await api.timingsSettled()
        const stored: RequestTimingEntry[] = (await storedTimingsOf(web)).at(-1)?.reads ?? []
        carried.push({
          header: (read.header ?? '').split(', ').filter((entry) => /storedHistory/.test(entry)),
          line: read.line.history,
          stored: stored.filter(({ name }) => name === 'storedHistory'),
        })
        clock.advance(1_000)
      }
      return carried
    }

    const none = { header: [], line: [], stored: [] }
    expect(await historyOf()).toEqual([none, none, none])

    await subscribeOwner(web, worker, channelId)
    await worker.forChannel(channelId, async (tx) => {
      const day = '2026-10-02'
      await tx.sql
        .insert(reachHistory)
        .values({ channelId, videoId, day, trafficSourceType: 5, impressions: 100, ctr: 0.1 })
      await tx.sql.insert(reachHistoryDays).values({ channelId, day, reportCreatedAt: tx.now })
    })

    // The whole entry, so nothing else about the channel, such as a row count, can join it.
    const entry = { name: 'storedHistory', elapsedMs: expect.any(Number) }
    const one = {
      header: [expect.stringMatching(/^history1-db;desc="storedHistory database";dur=\d+\.\d$/)],
      line: [entry],
      stored: [entry],
    }
    const paid = await historyOf()
    expect(paid).toEqual([one, one, one])
    for (const { line, stored } of paid) {
      expect(stored).toEqual(line)
      expect((line as { elapsedMs: number }[]).every(({ elapsedMs }) => elapsedMs > 0)).toBe(true)
    }
  })
})
