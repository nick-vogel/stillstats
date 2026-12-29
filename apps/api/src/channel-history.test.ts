// Limits: the history here is written straight into its tables, as the worker's download stores
// it, and the rest of the summary is read from the fake Google server. These tests cannot prove a
// real report's numbers; Nick's walk of a paid channel on production (#791) covers them.
import { addDays, type ChannelDay, type ChannelSummaryAnswer } from '@creator-analytics/api-types'
import { reachHistory, reachHistoryDays, type WorkerDatabase } from '@creator-analytics/database'
import { subscribeOwner, test } from '@creator-analytics/database/testing'
import type { FakeChannel } from '@creator-analytics/fake-google'
import pg from 'pg'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import { earlierHistoryDaysOf, earlierHistoryOf, withHistoryOf } from './channel-history.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

const creator = { sub: '305983', email: 'history-reader@example.com', name: 'A History Reader' }

// Noon on 2026-10-07 in Pacific Time, so today is 2026-10-07.
const noonToday = new Date('2026-10-07T19:00:00Z')

// Google answers a video's content type only when it has views.
const metrics = { engagedViews: 10, views: 10, averageViewPercentage: 50, subscribersGained: 0 }

const channel: FakeChannel = {
  createdAt: '2019-03-01T06:00:00Z',
  uploads: [
    {
      videoId: 'v-video',
      title: 'A video',
      publishedAt: '2026-01-01T12:00:00Z',
      creatorContentType: 'videoOnDemand',
      metrics,
    },
    {
      videoId: 'v-short',
      title: 'A short',
      publishedAt: '2026-01-02T12:00:00Z',
      creatorContentType: 'shorts',
      metrics,
    },
  ],
  totals: { engagedViews: 1200, views: 3400, estimatedMinutesWatched: 4500 },
}

async function connectedCreator(api: StartedApi) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-history-reader')
  api.google.setChannel('UC-history-reader', channel)
  api.google.setLastProcessedDay('2026-10-04')
  const channelId = await seedChannel(api, browser, 'UC-history-reader')
  return { browser, channelId }
}

/**
 * The history the worker would store: 2026-10-02 with the video's 100 impressions at 10% and the
 * short's 300 at 2%, 2026-10-03 held with no impression, and 2026-10-04 with the video's 100 at 5%.
 */
async function storeHistory(worker: WorkerDatabase, channelId: string): Promise<void> {
  await worker.forChannel(channelId, async (tx) => {
    const row = { channelId, trafficSourceType: 5 }
    await tx.sql.insert(reachHistory).values([
      { ...row, videoId: 'v-video', day: '2026-10-02', impressions: 100, ctr: 0.1 },
      { ...row, videoId: 'v-short', day: '2026-10-02', impressions: 300, ctr: 0.02 },
      { ...row, videoId: 'v-video', day: '2026-10-04', impressions: 100, ctr: 0.05 },
    ])
    await tx.sql.insert(reachHistoryDays).values(
      ['2026-10-02', '2026-10-03', '2026-10-04'].map((day) => ({
        channelId,
        day,
        reportCreatedAt: tx.now,
      })),
    )
  })
}

async function readSummary(browser: Browser, channelId: string, query: Record<string, string>) {
  const search = new URLSearchParams({
    window: 'custom',
    from: '2026-10-01',
    to: '2026-10-04',
    ...query,
  })
  const response = await browser.fetch(`/api/channels/${channelId}/summary?${search}`)
  return { status: response.status, body: (await response.json()) as ChannelSummaryAnswer }
}

function historyDaysOf({ daily }: ChannelSummaryAnswer) {
  return daily.map(({ day, impressions, ctr }) => ({ day, impressions, ctr }))
}

describe('seam 1: the channel summary of a paid channel carries its impressions and CTR history', () => {
  test("a paid channel's summary answers the range's impressions, the channel CTR, the history's first and newest day, and each held day's numbers", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await subscribeOwner(web, worker, channelId)
    await storeHistory(worker, channelId)

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    // (100 x 0.1 + 300 x 0.02 + 100 x 0.05) / 500
    expect(summary.body.history).toEqual({
      impressions: 500,
      ctr: 0.042,
      firstDay: '2026-10-02',
      newestDay: '2026-10-04',
    })
    expect(historyDaysOf(summary.body)).toEqual([
      { day: '2026-10-01', impressions: undefined, ctr: undefined },
      { day: '2026-10-02', impressions: 400, ctr: 0.04 },
      { day: '2026-10-03', impressions: 0, ctr: null },
      { day: '2026-10-04', impressions: 100, ctr: 0.05 },
    ])
  })

  test("one format's summary counts only the history of that format's videos", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await subscribeOwner(web, worker, channelId)
    await storeHistory(worker, channelId)

    const shorts = await readSummary(browser, channelId, { format: 'short' })

    expect(shorts.body.history).toMatchObject({ impressions: 300, ctr: 0.02 })
    expect(historyDaysOf(shorts.body).map(({ impressions }) => impressions)).toEqual([
      undefined,
      300,
      0,
      0,
    ])
  })

  test("a free channel's summary carries no day's history numbers, whatever is stored", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await storeHistory(worker, channelId)

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    expect(summary.body.daily.filter((day) => 'impressions' in day || 'ctr' in day)).toEqual([])
  })
})

describe('seam 1: a Pro channel whose history holds no day yet (stillstats#835)', () => {
  test('its summary says the history is pending until a day is stored, which a free channel and an ended one with no day never say', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const free = await readSummary(browser, channelId, {})
    await subscribeOwner(web, worker, channelId)
    const waiting = await readSummary(browser, channelId, {})
    await subscribeOwner(web, worker, channelId, {
      status: 'canceled',
      purgeAfter: new Date('2026-11-06T01:00:00Z'),
    })
    const ended = await readSummary(browser, channelId, {})
    await subscribeOwner(web, worker, channelId)
    await storeHistory(worker, channelId)
    const stored = await readSummary(browser, channelId, {})

    expect([free, waiting, ended, stored].map(({ body }) => body.historyPending)).toEqual([
      undefined,
      true,
      undefined,
      undefined,
    ])
    expect(waiting.body.history).toBeUndefined()
    expect(stored.body.history?.firstDay).toBe('2026-10-02')
  })
})

describe('seam 1: an ended channel still reads its history until its purge date', () => {
  // An hour past midnight UTC, so its day is the UTC day, not Pacific Time's 2026-11-05.
  const purgeAfter = new Date('2026-11-06T01:00:00Z')

  test("an ended channel's summary answers its history and the UTC day of its purge date", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await subscribeOwner(web, worker, channelId, { status: 'canceled', purgeAfter })
    await storeHistory(worker, channelId)

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    expect(summary.body.history).toEqual({
      impressions: 500,
      ctr: 0.042,
      firstDay: '2026-10-02',
      newestDay: '2026-10-04',
      purgeDate: '2026-11-06',
    })
    expect(historyDaysOf(summary.body).map(({ impressions }) => impressions)).toEqual([
      undefined,
      400,
      0,
      100,
    ])
  })

  test('past its purge date, an ended channel reads no history, though its rows are still stored', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await subscribeOwner(web, worker, channelId, { status: 'canceled', purgeAfter })
    await storeHistory(worker, channelId)
    clock.set(new Date(purgeAfter.getTime() + 1000))

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    expect(summary.body.history).toBeUndefined()
    expect(summary.body.daily.filter((day) => 'impressions' in day || 'ctr' in day)).toEqual([])
  })

  test("an ended channel whose purge date passes between the summary's own history read and the earlier one reads no earlier history, though its rows are still stored", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId } = await connectedCreator(api)
    const userId = await userIdOf(web, creator.email)
    await subscribeOwner(web, worker, channelId, { status: 'canceled', purgeAfter })
    await storeHistory(worker, channelId)
    await storeEarlierHistory(worker, channelId, earlierDays)
    const days = ['2026-10-02', '2026-10-03', '2026-10-04'].map((day) => ({
      day,
      engagedViews: 0,
      views: 0,
      estimatedMinutesWatched: 0,
    }))

    // The summary reads its own history and the earlier range's in two scopes, in this order.
    const own = await web.asUser(userId, (tx) => withHistoryOf(tx, channelId, days, 'all'))
    clock.set(new Date(purgeAfter.getTime() + 1000))
    const earlier = await web.asUser(userId, (tx) =>
      earlierHistoryOf(tx, channelId, { from: '2026-09-27', to: '2026-09-30' }, 'all'),
    )

    expect([own.history?.impressions, earlier]).toEqual([500, { refusal: 'history_not_held' }])
  })
})

// The earlier range (stillstats#248, stillstats#533). The summary's custom range here, 2026-10-01
// to 2026-10-04, is a part of a month from its first day, so its matching earlier range is the
// same part of the month before, 2026-09-01 to 2026-09-04.
const earlierDays = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04']

/**
 * The history the worker would store over the earlier range: on `days` alone, 2026-09-01 with the
 * video's 200 impressions at 25% and the short's 200 at 12.5%, and each other day held with no
 * impression.
 */
async function storeEarlierHistory(
  worker: WorkerDatabase,
  channelId: string,
  days: string[],
): Promise<void> {
  await worker.forChannel(channelId, async (tx) => {
    const row = { channelId, trafficSourceType: 5, day: '2026-09-01' }
    if (days.includes(row.day)) {
      await tx.sql.insert(reachHistory).values([
        { ...row, videoId: 'v-video', impressions: 200, ctr: 0.25 },
        { ...row, videoId: 'v-short', impressions: 200, ctr: 0.125 },
      ])
    }
    if (days.length === 0) return
    await tx.sql
      .insert(reachHistoryDays)
      .values(days.map((day) => ({ channelId, day, reportCreatedAt: tx.now })))
  })
}

/** The messages of an error and of each cause under it, outermost first. */
function causesOf(error: unknown): string[] {
  return error instanceof Error ? [error.message, ...causesOf(error.cause)] : []
}

/** A statement as Drizzle hands it to the Postgres driver. */
type DriverQuery = (query: { text: string }, params?: unknown[]) => Promise<pg.QueryResult>

const readsReachHistory = (query: { text?: string }) =>
  query.text?.includes('from "reach_history"') ?? false

/**
 * Makes each read of the stored impressions over the earlier range fail in Postgres, as a timeout
 * would: the read's own statement, sent with a first day that is no date. The range's own read,
 * from 2026-10-01, runs as it is.
 */
function failEarlierReachReads(): void {
  const send = pg.Client.prototype.query as DriverQuery
  const failing: DriverQuery = function (this: pg.Client, query, params) {
    const sent = readsReachHistory(query)
      ? params?.map((param) => (param === '2026-09-01' ? '2026-09-31' : param))
      : params
    return send.call(this, query, sent)
  }
  vi.spyOn(pg.Client.prototype, 'query').mockImplementation(failing as never)
}

/** How many rows Postgres answers to each read of the stored impressions `work` makes, in order. */
async function reachRowsReadBy(work: () => Promise<unknown>): Promise<number[]> {
  const sent = vi.spyOn(pg.Client.prototype, 'query')
  await work()
  const answers = sent.mock.calls.flatMap(([query], i) =>
    readsReachHistory(query as { text?: string })
      ? [sent.mock.results[i]?.value as unknown as Promise<pg.QueryResult>]
      : [],
  )
  return (await Promise.all(answers)).map(({ rows }) => rows.length)
}

/** Two rows of one video on the day whose impressions sum past a 32-bit integer. */
function storeOverflowingDay(worker: WorkerDatabase, channelId: string, day: string) {
  return worker.forChannel(channelId, (tx) =>
    tx.sql.insert(reachHistory).values(
      [6, 7].map((trafficSourceType) => ({
        channelId,
        trafficSourceType,
        videoId: 'v-video',
        day,
        impressions: 2_000_000_000,
        ctr: 0.1,
      })),
    ),
  )
}

/**
 * A paid channel whose history holds the summary's days, and the earlier `days` given.
 */
async function paidWithHistory(
  web: Parameters<typeof startApi>[0],
  worker: WorkerDatabase,
  days: string[],
) {
  const api = await startApi(web)
  const { browser, channelId } = await connectedCreator(api)
  await subscribeOwner(web, worker, channelId)
  await storeHistory(worker, channelId)
  await storeEarlierHistory(worker, channelId, days)
  return { api, browser, channelId }
}

describe("seam 1: the earlier range's impressions and CTR come from the stored history (stillstats#278)", () => {
  // The earlier range's days are read for the charts too (stillstats#281), their daily series one
  // query more.
  test('with the history holding every day of the earlier range, the earlier part carries its impressions and CTR, and the cold read makes no Analytics query more than the sum cards and the charts do', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { api, browser, channelId } = await paidWithHistory(web, worker, earlierDays)

    const summary = await readSummary(browser, channelId, {})

    // (200 x 0.25 + 200 x 0.125) / 400
    expect(summary.body.earlier?.totals?.history).toEqual({ impressions: 400, ctr: 0.1875 })
    // The last processed day's search, the totals, the daily series and the uploads' content
    // types, then the earlier range's totals and its daily series: no revenue read without
    // revenue consent, and none for the history.
    expect(api.google.analyticsRequests).toHaveLength(6)
  })

  test("one format's earlier part counts only the history of that format's videos", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await paidWithHistory(web, worker, earlierDays)

    const shorts = await readSummary(browser, channelId, { format: 'short' })

    expect(shorts.body.earlier?.totals?.history).toEqual({ impressions: 200, ctr: 0.125 })
  })

  test.for([
    { case: 'part of the earlier range, from after its start', days: earlierDays.slice(1) },
    {
      case: 'the earlier range but a day of a Free period',
      days: earlierDays.filter((day) => day !== '2026-09-03'),
    },
    { case: 'none of the earlier range', days: [] },
  ])(
    'with the history holding $case, the earlier part carries why it has no impressions or CTR, and its other totals',
    async ({ days }, { web, worker, clock }) => {
      clock.set(noonToday)
      const { browser, channelId } = await paidWithHistory(web, worker, days)

      const summary = await readSummary(browser, channelId, {})

      expect(summary.body.earlier?.totals).toMatchObject({
        engagedViews: expect.any(Number),
        history: { refusal: 'history_not_held' },
      })
    },
  )

  test("a failed read of the earlier range's stored history refuses its impressions and CTR alone, is reported, and the summary lands with its own figures", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { api, browser, channelId } = await paidWithHistory(web, worker, earlierDays)
    failEarlierReachReads()

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    expect(summary.body.history).toMatchObject({ impressions: 500 })
    expect(summary.body.earlier?.totals).toMatchObject({
      engagedViews: expect.any(Number),
      history: { refusal: 'history_failed' },
    })
    const report = api.reporter.reports.find(
      ({ message }) => message === "The earlier range's stored history could not be read",
    )
    expect(causesOf(report?.error).join(' ')).toMatch(/out of range/)
  })

  test('the earlier part carries impressions and CTR exactly when the summary carries its own history: none while the channel is free, whatever is stored, and both once it is paid', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await storeHistory(worker, channelId)
    await storeEarlierHistory(worker, channelId, earlierDays)
    const free = await readSummary(browser, channelId, {})
    await subscribeOwner(web, worker, channelId)

    const paid = await readSummary(browser, channelId, {})

    expect(
      [free, paid].map(({ body }) => [
        'history' in body,
        'history' in (body.earlier?.totals ?? {}),
      ]),
    ).toEqual([
      [false, false],
      [true, true],
    ])
  })

  /**
   * A channel subscribed as `subscription` gives, paid by default, whose history holds the earlier
   * `days` given, with 1,000 more of the video's impressions at 50% on 2026-09-03, and the range's
   * `held` days, by default its first two, 2026-10-01 and 2026-10-02, with the video's 100
   * impressions at 10% on each, and none of its other days, so the days after the last held are a
   * lag while the channel is paid.
   */
  async function historyShortAtTheEnd(
    web: Parameters<typeof startApi>[0],
    worker: WorkerDatabase,
    days: string[],
    subscription: Parameters<typeof subscribeOwner>[3] = {},
    held = ['2026-10-01', '2026-10-02'],
  ) {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await subscribeOwner(web, worker, channelId, subscription)
    await storeEarlierHistory(worker, channelId, days)
    await worker.forChannel(channelId, async (tx) => {
      const row = { channelId, trafficSourceType: 5, videoId: 'v-video' }
      await tx.sql
        .insert(reachHistory)
        .values([
          { ...row, day: '2026-09-03', impressions: 1000, ctr: 0.5 },
          ...held.map((day) => ({ ...row, day, impressions: 100, ctr: 0.1 })),
        ])
      await tx.sql
        .insert(reachHistoryDays)
        .values(held.map((day) => ({ channelId, day, reportCreatedAt: tx.now })))
    })
    return { browser, channelId }
  }

  // stillstats#534: the earlier line's impressions and CTR are the card's, so its running total
  // ends on the card's earlier figure.
  test("while the history has not delivered the range's last days, the earlier days carry impressions and CTR only through the day the earlier part counts", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await historyShortAtTheEnd(web, worker, earlierDays)

    const summary = await readSummary(browser, channelId, {})

    // 2026-09-01 and 2026-09-02 against the range's days 1 and 2: 2026-09-03's 1,000 count not.
    expect(summary.body.history).toMatchObject({ impressions: 200 })
    expect(summary.body.earlier?.totals?.history).toEqual({ impressions: 400, ctr: 0.1875 })
    expect(earlierHistoryDaysIn(summary.body)).toEqual([
      { day: '2026-09-01', impressions: 400, ctr: 0.1875 },
      { day: '2026-09-02', impressions: 0, ctr: null },
      { day: '2026-09-03', impressions: undefined, ctr: undefined },
      { day: '2026-09-04', impressions: undefined, ctr: undefined },
    ])
  })

  test("while the history has not delivered the range's last days, an earlier range it holds only the matching days of still compares", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await historyShortAtTheEnd(web, worker, earlierDays.slice(0, 2))

    const summary = await readSummary(browser, channelId, {})

    expect(summary.body.earlier?.totals?.history).toEqual({ impressions: 400, ctr: 0.1875 })
  })

  test("while the history has not delivered the range's last days, an earlier range it lacks one of the matching days of carries why it has no impressions or CTR", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await historyShortAtTheEnd(web, worker, earlierDays.slice(1))

    const summary = await readSummary(browser, channelId, {})

    expect(summary.body.earlier?.totals?.history).toEqual({ refusal: 'history_not_held' })
  })

  test("days at the range's end the history lacks while it holds a later day are a gap, not a lag, so the earlier part counts the whole earlier range", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await historyShortAtTheEnd(web, worker, earlierDays)
    // A Free period over 2026-10-03 and 2026-10-04, and the history held again from 2026-10-05.
    await worker.forChannel(channelId, (tx) =>
      tx.sql
        .insert(reachHistoryDays)
        .values({ channelId, day: '2026-10-05', reportCreatedAt: tx.now }),
    )

    const summary = await readSummary(browser, channelId, {})

    expect(summary.body.earlier?.totals?.history).toMatchObject({ impressions: 1400 })
  })

  test("days at the range's end the history lacks after a gap in the range are no lag, so the earlier part counts the whole earlier range", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    // The range's 2026-10-01 and 2026-10-03 held, 2026-10-02 a gap and 2026-10-04 not delivered.
    const { browser, channelId } = await historyShortAtTheEnd(web, worker, earlierDays, {}, [
      '2026-10-01',
      '2026-10-03',
    ])
    await worker.forChannel(channelId, (tx) =>
      tx.sql.insert(reachHistory).values({
        channelId,
        trafficSourceType: 5,
        videoId: 'v-video',
        day: '2026-09-04',
        impressions: 600,
        ctr: 0.5,
      }),
    )

    const summary = await readSummary(browser, channelId, {})

    // 2026-09-01's 400, 2026-09-03's 1,000 and 2026-09-04's 600: the whole earlier range.
    expect(summary.body.earlier?.totals?.history).toMatchObject({ impressions: 2000 })
  })

  test("an ended channel's history delivers no more days, so days at the range's end it lacks are not a lag, and the earlier part counts the whole earlier range", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await historyShortAtTheEnd(web, worker, earlierDays, {
      status: 'canceled',
      purgeAfter: new Date('2026-11-06T01:00:00Z'),
    })

    const summary = await readSummary(browser, channelId, {})

    expect(summary.body.earlier?.totals?.history).toMatchObject({ impressions: 1400 })
  })
})

// Another user, whose channel's stored history the creator's reads must never count.
const otherUser = { sub: '305984', email: 'history-other@example.com', name: 'Another Reader' }

/**
 * A second channel of the creator's and a channel of another user's, each with history held on
 * every earlier day and far larger figures than the creator's, so a read that let either channel's
 * rows through would change the figures the tests expect.
 */
async function otherChannelsWithEarlierHistory(
  api: StartedApi,
  worker: WorkerDatabase,
  browser: Browser,
): Promise<void> {
  api.google.setChannel('UC-history-second', channel)
  const second = await seedChannel(api, browser, 'UC-history-second')
  api.google.setChannel('UC-history-other', channel)
  const others = await seedChannel(api, await signIn(api, otherUser), 'UC-history-other')
  for (const channelId of [second, others]) {
    await worker.forChannel(channelId, async (tx) => {
      await tx.sql.insert(reachHistory).values(
        earlierDays.map((day) => ({
          channelId,
          trafficSourceType: 5,
          videoId: 'v-video',
          day,
          impressions: 7000,
          ctr: 0.5,
        })),
      )
      await tx.sql
        .insert(reachHistoryDays)
        .values(earlierDays.map((day) => ({ channelId, day, reportCreatedAt: tx.now })))
    })
  }
}

/**
 * A paid channel whose history holds the earlier `days` given,
 * beside other channels whose history holds every earlier day (`otherChannelsWithEarlierHistory`).
 */
async function chartingWithHistory(
  web: Parameters<typeof startApi>[0],
  worker: WorkerDatabase,
  days: string[],
) {
  const { api, browser, channelId } = await paidWithHistory(web, worker, days)
  await otherChannelsWithEarlierHistory(api, worker, browser)
  return { api, browser, channelId }
}

/** The earlier range's days as `historyDaysOf` reads the summary's own. */
function earlierHistoryDaysIn({ earlier }: ChannelSummaryAnswer) {
  return earlier?.daily?.map(({ day, impressions, ctr }) => ({ day, impressions, ctr }))
}

describe("seam 1: the earlier range's days carry the stored history's impressions and CTR on the days it holds (stillstats#281)", () => {
  test('each earlier day the history holds carries its impressions and CTR, and a day it does not hold carries neither', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await chartingWithHistory(web, worker, [
      '2026-09-01',
      '2026-09-03',
    ])

    const summary = await readSummary(browser, channelId, {})

    expect(earlierHistoryDaysIn(summary.body)).toEqual([
      { day: '2026-09-01', impressions: 400, ctr: 0.1875 },
      { day: '2026-09-02', impressions: undefined, ctr: undefined },
      { day: '2026-09-03', impressions: 0, ctr: null },
      { day: '2026-09-04', impressions: undefined, ctr: undefined },
    ])
  })

  test("one format's earlier days count only the history of that format's videos", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await chartingWithHistory(web, worker, earlierDays)

    const shorts = await readSummary(browser, channelId, { format: 'short' })

    expect(earlierHistoryDaysIn(shorts.body)?.[0]).toEqual({
      day: '2026-09-01',
      impressions: 200,
      ctr: 0.125,
    })
  })

  test("a free channel's earlier days carry no impressions or CTR, whatever is stored, as its own days carry none", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await storeHistory(worker, channelId)
    await storeEarlierHistory(worker, channelId, earlierDays)

    const summary = await readSummary(browser, channelId, {})

    expect(summary.body.earlier?.daily).toHaveLength(4)
    expect(summary.body.earlier?.daily?.some((day) => 'impressions' in day)).toBe(false)
  })

  test("a failed read of the earlier days' stored history leaves them without impressions or CTR, is reported, and the summary lands with its own figures", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { api, browser, channelId } = await chartingWithHistory(web, worker, earlierDays)
    failEarlierReachReads()

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    expect(summary.body.history).toMatchObject({ impressions: 500 })
    expect(summary.body.earlier?.daily).toHaveLength(4)
    expect(summary.body.earlier?.daily?.some((day) => 'impressions' in day)).toBe(false)
    const report = api.reporter.reports.find(
      ({ message }) => message === "The earlier range's stored history by day could not be read",
    )
    expect(causesOf(report?.error).join(' ')).toMatch(/out of range/)
  })
})

describe('seam 1: Postgres sums the stored history by day (stillstats#859)', () => {
  test("each of a summary's history reads answers one row for each day with impressions, whatever the videos", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await chartingWithHistory(web, worker, earlierDays)

    const rows = await reachRowsReadBy(() => readSummary(browser, channelId, {}))

    // The range's 2026-10-02 and 2026-10-04, then 2026-09-01 for the earlier totals and again for
    // the earlier days.
    expect(rows).toEqual([2, 1, 1])
  })

  test("one format's reads answer only the days of that format's videos, and a video with no known format counts in every format alone", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await chartingWithHistory(web, worker, earlierDays)
    // A video the channel's uploads no longer list, so its format is not known.
    await worker.forChannel(channelId, (tx) =>
      tx.sql.insert(reachHistory).values({
        channelId,
        trafficSourceType: 5,
        videoId: 'v-gone',
        day: '2026-10-03',
        impressions: 50,
        ctr: 0.1,
      }),
    )
    const every = await readSummary(browser, channelId, {})

    let shorts = every
    const rows = await reachRowsReadBy(async () => {
      shorts = await readSummary(browser, channelId, { format: 'short' })
    })

    expect(rows).toEqual([1, 1, 1])
    expect(every.body.history).toMatchObject({ impressions: 550 })
    expect(shorts.body.history).toMatchObject({ impressions: 300, ctr: 0.02 })
  })

  test('a channel whose day passes a 32-bit integer of impressions still gets its figures, in the range and in the earlier one', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const { browser, channelId } = await paidWithHistory(web, worker, earlierDays)
    await storeOverflowingDay(worker, channelId, '2026-10-03')
    await storeOverflowingDay(worker, channelId, '2026-09-02')

    const summary = await readSummary(browser, channelId, {})

    expect(summary.status).toBe(200)
    expect(summary.body.history).toMatchObject({ impressions: 4_000_000_500 })
    expect(historyDaysOf(summary.body)[2]).toEqual({
      day: '2026-10-03',
      impressions: 4_000_000_000,
      ctr: 0.1,
    })
    expect(summary.body.earlier?.totals?.history).toMatchObject({ impressions: 4_000_000_400 })
  })
})

describe("the earlier range's impressions and CTR while the history lags, by matching date (stillstats#533)", () => {
  /** The selected days from `from` to `to`, the history holding them through `heldThrough`. */
  function daysHeldThrough(from: string, to: string, heldThrough: string): ChannelDay[] {
    const days: ChannelDay[] = []
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const zero = {
        day,
        engagedViews: 0,
        views: 0,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 0,
      }
      days.push(day <= heldThrough ? { ...zero, impressions: 1, ctr: 0.1 } : zero)
    }
    return days
  }

  it.for([
    {
      name: '2025 held through 1 March counts 2024 through 1 March, past its leap day',
      selected: ['2025-01-01', '2025-12-31', '2025-03-01'],
      earlier: { from: '2024-01-01', to: '2024-12-31', match: { by: 'year' } },
      counted: { from: '2024-01-01', to: '2024-03-01' },
    },
    {
      name: 'Last 12 months from 29 February 2024 held through 31 March counts the months before through 31 March 2023',
      selected: ['2024-02-29', '2025-02-28', '2024-03-31'],
      earlier: { from: '2023-03-01', to: '2024-02-28', match: { by: 'months', months: 12 } },
      counted: { from: '2023-03-01', to: '2023-03-31' },
    },
    {
      name: 'a complete November counts all 31 days of October',
      selected: ['2026-11-01', '2026-11-30', '2026-11-30'],
      earlier: { from: '2026-10-01', to: '2026-10-31', match: { by: 'month' } },
      counted: { from: '2026-10-01', to: '2026-10-31' },
    },
    {
      name: 'a complete February 2025 counts all of January',
      selected: ['2025-02-01', '2025-02-28', '2025-02-28'],
      earlier: { from: '2025-01-01', to: '2025-01-31', match: { by: 'month' } },
      counted: { from: '2025-01-01', to: '2025-01-31' },
    },
  ] as const)('$name', ({ selected: [from, to, heldThrough], earlier, counted }) => {
    expect(
      earlierHistoryDaysOf(earlier, daysHeldThrough(from, to, heldThrough), {
        newestDay: heldThrough,
      }),
    ).toEqual(counted)
  })
})
