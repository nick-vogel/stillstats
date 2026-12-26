// Limits: these tests read from the fake Google server, so they cannot prove Google's real channel
// totals, which days its daily series leaves out, how late its last processed day runs or its real
// quota accounting. Nor can they show Google's real `statistics.subscriberCount`: its rounding to
// three significant figures, what it answers the owner of a channel that hides its count, or
// whether it ever leaves the part out. Nick reading his own channel's summary on the deployed
// product covers those: the Subscribers card beside the count on his channel page, and again with
// the count hidden on YouTube. Nor can a recorded answer show whether Google takes the daily
// series' seven metrics, subscribers lost, average view duration and average view percentage among
// them, in one `dimensions=day` query, for every format and with each format's filter: the live
// check of 2026-12-21 recorded in `channel-daily-series.ts` showed it does, and Nick reading his
// own channel's summary on the deployed product covers any change since.
import type { ChannelSummaryAnswer } from '@creator-analytics/api-types'
import {
  earlierRangeExamples,
  matchingEarlierExamples,
  monthWindowExamples,
} from '@creator-analytics/api-types/testing'
import {
  connections,
  deletionRequests,
  quotaUsage,
  readCache,
  type WebDatabase,
} from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import type { FakeChannel, FakeRevenue, FakeUpload } from '@creator-analytics/fake-google'
import { quotaDayOf } from '@creator-analytics/youtube-gateway'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { badRangeQueries, metricQueriesOf } from '../test/custom-range.ts'
import {
  channelsOf,
  connect,
  giveRevenueConsent,
  savePreferences,
  seedChannel,
  signIn,
  userIdOf,
} from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import { summariseChannel } from './channel-summary.ts'

// Emails no other test file signs in with. Test files run in parallel against one database, and
// two files that sign in the same emails in a different order deadlock on the unique email index.
const creator = { sub: '305849', email: 'summariser@example.com', name: 'A Summariser' }
const otherCreator = {
  sub: '405849',
  email: 'other-summariser@example.com',
  name: 'Another Summariser',
}

// Noon on 2026-10-07 in Pacific Time, so today is 2026-10-07.
const noonToday = new Date('2026-10-07T19:00:00Z')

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

/** Signs the creator in and connects their channel, which the fake holds as given. */
async function connectedCreator(api: StartedApi, fakeChannel: FakeChannel = channel) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-summariser')
  api.google.setChannel('UC-summariser', fakeChannel)
  const channelId = await seedChannel(api, browser, 'UC-summariser')
  return { browser, channelId }
}

async function readSummary(
  browser: Browser,
  channelId: string,
  query: Record<string, string> | [string, string][] = {},
) {
  const search = new URLSearchParams(query)
  const response = await browser.fetch(`/api/channels/${channelId}/summary?${search}`)
  return { status: response.status, body: (await response.json()) as ChannelSummaryAnswer }
}

function readSummaries(browser: Browser, channelId: string, windows: string[]) {
  return Promise.all(windows.map((window) => readSummary(browser, channelId, { window })))
}

function readAnalyticsQuota(web: WebDatabase) {
  return web.asUser('quota-reader', (tx) =>
    tx.sql
      .select({ units: quotaUsage.units })
      .from(quotaUsage)
      .where(eq(quotaUsage.api, 'analytics')),
  )
}

// 90% of the Analytics API's 100,000 queries a day.
const usableAnalyticsQueries = 90_000

/** Spends all but the next `left` queries of the Analytics API's usable quota for today. */
async function spendAnalyticsQuotaToTheLast(web: WebDatabase, left: number) {
  await web.asUser('quota-writer', async (tx) => {
    await tx.sql.insert(quotaUsage).values({
      api: 'analytics',
      quotaDay: quotaDayOf(tx.now),
      units: usableAnalyticsQueries - left,
    })
  })
}

/** Spends all but the next two queries of the Analytics API's usable quota for today. */
function spendAnalyticsQuotaToTheLastTwoQueries(web: WebDatabase) {
  return spendAnalyticsQuotaToTheLast(web, 2)
}

/** The metrics the channel's totals ask Google for, in the order they ask for them. */
const totalsMetrics =
  'engagedViews,views,estimatedMinutesWatched,subscribersGained,averageViewDuration,averageViewPercentage'

/**
 * The Analytics queries that asked for the channel's totals, watch time, subscribers gained,
 * average view duration and average view percentage too, with no dimension.
 */
function totalsQueriesOf(api: StartedApi) {
  return api.google.analyticsRequests.filter(
    (query) => !query.has('dimensions') && query.get('metrics') === totalsMetrics,
  )
}

/** The metrics the channel's daily series asks Google for, in the order it asks for them. */
const dayMetrics =
  'engagedViews,views,estimatedMinutesWatched,subscribersGained,subscribersLost,averageViewDuration,averageViewPercentage'

/**
 * The Analytics queries that asked for the channel's day by day numbers, with `dimensions=day`, its
 * subscribers and average view duration too: every format's with no filter, one format's with a
 * `creatorContentType==` filter.
 */
function dailyQueriesOf(api: StartedApi, { filtered }: { filtered: boolean }) {
  return api.google.analyticsRequests.filter(
    (query) =>
      query.get('dimensions') === 'day' &&
      query.get('metrics') === dayMetrics &&
      query.has('filters') === filtered,
  )
}

/** A day of the summary's daily series with no numbers from YouTube. */
function zeroDay(day: string) {
  return {
    day,
    engagedViews: 0,
    views: 0,
    estimatedMinutesWatched: 0,
    subscribersGained: 0,
    subscribersLost: 0,
    averageViewDuration: 0,
    averageViewPercentage: 0,
  }
}

/** The API with the suite's flags, and `flags` as given. */
function startSummaryApi(web: WebDatabase) {
  return startApi(web)
}

/**
 * The creator's comparison switch off, so the summary reads no earlier range. A test that counts
 * the summary's own queries, date ranges or quota, over a window with an earlier range, saves this
 * (stillstats#489). Their titles describe the summary with the switch off.
 */
const noEarlierRange = { compareToEarlierRange: false }

describe('seam 1: the channel summary over a calendar window or lifetime', () => {
  test("the summary answers YouTube's own channel totals over the window, watch time included", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await savePreferences(browser, noEarlierRange)
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last28' })

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({
      window: 'last28',
      engagedViews: 1200,
      views: 3400,
      estimatedMinutesWatched: 4500,
    })
    // A calendar window ends at the last processed day, so it holds its full 28 days of numbers.
    expect(
      totalsQueriesOf(api).map((query) => [query.get('startDate'), query.get('endDate')]),
    ).toEqual([['2026-09-07', '2026-10-04']])
  })

  test("the summary answers YouTube's own subscribers gained and average view duration for the channel, in the totals query it already sends", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await savePreferences(browser, noEarlierRange)
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last28' })

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({ subscribersGained: 46, averageViewDuration: 212 })
    // The totals query asks for both, and no other query is sent for them: without revenue
    // consent the totals are the summary's only query with no dimension.
    const withNoDimension = api.google.analyticsRequests.filter((query) => !query.has('dimensions'))
    expect(withNoDimension).toEqual(totalsQueriesOf(api))
    expect(withNoDimension).toHaveLength(1)
  })

  test('without a window, the summary covers the last 28 days', async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await savePreferences(browser, noEarlierRange)

    const summary = await readSummary(browser, channelId)

    expect(summary.body.window).toBe('last28')
    expect(
      totalsQueriesOf(api).map((query) => [query.get('startDate'), query.get('endDate')]),
    ).toEqual([['2026-09-10', '2026-10-07']])
  })

  test("lifetime covers the channel's creation day in Pacific Time to today", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    const summary = await readSummary(browser, channelId, { window: 'lifetime' })

    expect(summary.body.window).toBe('lifetime')
    expect(
      totalsQueriesOf(api).map((query) => [query.get('startDate'), query.get('endDate')]),
    ).toEqual([['2019-02-28', '2026-10-07']])
  })

  test('a window after publish is refused with window_after_publish before any read', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const before = api.google.dataApiRequests.length

    const windows = ['first1', 'first7', 'first28', 'first90', 'first365']
    const refused = await readSummaries(browser, channelId, windows)

    expect(refused).toEqual(
      windows.map(() => ({ status: 400, body: { error: 'window_after_publish' } })),
    )
    expect(api.google.dataApiRequests).toHaveLength(before)
    expect(api.google.analyticsRequests).toHaveLength(0)
  })

  test('an unknown window is refused with invalid_window before any read', async ({ web }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const before = api.google.dataApiRequests.length

    const refused = await readSummaries(browser, channelId, ['last30', 'First7', ''])

    expect(refused).toEqual(
      Array.from({ length: 3 }, () => ({ status: 400, body: { error: 'invalid_window' } })),
    )
    expect(api.google.dataApiRequests).toHaveLength(before)
    expect(api.google.analyticsRequests).toHaveLength(0)
  })

  test("the daily series runs from the first day of the window to the last processed day, with its watch time, subscribers gained and lost and YouTube's own average view duration, and zeros for a day YouTube leaves out", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      days: {
        '2026-09-27': { engagedViews: 1, views: 2, estimatedMinutesWatched: 3 },
        '2026-10-01': {
          engagedViews: 5,
          views: 9,
          estimatedMinutesWatched: 42,
          subscribersGained: 4,
          subscribersLost: 1,
          averageViewDuration: 280,
          averageViewPercentage: 0,
        },
        '2026-10-03': { engagedViews: 7, views: 11, subscribersGained: 1, subscribersLost: 6 },
        '2026-10-04': {
          engagedViews: 3,
          views: 4,
          estimatedMinutesWatched: 12,
          averageViewDuration: 180,
        },
        '2026-10-05': { engagedViews: 8, views: 8, estimatedMinutesWatched: 20 },
      },
    })
    await savePreferences(browser, noEarlierRange)
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.lastProcessedDay).toBe('2026-10-04')
    expect(summary.body.daily).toEqual([
      zeroDay('2026-09-28'),
      zeroDay('2026-09-29'),
      zeroDay('2026-09-30'),
      {
        day: '2026-10-01',
        engagedViews: 5,
        views: 9,
        estimatedMinutesWatched: 42,
        subscribersGained: 4,
        subscribersLost: 1,
        averageViewDuration: 280,
        averageViewPercentage: 0,
      },
      zeroDay('2026-10-02'),
      {
        day: '2026-10-03',
        engagedViews: 7,
        views: 11,
        estimatedMinutesWatched: 0,
        subscribersGained: 1,
        subscribersLost: 6,
        averageViewDuration: 0,
        averageViewPercentage: 0,
      },
      {
        day: '2026-10-04',
        engagedViews: 3,
        views: 4,
        estimatedMinutesWatched: 12,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 180,
        averageViewPercentage: 0,
      },
    ])
    // The new figures ride in the one day by day query the series already sends, its metrics in the
    // order the 2026-12-21 live check sent them.
    const asksEngagedViewsByDay = api.google.analyticsRequests.filter(
      (query) =>
        query.get('dimensions') === 'day' &&
        query.get('metrics')?.startsWith('engagedViews,views,estimatedMinutesWatched'),
    )
    expect(asksEngagedViewsByDay).toHaveLength(1)
    expect(asksEngagedViewsByDay).toEqual(dailyQueriesOf(api, { filtered: false }))
  })

  // The key the channel's daily series was cached under before its days carried subscribers and
  // average view duration: the read's name, then the range.
  test('a daily series cached before its days carried subscribers gained and lost and average view duration is read again from Google', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      days: {
        '2026-10-01': {
          engagedViews: 5,
          views: 9,
          estimatedMinutesWatched: 42,
          subscribersGained: 2,
          subscribersLost: 3,
          averageViewDuration: 280,
          averageViewPercentage: 0,
        },
      },
    })
    await savePreferences(browser, noEarlierRange)
    // With no row after 2026-10-01, the last 7 days end four days before today, on 2026-10-03.
    await worker.forChannel(channelId, (tx) =>
      tx.sql.insert(readCache).values({
        channelId,
        key: 'channelDailySeries:v2:2026-09-27:2026-10-03',
        payload: {
          value: [{ day: '2026-10-01', engagedViews: 99, views: 99, estimatedMinutesWatched: 99 }],
        },
        fetchedAt: tx.now,
        expiresAt: new Date(tx.now.getTime() + 6 * 60 * 60 * 1000),
      }),
    )

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.daily).toContainEqual({
      day: '2026-10-01',
      engagedViews: 5,
      views: 9,
      estimatedMinutesWatched: 42,
      subscribersGained: 2,
      subscribersLost: 3,
      averageViewDuration: 280,
      averageViewPercentage: 0,
    })
    expect(dailyQueriesOf(api, { filtered: false })).toHaveLength(1)
  })

  test('with a last processed day four days before today, an active channel gets no zero day after it: the daily series and the summary end there', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const days = Object.fromEntries(
      ['09-27', '09-28', '09-29', '09-30', '10-01', '10-02', '10-03'].map((day) => [
        `2026-${day}`,
        { engagedViews: 10, views: 10, estimatedMinutesWatched: 10 },
      ]),
    )
    const { browser, channelId } = await connectedCreator(api, { ...channel, days })
    api.google.setLastProcessedDay('2026-10-03')

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.lastProcessedDay).toBe('2026-10-03')
    expect(summary.body.daily.map(({ day }) => day)).toEqual(Object.keys(days))
    expect(summary.body.daily.every(({ views }) => views === 10)).toBe(true)
  })

  test('with a latest row day older than four days before today, the daily series still holds every day of the window, and the summary says Google has processed through four days before today', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    // An idle channel: its last day with a row is 2026-09-20.
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      days: { '2026-09-20': { engagedViews: 5, views: 9, estimatedMinutesWatched: 42 } },
    })

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.lastProcessedDay).toBe('2026-10-03')
    expect(summary.body.daily).toEqual(
      ['09-27', '09-28', '09-29', '09-30', '10-01', '10-02', '10-03'].map((day) =>
        zeroDay(`2026-${day}`),
      ),
    )
  })

  test('a channel with no latest row day in the last 90 days gets a daily series of zeros for every day of the window, through four days before today', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, { ...channel, days: {} })

    const summary = await readSummary(browser, channelId, { window: 'last28' })

    expect(summary.status).toBe(200)
    expect(summary.body.lastProcessedDay).toBe('2026-10-03')
    expect(summary.body.daily).toHaveLength(28)
    expect(summary.body.daily[0]?.day).toBe('2026-09-06')
    expect(summary.body.daily.at(-1)?.day).toBe('2026-10-03')
    expect(summary.body.daily.every(({ views }) => views === 0)).toBe(true)
  })
})

/**
 * A channel holding its own numbers and different numbers for each format. The formats' totals sum
 * to less than the channel's own, so a summary of every format cannot be their sum.
 */
const channelWithFormats: FakeChannel = {
  ...channel,
  days: {
    '2026-10-03': {
      engagedViews: 70,
      views: 110,
      estimatedMinutesWatched: 140,
      subscribersGained: 12,
      subscribersLost: 15,
      averageViewDuration: 190,
    },
  },
  formats: {
    videoOnDemand: {
      totals: {
        engagedViews: 300,
        views: 900,
        estimatedMinutesWatched: 1800,
        subscribersGained: 20,
        averageViewDuration: 240,
      },
      days: {
        '2026-10-03': {
          engagedViews: 30,
          views: 90,
          estimatedMinutesWatched: 60,
          subscribersGained: 6,
          subscribersLost: 2,
          averageViewDuration: 250,
        },
      },
      estimatedRevenue: 9.5,
      estimatedAdRevenue: 8,
      estimatedRedPartnerRevenue: 1,
      revenueDays: { '2026-10-03': { estimatedRevenue: 0.9, estimatedAdRevenue: 0.75 } },
    },
    shorts: {
      totals: { engagedViews: 800, views: 2300, subscribersGained: 31, averageViewDuration: 28 },
      days: {
        '2026-10-03': {
          engagedViews: 35,
          views: 15,
          subscribersGained: 3,
          averageViewDuration: 21,
        },
      },
      estimatedRevenue: 1.25,
      estimatedAdRevenue: 1,
      estimatedRedPartnerRevenue: 0.25,
      revenueDays: { '2026-10-03': { estimatedRevenue: 0.2, estimatedAdRevenue: 0.15 } },
    },
    liveStream: {
      totals: { engagedViews: 50, views: 150 },
      days: { '2026-10-03': { engagedViews: 5, views: 5 } },
      estimatedRevenue: 0.5,
      estimatedAdRevenue: 0.5,
      estimatedRedPartnerRevenue: 0,
      revenueDays: { '2026-10-03': { estimatedRevenue: 0.1, estimatedAdRevenue: 0.1 } },
    },
  },
}

/**
 * The parts of each `channels.list` call that asked for the statistics, from the given index on.
 * The uploads read makes its own call, for the snippet and the content details.
 */
function statisticsCallPartsOf(api: StartedApi, from = 0): string[][] {
  return api.google.dataApiRequests
    .slice(from)
    .filter((url) => url.pathname === '/youtube/v3/channels')
    .map((url) => url.searchParams.getAll('part').flatMap((part) => part.split(',')))
    .filter((parts) => parts.includes('statistics'))
}

describe("seam 1: the channel summary's subscriber total", () => {
  test("each channel's summary carries its own subscriber total, as Google gives it", async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      subscriberCount: 87600,
    })
    const other = await signIn(api, otherCreator)
    api.google.pickChannel('UC-other-summariser')
    api.google.setChannel('UC-other-summariser', { ...channel, subscriberCount: 588 })
    await connect(other)
    const otherChannelId = (await channelsOf(other)).channels[0]?.id
    if (!otherChannelId) throw new Error('The other creator has no connected channel')

    const summary = await readSummary(browser, channelId)
    const otherSummary = await readSummary(other, otherChannelId)

    expect(summary.status).toBe(200)
    expect(summary.body.subscriberTotal).toBe(87600)
    expect(otherSummary.body.subscriberTotal).toBe(588)
  })

  test('one channels.list request, asking for the snippet and the statistics together, serves the creation day and the subscriber total', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      subscriberCount: 1_230_000,
    })
    // Past the 6 hours the channel list's own read of the snippet stays cached.
    clock.set(new Date(noonToday.getTime() + 7 * 60 * 60 * 1000))
    const before = api.google.dataApiRequests.length

    const summary = await readSummary(browser, channelId)

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({ creationDay: '2019-02-28', subscriberTotal: 1_230_000 })
    expect(statisticsCallPartsOf(api, before)).toEqual([['snippet', 'statistics']])
  })

  test('a second summary inside 6 hours answers the same subscriber total with no new channels.list call', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, { ...channel, subscriberCount: 588 })
    clock.set(new Date(noonToday.getTime() + 7 * 60 * 60 * 1000))
    const first = await readSummary(browser, channelId, { window: 'last28' })
    const before = api.google.dataApiRequests.length
    api.google.setChannel('UC-summariser', { ...channel, subscriberCount: 600 })
    clock.set(new Date(noonToday.getTime() + 12 * 60 * 60 * 1000))

    const second = await readSummary(browser, channelId, { window: 'last7' })

    expect(first.body.subscriberTotal).toBe(588)
    expect(second.status).toBe(200)
    expect(second.body.subscriberTotal).toBe(588)
    expect(statisticsCallPartsOf(api, before)).toEqual([])
  })

  test('a channel Google answers with no statistics gets no subscriber total in the summary, never 0, until Google answers one', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    const without = await readSummary(browser, channelId)
    api.google.setChannel('UC-summariser', { ...channel, subscriberCount: 0 })
    clock.set(new Date(noonToday.getTime() + 7 * 60 * 60 * 1000))
    const withZero = await readSummary(browser, channelId)

    expect(without.status).toBe(200)
    expect(without.body).not.toHaveProperty('subscriberTotal')
    // A count Google does answer passes through, 0 included.
    expect(withZero.body.subscriberTotal).toBe(0)
  })

  test.for(['', ' ', 'abc', '0x10', '1e3'])(
    'a channel Google answers with the subscriber count %j gets no subscriber total in the summary',
    async (subscriberCount, { web }) => {
      const api = await startApi(web)
      const { browser, channelId } = await connectedCreator(api, { ...channel, subscriberCount })

      const summary = await readSummary(browser, channelId)

      expect(summary.status).toBe(200)
      expect(summary.body).not.toHaveProperty('subscriberTotal')
    },
  )
})

describe('seam 1: the channel summary of one format', () => {
  test.for([
    [
      'video',
      'videoOnDemand',
      {
        engagedViews: 300,
        views: 900,
        estimatedMinutesWatched: 1800,
        subscribersGained: 20,
        averageViewDuration: 240,
      },
      { estimatedRevenue: 9.5, estimatedAdRevenue: 8, estimatedRedPartnerRevenue: 1 },
      {
        engagedViews: 30,
        views: 90,
        estimatedMinutesWatched: 60,
        subscribersGained: 6,
        subscribersLost: 2,
        averageViewDuration: 250,
        averageViewPercentage: 0,
        estimatedRevenue: 0.9,
        estimatedAdRevenue: 0.75,
        estimatedRedPartnerRevenue: 0,
      },
    ],
    [
      'short',
      'shorts',
      {
        engagedViews: 800,
        views: 2300,
        estimatedMinutesWatched: 0,
        subscribersGained: 31,
        averageViewDuration: 28,
      },
      { estimatedRevenue: 1.25, estimatedAdRevenue: 1, estimatedRedPartnerRevenue: 0.25 },
      {
        engagedViews: 35,
        views: 15,
        estimatedMinutesWatched: 0,
        subscribersGained: 3,
        subscribersLost: 0,
        averageViewDuration: 21,
        averageViewPercentage: 0,
        estimatedRevenue: 0.2,
        estimatedAdRevenue: 0.15,
        estimatedRedPartnerRevenue: 0,
      },
    ],
    [
      'live',
      'liveStream',
      {
        engagedViews: 50,
        views: 150,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        averageViewDuration: 0,
      },
      { estimatedRevenue: 0.5, estimatedAdRevenue: 0.5, estimatedRedPartnerRevenue: 0 },
      {
        engagedViews: 5,
        views: 5,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 0,
        averageViewPercentage: 0,
        estimatedRevenue: 0.1,
        estimatedAdRevenue: 0.1,
        estimatedRedPartnerRevenue: 0,
      },
    ],
  ] as const)(
    "a %s summary answers that format's totals, its subscribers gained and average view duration among them, its daily series with each day's subscribers gained and lost and average view duration, and revenue sources, read with Google's lowercase %s filter, the revenue tied to no format over the window, and the revenue of every format",
    // The content type names the filter in the title; the fake answers a format only under it.
    async ([format, _contentType, totals, revenue, day], { web, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const { browser, channelId } = await connectedCreator(api, channelWithFormats)
      api.google.setRevenue('UC-summariser', { ...channelRevenue, noFormatRevenue: 5.4 })
      api.google.setLastProcessedDay('2026-10-04')
      await giveRevenueConsent(browser, channelId)

      const summary = await readSummary(browser, channelId, { window: 'last7', format })

      expect(summary.status).toBe(200)
      expect(summary.body).toMatchObject({
        window: 'last7',
        format,
        ...totals,
        revenue: { ...revenue, noFormatRevenue: 5.4 },
      })
      // The three formats' revenue and the revenue tied to no format.
      expect(summary.body.revenue).toHaveProperty('everyFormatRevenue', 9.5 + 1.25 + 0.5 + 5.4)
      expect(summary.body.daily).toContainEqual({ day: '2026-10-03', ...day })
    },
  )

  test("without a format, or with all, the summary answers the channel's own totals and daily series", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, channelWithFormats)

    const unset = await readSummary(browser, channelId, { window: 'last7' })
    const all = await readSummary(browser, channelId, { window: 'last28', format: 'all' })

    expect([unset.body, all.body]).toMatchObject([
      { format: 'all', engagedViews: 1200, views: 3400, estimatedMinutesWatched: 4500 },
      { format: 'all', engagedViews: 1200, views: 3400, estimatedMinutesWatched: 4500 },
    ])
    // One format's 2026-10-03 is 30, 35 or 5 engaged views, so these are the channel's own days.
    for (const { body } of [unset, all]) {
      expect(body.daily).toContainEqual({
        day: '2026-10-03',
        engagedViews: 70,
        views: 110,
        estimatedMinutesWatched: 140,
        subscribersGained: 12,
        subscribersLost: 15,
        averageViewDuration: 190,
        averageViewPercentage: 0,
      })
    }
  })

  test.for(['video', 'short', 'live'] as const)(
    "a %s summary carries the whole channel's subscribers gained and lost on each of its days, a losing day among them and zeros for a day YouTube leaves out, read with no filter",
    async (format, { web, clock }) => {
      clock.set(noonToday)
      const api = await startSummaryApi(web)
      const { browser, channelId } = await connectedCreator(api, {
        ...channelWithFormats,
        days: {
          ...channelWithFormats.days,
          '2026-10-01': { engagedViews: 9, views: 9, subscribersGained: 4, subscribersLost: 1 },
        },
      })
      await savePreferences(browser, noEarlierRange)

      const summary = await readSummary(browser, channelId, { window: 'last7', format })

      expect(summary.status).toBe(200)
      // With no row after 2026-10-03, the last 7 days end four days before today, on 2026-10-03.
      // Every format's 2026-10-03 loses 15 and gains 12; no format's own day says so.
      expect(summary.body.everyFormatSubscribers).toEqual([
        { day: '2026-09-27', subscribersGained: 0, subscribersLost: 0 },
        { day: '2026-09-28', subscribersGained: 0, subscribersLost: 0 },
        { day: '2026-09-29', subscribersGained: 0, subscribersLost: 0 },
        { day: '2026-09-30', subscribersGained: 0, subscribersLost: 0 },
        { day: '2026-10-01', subscribersGained: 4, subscribersLost: 1 },
        { day: '2026-10-02', subscribersGained: 0, subscribersLost: 0 },
        { day: '2026-10-03', subscribersGained: 12, subscribersLost: 15 },
      ])
      expect(summary.body.everyFormatSubscribers?.map(({ day }) => day)).toEqual(
        summary.body.daily.map(({ day }) => day),
      )
      // On a cold cache, one day by day query of every format beside the format's own.
      expect(dailyQueriesOf(api, { filtered: false })).toHaveLength(1)
      expect(dailyQueriesOf(api, { filtered: true })).toHaveLength(1)
    },
  )

  test("only a format's summary carries the whole channel's subscribers, and after every format's summary, inside the cache window, it reads them from the cache with no new day by day query of every format", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, channelWithFormats)
    await savePreferences(browser, noEarlierRange)
    api.google.setLastProcessedDay('2026-10-04')

    const unset = await readSummary(browser, channelId, { window: 'last7' })
    const all = await readSummary(browser, channelId, { window: 'last7', format: 'all' })
    const shorts = await readSummary(browser, channelId, { window: 'last7', format: 'short' })

    expect(unset.body).not.toHaveProperty('everyFormatSubscribers')
    expect(all.body).not.toHaveProperty('everyFormatSubscribers')
    expect(shorts.body.everyFormatSubscribers).toContainEqual({
      day: '2026-10-03',
      subscribersGained: 12,
      subscribersLost: 15,
    })
    expect(dailyQueriesOf(api, { filtered: false })).toHaveLength(1)
    expect(dailyQueriesOf(api, { filtered: true })).toHaveLength(1)
  })

  /**
   * A channel whose every-format days hold 2026-10-04, gaining 4 and losing 1, and 2026-10-05,
   * gaining 2 and losing 5, and whose Shorts hold the days given. The fake answers a day only up
   * to `setLastProcessedDay`.
   */
  function channelWithShortsDays(shortsDays: string[]): FakeChannel {
    const dayOf = (subscribersGained: number, subscribersLost: number) => ({
      engagedViews: 5,
      views: 9,
      estimatedMinutesWatched: 12,
      subscribersGained,
      subscribersLost,
      averageViewDuration: 80,
    })
    return {
      ...channel,
      createdAt: '2026-09-28T19:00:00Z',
      days: { '2026-10-04': dayOf(4, 1), '2026-10-05': dayOf(2, 5) },
      formats: {
        shorts: {
          totals: { engagedViews: 800, views: 2300, subscribersGained: 31 },
          days: Object.fromEntries(shortsDays.map((day) => [day, dayOf(1, 0)])),
        },
      },
    }
  }

  test("on Lifetime, after every format's Lifetime was read and Google then processed another day, a format's summary carries the whole channel's subscribers on exactly the days of its daily series, zeros for the day every format's cached series lacks", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(
      api,
      channelWithShortsDays(['2026-10-04', '2026-10-05']),
    )
    // Every format on Lifetime caches the last processed day, 2026-10-04, and every format's series.
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'lifetime' })
    // Google processes 2026-10-05 inside both entries' cache window.
    api.google.setLastProcessedDay('2026-10-05')

    const shorts = await readSummary(browser, channelId, { window: 'lifetime', format: 'short' })

    expect(shorts.status).toBe(200)
    // The Shorts series is read now and runs to 2026-10-05; every format's comes from the cache.
    expect(shorts.body.daily.at(-1)?.day).toBe('2026-10-05')
    expect(shorts.body.everyFormatSubscribers?.map(({ day }) => day)).toEqual(
      shorts.body.daily.map(({ day }) => day),
    )
    expect(shorts.body.everyFormatSubscribers?.slice(-2)).toEqual([
      { day: '2026-10-04', subscribersGained: 4, subscribersLost: 1 },
      { day: '2026-10-05', subscribersGained: 0, subscribersLost: 0 },
    ])
  })

  test("on Lifetime, after another window was read and Google then processed a day with no row for the format, a format's summary carries the whole channel's subscribers on exactly the days of its daily series", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(
      api,
      channelWithShortsDays(['2026-10-04']),
    )
    // The last 7 days cache the last processed day, 2026-10-04, and no Lifetime series.
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'last7' })
    // Google processes 2026-10-05, a day with no Shorts row.
    api.google.setLastProcessedDay('2026-10-05')

    const shorts = await readSummary(browser, channelId, { window: 'lifetime', format: 'short' })

    expect(shorts.status).toBe(200)
    // The Shorts series ends on the cached last processed day; every format's runs to 2026-10-05.
    expect(shorts.body.daily.at(-1)?.day).toBe('2026-10-04')
    expect(shorts.body.everyFormatSubscribers?.map(({ day }) => day)).toEqual(
      shorts.body.daily.map(({ day }) => day),
    )
    expect(shorts.body.everyFormatSubscribers?.at(-1)).toEqual({
      day: '2026-10-04',
      subscribersGained: 4,
      subscribersLost: 1,
    })
  })

  test("a format's summary whose own reads are cached answers without the whole channel's subscribers when that read alone meets a failing Analytics API", async ({
    web,
    clock,
  }) => {
    // 19:00 on 2026-10-07 in Pacific Time: every format's last 7 days, cached for six hours.
    clock.set(new Date('2026-10-08T02:00:00Z'))
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(
      api,
      channelWithShortsDays(['2026-10-04']),
    )
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'last7' })
    // 23:00: the Shorts summary caches its own reads, and reads every format's series from the cache.
    clock.set(new Date('2026-10-08T06:00:00Z'))
    await readSummary(browser, channelId, { window: 'last7', format: 'short' })
    // 00:30 on 2026-10-08: a new reporting day, so the last processed day is read again. It is
    // still 2026-10-04, so the last 7 days keep their range and their cache keys.
    clock.set(new Date('2026-10-08T07:30:00Z'))
    const warm = await readSummary(browser, channelId, { window: 'last7', format: 'short' })
    // 01:30: every format's series left the cache at 01:00, and the Shorts reads stay until 05:00.
    clock.set(new Date('2026-10-08T08:30:00Z'))
    api.google.failAnalytics(500)

    const duringOutage = await readSummary(browser, channelId, { window: 'last7', format: 'short' })

    expect(warm.body.everyFormatSubscribers).toBeDefined()
    expect(duringOutage.status).toBe(200)
    expect(duringOutage.body.daily).toEqual(warm.body.daily)
    expect(duringOutage.body).not.toHaveProperty('everyFormatSubscribers')
  })

  test('an unknown format is refused with invalid_format before any read', async ({ web }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const before = api.google.dataApiRequests.length

    const refused = []
    for (const format of ['bogus', 'SHORTS', 'shorts', '']) {
      refused.push(await readSummary(browser, channelId, { format }))
    }

    expect(refused).toEqual(
      Array.from({ length: 4 }, () => ({ status: 400, body: { error: 'invalid_format' } })),
    )
    expect(api.google.dataApiRequests).toHaveLength(before)
    expect(api.google.analyticsRequests).toHaveLength(0)
  })

  test('a summary with no format shares the cache entry of all, and each format keeps its own entry', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, channelWithFormats)

    const unset = await readSummary(browser, channelId, { window: 'last7' })
    const all = await readSummary(browser, channelId, { window: 'last7', format: 'all' })
    const shorts = await readSummary(browser, channelId, { window: 'last7', format: 'short' })
    const videos = await readSummary(browser, channelId, { window: 'last7', format: 'video' })
    const allAgain = await readSummary(browser, channelId, { window: 'last7', format: 'all' })

    expect([unset.body, all.body, shorts.body, videos.body, allAgain.body]).toMatchObject([
      { engagedViews: 1200, fromCache: false },
      { engagedViews: 1200, fromCache: true },
      { engagedViews: 800, fromCache: false },
      { engagedViews: 300, fromCache: false },
      { engagedViews: 1200, fromCache: true },
    ])
  })
})

/**
 * An upload published at the time given, with lifetime numbers, so Google answers its content type:
 * `videoOnDemand` unless overridden.
 */
function publishedUpload(
  videoId: string,
  publishedAt: string,
  overrides: Partial<FakeUpload> = {},
): FakeUpload {
  return {
    videoId,
    title: `Title of ${videoId}`,
    publishedAt,
    metrics: {
      engagedViews: 10,
      views: 20,
      averageViewPercentage: 40,
      subscribersGained: 1,
      estimatedMinutesWatched: 30,
    },
    ...overrides,
  }
}

function uploadIdsOf(answer: ChannelSummaryAnswer): string[] {
  return answer.uploads.map(({ id }) => id)
}

describe("seam 1: the channel summary's uploads", () => {
  // With the last processed day 2026-10-04, last7 runs from 2026-09-28 to 2026-10-04. A time at
  // 19:00Z is noon in Pacific Time, so its publish day is its UTC date.
  test('the summary carries each upload published on a day of its daily series, newest first, ties by id, and leaves out a scheduled upload and uploads before or after the window', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [
        publishedUpload('before', '2026-09-27T19:00:00Z'),
        publishedUpload('first-day', '2026-09-28T19:00:00Z'),
        publishedUpload('busy-early', '2026-10-01T15:00:00Z', { creatorContentType: 'shorts' }),
        publishedUpload('busy-b', '2026-10-01T19:00:00Z'),
        publishedUpload('busy-a', '2026-10-01T19:00:00Z', { creatorContentType: 'liveStream' }),
        publishedUpload('last-day', '2026-10-04T19:00:00Z'),
        publishedUpload('unprocessed', '2026-10-05T19:00:00Z'),
        {
          videoId: 'scheduled',
          title: 'A scheduled upload',
          scheduledFor: '2026-10-09T19:00:00Z',
        },
      ],
    })
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.uploads).toEqual([
      { id: 'last-day', title: 'Title of last-day', publishDay: '2026-10-04', format: 'video' },
      { id: 'busy-a', title: 'Title of busy-a', publishDay: '2026-10-01', format: 'live' },
      { id: 'busy-b', title: 'Title of busy-b', publishDay: '2026-10-01', format: 'video' },
      { id: 'busy-early', title: 'Title of busy-early', publishDay: '2026-10-01', format: 'short' },
      { id: 'first-day', title: 'Title of first-day', publishDay: '2026-09-28', format: 'video' },
    ])
  })

  test('over lifetime, which runs to today, the uploads still end at the last processed day', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [
        publishedUpload('old', '2019-03-02T19:00:00Z'),
        publishedUpload('processed', '2026-10-04T19:00:00Z'),
        publishedUpload('today', '2026-10-07T17:00:00Z'),
      ],
    })
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'lifetime' })

    expect(uploadIdsOf(summary.body)).toEqual(['processed', 'old'])
  })

  test('when the daily series runs past the last processed day, the uploads run to its last day too', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      days: {
        '2026-10-04': { engagedViews: 1, views: 1, estimatedMinutesWatched: 1 },
        '2026-10-05': { engagedViews: 1, views: 1, estimatedMinutesWatched: 1 },
      },
      uploads: [
        publishedUpload('processed', '2026-10-04T19:00:00Z'),
        publishedUpload('newly-processed', '2026-10-05T19:00:00Z'),
      ],
    })
    api.google.setLastProcessedDay('2026-10-04')
    // The last7 summary caches the last processed day, 2026-10-04. Google then processes
    // 2026-10-05, and lifetime's daily series, a cache entry of its own, answers its row.
    await readSummary(browser, channelId, { window: 'last7' })
    api.google.setLastProcessedDay('2026-10-05')

    const summary = await readSummary(browser, channelId, { window: 'lifetime' })

    expect(summary.body.daily.at(-1)?.day).toBe('2026-10-05')
    expect(uploadIdsOf(summary.body)).toEqual(['newly-processed', 'processed'])
  })

  test('a format filter carries only uploads of that format, and an upload with no format only under all', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [
        publishedUpload('a-video', '2026-10-01T19:00:00Z'),
        publishedUpload('a-short', '2026-10-02T19:00:00Z', { creatorContentType: 'shorts' }),
        publishedUpload('a-live', '2026-10-03T19:00:00Z', { creatorContentType: 'liveStream' }),
        publishedUpload('a-story', '2026-10-04T19:00:00Z', { creatorContentType: 'story' }),
      ],
    })
    api.google.setLastProcessedDay('2026-10-04')

    const summaries = []
    for (const format of ['all', 'video', 'short', 'live']) {
      summaries.push(await readSummary(browser, channelId, { window: 'last7', format }))
    }

    expect(summaries.map(({ body }) => uploadIdsOf(body))).toEqual([
      ['a-story', 'a-live', 'a-short', 'a-video'],
      ['a-video'],
      ['a-short'],
      ['a-live'],
    ])
    expect(summaries[0]?.body.uploads[0]).toMatchObject({ id: 'a-story', format: null })
  })

  test('without a visibility, or with public, the summary carries public uploads only; with all, unlisted and private ones too', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [
        publishedUpload('public', '2026-10-01T19:00:00Z'),
        publishedUpload('unlisted', '2026-10-02T19:00:00Z', { privacyStatus: 'unlisted' }),
        publishedUpload('private', '2026-10-03T19:00:00Z', { privacyStatus: 'private' }),
      ],
    })
    api.google.setLastProcessedDay('2026-10-04')

    const unset = await readSummary(browser, channelId, { window: 'last7' })
    const publicOnly = await readSummary(browser, channelId, {
      window: 'last7',
      visibility: 'public',
    })
    const all = await readSummary(browser, channelId, { window: 'last7', visibility: 'all' })

    expect([unset, publicOnly, all].map(({ body }) => uploadIdsOf(body))).toEqual([
      ['public'],
      ['public'],
      ['private', 'unlisted', 'public'],
    ])
    // The numbers are the channel's whatever the visibility.
    expect(all.body.engagedViews).toBe(unset.body.engagedViews)
  })

  test('a summary whose uploads read Google stops answering partway gets google_failed', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [publishedUpload('an-upload', '2026-09-01T19:00:00Z')],
    })
    api.google.dropDataApi('/youtube/v3/playlistItems')

    const read = await readSummary(browser, channelId)

    expect(read).toEqual({ status: 502, body: { refusal: 'google_failed' } })
  })
})

describe('seam 1: the channel summary of one visibility', () => {
  test('an unknown visibility is refused with invalid_visibility before any read', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const before = api.google.dataApiRequests.length

    const refused = []
    for (const visibility of ['bogus', 'PUBLIC', 'unlisted', '']) {
      refused.push(await readSummary(browser, channelId, { visibility }))
    }

    expect(refused).toEqual(
      Array.from({ length: 4 }, () => ({ status: 400, body: { error: 'invalid_visibility' } })),
    )
    expect(api.google.dataApiRequests).toHaveLength(before)
    expect(api.google.analyticsRequests).toHaveLength(0)
  })

  test('a bad format and a bad visibility together are refused for the format, which the checks read first', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    const refused = await readSummary(browser, channelId, [
      ['visibility', 'bogus'],
      ['format', 'bogus'],
    ])

    expect(refused).toEqual({ status: 400, body: { error: 'invalid_format' } })
  })
})

describe('seam 1: the channel summary refuses a repeated query parameter', () => {
  // Two values of each parameter, each valid alone, with the code a bad value of it gets. Both
  // windows are calendar windows, so window_after_publish cannot be the reason.
  const repeats: [string, [string, string], string][] = [
    ['window', ['last7', 'last28'], 'invalid_window'],
    ['format', ['short', 'video'], 'invalid_format'],
    ['visibility', ['public', 'all'], 'invalid_visibility'],
  ]

  test('each parameter sent twice is refused with its own code before any read', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const before = api.google.dataApiRequests.length

    const refused = []
    for (const [name, [first, second]] of repeats) {
      refused.push(
        await readSummary(browser, channelId, [
          [name, first],
          [name, second],
        ]),
      )
    }

    expect(refused).toEqual(repeats.map(([, , error]) => ({ status: 400, body: { error } })))
    expect(api.google.dataApiRequests).toHaveLength(before)
    expect(api.google.analyticsRequests).toHaveLength(0)
  })

  test('with two parameters sent twice, the one the checks read first is refused, as with two bad values, whatever the address order', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    const refused = await readSummary(browser, channelId, [
      ['format', 'short'],
      ['format', 'video'],
      ['window', 'last7'],
      ['window', 'last28'],
    ])

    expect(refused).toEqual({ status: 400, body: { error: 'invalid_window' } })
  })
})

describe('seam 1: the channel summary over a custom range', () => {
  test('a custom range that is bad before any read is refused with invalid_range before any read', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const before = api.google.dataApiRequests.length

    const refused = []
    for (const query of badRangeQueries) refused.push(await readSummary(browser, channelId, query))

    expect(refused).toEqual(
      badRangeQueries.map(() => ({ status: 400, body: { error: 'invalid_range' } })),
    )
    expect(api.google.dataApiRequests).toHaveLength(before)
    expect(api.google.analyticsRequests).toHaveLength(0)
  })

  test('a start before the creation day, or an end after the last processed day, is refused with invalid_range before any metric read', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-10-04')

    // The creation day is 2019-02-28 in Pacific Time.
    const beforeCreation = await readSummary(browser, channelId, {
      window: 'custom',
      from: '2019-02-27',
      to: '2019-03-10',
    })
    const afterProcessed = await readSummary(browser, channelId, {
      window: 'custom',
      from: '2026-10-01',
      to: '2026-10-05',
    })

    expect([beforeCreation, afterProcessed]).toEqual([
      { status: 400, body: { error: 'invalid_range' } },
      { status: 400, body: { error: 'invalid_range' } },
    ])
    expect(metricQueriesOf(api, noonToday)).toHaveLength(0)
  })

  test('a range of the creation day alone, and one that ends on the last processed day, are answered', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-10-04')

    const creationDay = await readSummary(browser, channelId, {
      window: 'custom',
      from: '2019-02-28',
      to: '2019-02-28',
    })
    const toLastProcessed = await readSummary(browser, channelId, {
      window: 'custom',
      from: '2026-10-01',
      to: '2026-10-04',
    })

    expect([creationDay.status, toLastProcessed.status]).toEqual([200, 200])
  })

  test('the summary of a custom range covers its days, and its daily series runs from its start to its end', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      days: {
        '2026-09-19': { engagedViews: 1, views: 2, estimatedMinutesWatched: 3 },
        '2026-09-21': { engagedViews: 5, views: 9, estimatedMinutesWatched: 42 },
        '2026-10-04': { engagedViews: 3, views: 4, estimatedMinutesWatched: 12 },
      },
    })
    await savePreferences(browser, noEarlierRange)

    const summary = await readSummary(browser, channelId, {
      window: 'custom',
      from: '2026-09-20',
      to: '2026-09-22',
    })

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({ window: 'custom', engagedViews: 1200 })
    expect(
      totalsQueriesOf(api).map((query) => [query.get('startDate'), query.get('endDate')]),
    ).toEqual([['2026-09-20', '2026-09-22']])
    expect(summary.body.daily).toEqual([
      zeroDay('2026-09-20'),
      { ...zeroDay('2026-09-21'), engagedViews: 5, views: 9, estimatedMinutesWatched: 42 },
      zeroDay('2026-09-22'),
    ])
  })

  test("every summary carries the channel's creation day in Pacific Time, a preset window's too", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-10-04')

    const summaries = [
      await readSummary(browser, channelId, { window: 'last28' }),
      await readSummary(browser, channelId, {
        window: 'custom',
        from: '2026-09-01',
        to: '2026-09-30',
      }),
    ]

    expect(summaries.map(({ body }) => body.creationDay)).toEqual(['2019-02-28', '2019-02-28'])
  })

  test('a custom range spends the Analytics queries of the calendar window of the same days, and shares its cache entries', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, { ...channel, days: {} })
    // With no processed day in the search, last28 resolves to 2026-09-06 to 2026-10-03.
    await readSummary(browser, channelId, {
      window: 'custom',
      from: '2026-09-06',
      to: '2026-10-03',
    })
    const customQueries = api.google.analyticsRequests.length

    const other = await signIn(api, otherCreator)
    api.google.pickChannel('UC-other-summariser')
    api.google.setChannel('UC-other-summariser', { ...channel, days: {} })
    await connect(other)
    const { channels } = await channelsOf(other)
    const otherChannelId = channels[0]?.id
    if (!otherChannelId) throw new Error('The other creator has no connected channel')
    await readSummary(other, otherChannelId, { window: 'last28' })
    const last28Queries = api.google.analyticsRequests.length - customQueries

    const last28 = await readSummary(browser, channelId, { window: 'last28' })

    expect(customQueries).toBeGreaterThan(0)
    expect(last28Queries).toBe(customQueries)
    expect(last28.body.fromCache).toBe(true)
    expect(api.google.analyticsRequests).toHaveLength(customQueries + last28Queries)
  })
})

describe('seam 1: who gets a channel summary', () => {
  test('a channel whose connection is revoked gets no summary, not even a cached one', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const cached = await readSummary(browser, channelId)
    expect(cached.status).toBe(200)
    const userId = await userIdOf(web, creator.email)
    await web.asUser(userId, (tx) => tx.sql.update(connections).set({ status: 'revoked' }))

    const revoked = await readSummary(browser, channelId)

    expect(revoked).toEqual({ status: 410, body: { refusal: 'connection_revoked' } })
  })

  // Read in the channel's scope: the deletion request ends the creator's membership.
  test('a summary whose token refresh Google refuses with invalid_grant gets connection_revoked, and the channel is revoked and its deletion requested', async ({
    web,
    worker,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    // The creator removes the product's access in their Google account settings.
    for (const token of api.google.issuedRefreshTokens) {
      await fetch(api.google.revocationEndpoint, {
        method: 'POST',
        body: new URLSearchParams({ token }),
      })
    }
    const userId = await userIdOf(web, creator.email)
    await web.asUser(userId, (tx) =>
      tx.sql.update(connections).set({ accessTokenExpiresAt: tx.now }),
    )
    const before = api.google.analyticsRequests.length + api.google.dataApiRequests.length

    const read = await readSummary(browser, channelId)

    expect(read).toEqual({ status: 410, body: { refusal: 'connection_revoked' } })
    expect(api.google.analyticsRequests.length + api.google.dataApiRequests.length).toBe(before)
    expect(
      await worker.forChannel(channelId, async (tx) => ({
        connections: await tx.sql.select({ status: connections.status }).from(connections),
        requests: await tx.sql.select({ reason: deletionRequests.reason }).from(deletionRequests),
      })),
    ).toEqual({ connections: [{ status: 'revoked' }], requests: [{ reason: 'google_revocation' }] })
  })

  test('a user without a membership to the channel gets not_connected, even with a cached summary', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const cached = await readSummary(browser, channelId)
    expect(cached.status).toBe(200)
    const other = await signIn(api, otherCreator)

    const read = await readSummary(other, channelId)

    expect(read).toEqual({ status: 404, body: { refusal: 'not_connected' } })
  })
})

/** The channel's revenue over any window and by day. */
const channelRevenue: FakeRevenue = {
  estimatedRevenue: 42.8,
  estimatedAdRevenue: 30.5,
  estimatedRedPartnerRevenue: 4.25,
  days: {
    '2026-10-02': {
      estimatedRevenue: 2.5,
      estimatedAdRevenue: 2,
      estimatedRedPartnerRevenue: 0.25,
    },
    '2026-10-03': { estimatedRevenue: 1 },
  },
  noFormatRevenue: 5.4,
}

/** The Analytics queries that asked for revenue, in the order they went. */
function revenueQueriesOf(api: StartedApi) {
  return api.google.analyticsRequests.filter((query) =>
    query.get('metrics')?.includes('estimatedRevenue'),
  )
}

/** A creator with revenue consent, whose channel earns `channelRevenue`. */
async function earningCreator(api: StartedApi, fakeChannel: FakeChannel = channel) {
  const connected = await connectedCreator(api, fakeChannel)
  api.google.setRevenue('UC-summariser', channelRevenue)
  api.google.setLastProcessedDay('2026-10-04')
  await giveRevenueConsent(connected.browser, connected.channelId)
  return connected
}

describe('seam 1: revenue in the channel summary', () => {
  test("with revenue consent, the summary carries YouTube's revenue over the window, its ad and YouTube Premium parts, and the revenue tied to no format", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, noEarlierRange)

    const summary = await readSummary(browser, channelId, { window: 'last90' })

    expect(summary.status).toBe(200)
    expect(summary.body.revenue).toEqual({
      estimatedRevenue: 42.8,
      estimatedAdRevenue: 30.5,
      estimatedRedPartnerRevenue: 4.25,
      noFormatRevenue: 5.4,
      // The channel holds no format in the fake, so its report by format answers the no-format row.
      everyFormatRevenue: 5.4,
      currency: 'USD',
    })
    // The fake's revenue reports ignore dates, so only the queries prove the window: every revenue
    // query asks for it.
    expect(
      revenueQueriesOf(api).map((query) => [query.get('startDate'), query.get('endDate')]),
    ).toEqual([
      ['2026-07-07', '2026-10-04'],
      ['2026-07-07', '2026-10-04'],
      ['2026-07-07', '2026-10-04'],
    ])
  })

  test('with revenue consent, each day of the daily series carries its revenue and the two sources, zeros for a day YouTube reports no revenue for', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    const noRevenueDay = {
      engagedViews: 0,
      views: 0,
      estimatedMinutesWatched: 0,
      subscribersGained: 0,
      subscribersLost: 0,
      averageViewDuration: 0,
      averageViewPercentage: 0,
      estimatedRevenue: 0,
      estimatedAdRevenue: 0,
      estimatedRedPartnerRevenue: 0,
    }
    expect(summary.body.daily).toEqual([
      { day: '2026-09-28', ...noRevenueDay },
      { day: '2026-09-29', ...noRevenueDay },
      { day: '2026-09-30', ...noRevenueDay },
      {
        day: '2026-10-01',
        engagedViews: 0,
        views: 0,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 0,
        averageViewPercentage: 0,
        estimatedRevenue: 0,
        estimatedAdRevenue: 0,
        estimatedRedPartnerRevenue: 0,
      },
      {
        day: '2026-10-02',
        engagedViews: 0,
        views: 0,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 0,
        averageViewPercentage: 0,
        estimatedRevenue: 2.5,
        estimatedAdRevenue: 2,
        estimatedRedPartnerRevenue: 0.25,
      },
      {
        day: '2026-10-03',
        engagedViews: 0,
        views: 0,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 0,
        averageViewPercentage: 0,
        estimatedRevenue: 1,
        estimatedAdRevenue: 0,
        estimatedRedPartnerRevenue: 0,
      },
      {
        day: '2026-10-04',
        engagedViews: 0,
        views: 0,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
        averageViewDuration: 0,
        averageViewPercentage: 0,
        estimatedRevenue: 0,
        estimatedAdRevenue: 0,
        estimatedRedPartnerRevenue: 0,
      },
    ])
  })

  test('without revenue consent, the summary says so in place of revenue, its days carry none, and it makes no revenue call', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setRevenue('UC-summariser', channelRevenue)
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.revenue).toEqual({ refusal: 'consent_missing' })
    expect(summary.body.daily[0]).toEqual(zeroDay('2026-09-28'))
    expect(revenueQueriesOf(api)).toEqual([])
  })

  test('a channel outside the YouTube Partner Program gets its other numbers and not_monetized for its revenue, after one revenue call', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({
      engagedViews: 1200,
      views: 3400,
      estimatedMinutesWatched: 4500,
      revenue: { refusal: 'not_monetized' },
    })
    expect(summary.body.daily[0]).not.toHaveProperty('estimatedRevenue')
    expect(revenueQueriesOf(api)).toHaveLength(1)
  })

  test("Google's 403 for a channel outside the YouTube Partner Program is not logged as an error", async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)
    const before = api.logs.length

    await readSummary(browser, channelId)

    expect(api.logs.slice(before).map((line) => JSON.parse(line).level)).not.toContain('error')
  })

  test("Google's 403 to a revenue read is logged with its reason and message and the channel's id, and no token", async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)

    const summary = await readSummary(browser, channelId)

    expect(summary.body).toMatchObject({ revenue: { refusal: 'not_monetized' } })
    // A logged value is always text.
    expect(api.logs.map((line) => JSON.parse(line))).toContainEqual({
      level: 'warn',
      message:
        'The YouTube analytics API answered a revenue read with a 403, reason forbidden: Forbidden',
      context: { channelId, status: '403' },
    })
    const logged = api.logs.join('\n')
    expect(api.google.issuedAccessTokens.length).toBeGreaterThan(0)
    expect(api.google.issuedAccessTokens.filter((token) => logged.includes(token))).toEqual([])
    expect(logged).not.toContain('UC-summariser')
  })

  test("Google's 403 to a read without revenue is logged as an error with its reason and message, and no token", async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const message = 'The request cannot be completed because you have exceeded your quota.'
    api.google.failAnalytics(403, { reason: 'quotaExceeded', message })

    const summary = await readSummary(browser, channelId)

    expect(summary).toEqual({ status: 502, body: { refusal: 'google_failed' } })
    // A logged value is always text.
    expect(api.logs.map((line) => JSON.parse(line))).toContainEqual({
      level: 'error',
      message: `The YouTube analytics API answered a call with an error, reason quotaExceeded: ${message}`,
      context: { status: '403' },
    })
    const logged = api.logs.join('\n')
    expect(api.google.issuedAccessTokens.length).toBeGreaterThan(0)
    expect(api.google.issuedAccessTokens.filter((token) => logged.includes(token))).toEqual([])
    expect(logged).not.toContain('UC-summariser')
  })

  test('a summary whose other numbers come from the cache and whose not_monetized comes from Google says it did not come from the cache', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setRevenue('UC-summariser', channelRevenue)
    api.google.setPartnerProgram('UC-summariser', false)
    await readSummary(browser, channelId, { window: 'last7' })
    await giveRevenueConsent(browser, channelId)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body).toMatchObject({ revenue: { refusal: 'not_monetized' }, fromCache: false })
  })

  test('a second summary inside 6 hours answers not_monetized again without asking Google', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)
    await readSummary(browser, channelId, { window: 'last7' })
    const calls = api.google.analyticsRequests.length
    api.google.setPartnerProgram('UC-summariser', true)
    clock.set(new Date(noonToday.getTime() + 5 * 60 * 60 * 1000))

    const second = await readSummary(browser, channelId, { window: 'last7' })

    expect(second.body.revenue).toEqual({ refusal: 'not_monetized' })
    expect(api.google.analyticsRequests).toHaveLength(calls)
  })

  test('after 6 hours, a channel that joined the YouTube Partner Program shows its revenue, with no new consent and the revenue scope still held', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)
    await readSummary(browser, channelId, { window: 'last7' })
    const consents = api.google.authorizationRequests.length
    api.google.setPartnerProgram('UC-summariser', true)
    clock.set(new Date(noonToday.getTime() + 7 * 60 * 60 * 1000))

    const joined = await readSummary(browser, channelId, { window: 'last7' })

    expect(joined.body.revenue).toEqual({
      estimatedRevenue: 42.8,
      estimatedAdRevenue: 30.5,
      estimatedRedPartnerRevenue: 4.25,
      noFormatRevenue: 5.4,
      everyFormatRevenue: 5.4,
      currency: 'USD',
    })
    expect(api.google.authorizationRequests).toHaveLength(consents)
    const userId = await userIdOf(web, creator.email)
    const [connection] = await web.asUser(userId, (tx) => tx.sql.select().from(connections))
    expect(connection?.scopes.map(({ name }) => name)).toContain('yt-analytics-monetary.readonly')
  })
})

describe("seam 1: revenue in the creator's currency", () => {
  test('with no saved currency, every revenue query asks Google for USD and the answer says USD', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, noEarlierRange)

    const summary = await readSummary(browser, channelId, { window: 'last28' })

    expect(summary.body.revenue).toEqual(expect.objectContaining({ currency: 'USD' }))
    expect(revenueQueriesOf(api).map((query) => query.get('currency'))).toEqual([
      'USD',
      'USD',
      'USD',
    ])
  })

  test('with a saved currency, every revenue query asks Google for it, the answer says it, and no other query sends a currency', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, { ...noEarlierRange, currency: 'EUR' })

    const summary = await readSummary(browser, channelId, { window: 'last28' })

    expect(summary.body.revenue).toEqual(expect.objectContaining({ currency: 'EUR' }))
    expect(revenueQueriesOf(api).map((query) => query.get('currency'))).toEqual([
      'EUR',
      'EUR',
      'EUR',
    ])
    // Google ignores the currency on a report with no revenue metric, so none is sent.
    const others = api.google.analyticsRequests.filter(
      (query) => !query.get('metrics')?.includes('estimatedRevenue'),
    )
    expect(others.length).toBeGreaterThan(0)
    expect(others.filter((query) => query.has('currency'))).toEqual([])
  })

  test('each currency keeps its own cache entry for revenue, and shares every other read', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, noEarlierRange)
    await readSummary(browser, channelId, { window: 'last28' })
    const afterUsd = api.google.analyticsRequests.length

    await savePreferences(browser, { currency: 'EUR' })
    const inEuros = await readSummary(browser, channelId, { window: 'last28' })
    const eurosQueries = api.google.analyticsRequests.slice(afterUsd)

    await savePreferences(browser, { currency: 'USD' })
    const backInDollars = await readSummary(browser, channelId, { window: 'last28' })

    // The euro summary asks Google again for its three revenue queries, and for nothing else.
    expect(eurosQueries.map((query) => [query.get('metrics'), query.get('currency')])).toEqual([
      ['estimatedRevenue,estimatedAdRevenue,estimatedRedPartnerRevenue', 'EUR'],
      ['estimatedRevenue,estimatedAdRevenue,estimatedRedPartnerRevenue', 'EUR'],
      ['estimatedRevenue', 'EUR'],
    ])
    expect(inEuros.body).toEqual(
      expect.objectContaining({
        fromCache: false,
        revenue: expect.objectContaining({ currency: 'EUR' }),
      }),
    )
    // Back in dollars, every read is still in the cache.
    expect(api.google.analyticsRequests.length).toBe(afterUsd + 3)
    expect(backInDollars.body).toEqual(
      expect.objectContaining({
        fromCache: true,
        revenue: expect.objectContaining({ currency: 'USD' }),
      }),
    )
  })
})

describe('seam 1: the channel summary spends quota once per cache window', () => {
  test('a summary without revenue consent costs one Analytics unit for each of its three queries', async ({
    web,
  }) => {
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await savePreferences(browser, noEarlierRange)

    await readSummary(browser, channelId)

    expect(api.google.analyticsRequests).toHaveLength(3)
    expect(await readAnalyticsQuota(web)).toEqual([{ units: 3 }])
  })

  test('a summary with revenue consent costs three more Analytics units, one for each revenue query', async ({
    web,
  }) => {
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, noEarlierRange)

    await readSummary(browser, channelId)

    expect(api.google.analyticsRequests).toHaveLength(6)
    expect(await readAnalyticsQuota(web)).toEqual([{ units: 6 }])
  })

  test('a summary of a channel outside the YouTube Partner Program costs one more Analytics unit, for the refused revenue query', async ({
    web,
  }) => {
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, noEarlierRange)
    api.google.setPartnerProgram('UC-summariser', false)

    await readSummary(browser, channelId)

    expect(api.google.analyticsRequests).toHaveLength(4)
    expect(await readAnalyticsQuota(web)).toEqual([{ units: 4 }])
  })

  test("a summary on a cold cache makes four Data API calls: the channel snippet and the uploads read's channels, playlist items and videos calls", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [{ videoId: 'vid-1', title: 'An upload', publishedAt: '2026-09-01T12:00:00Z' }],
    })
    // Past the 6 hours the channel list's own read of the snippet stays cached.
    clock.set(new Date(noonToday.getTime() + 7 * 60 * 60 * 1000))
    const before = api.google.dataApiRequests.length

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(api.google.dataApiRequests.slice(before).map((url) => url.pathname)).toEqual([
      '/youtube/v3/channels',
      '/youtube/v3/channels',
      '/youtube/v3/playlistItems',
      '/youtube/v3/videos',
    ])
  })

  test('a summary inside the cache window of the channel list and the video list makes no Data API call and no content types query, since they read the channel snippet, the uploads and their content types', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      uploads: [publishedUpload('an-upload', '2026-09-01T19:00:00Z')],
    })
    await channelsOf(browser)
    const listed = await browser.fetch(`/api/channels/${channelId}/videos`)
    expect(listed.status).toBe(200)
    const dataBefore = api.google.dataApiRequests.length
    const contentTypesQueries = () =>
      api.google.analyticsRequests.filter((query) =>
        query.get('dimensions')?.includes('creatorContentType'),
      ).length
    const contentTypesBefore = contentTypesQueries()

    const summary = await readSummary(browser, channelId)

    expect(summary.status).toBe(200)
    expect(api.google.dataApiRequests).toHaveLength(dataBefore)
    expect(contentTypesBefore).toBe(1)
    expect(contentTypesQueries()).toBe(contentTypesBefore)
  })

  test('a summary that would spend the reserved Analytics quota is refused with quota_reserved, and the log names no channel', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await spendAnalyticsQuotaToTheLastTwoQueries(web)

    const refused = await readSummary(browser, channelId)

    expect(refused).toEqual({ status: 503, body: { refusal: 'quota_reserved' } })
    // The last two allowed queries spent the final usable units. A logged value is always text.
    expect(api.logs.map((line) => JSON.parse(line))).toContainEqual({
      level: 'warn',
      message: 'Refused a YouTube analytics API call to keep its reserved quota',
      context: {
        quotaDay: quotaDayOf(noonToday),
        unitsSpent: String(usableAnalyticsQueries),
        unitsUsable: String(usableAnalyticsQueries),
      },
    })
    // The request line may name the channel by its internal id, as it stays on main-box; no other
    // line does, and no line holds its YouTube id.
    const logged = api.logs.join('\n')
    const otherLines = api.logs.filter((line) => JSON.parse(line).message !== 'API request')
    expect(otherLines.join('\n')).not.toContain(channelId)
    expect(logged).not.toContain('UC-summariser')
  })

  // The summary stands without `everyFormatSubscribers`, so the every-format series spends only the
  // quota the summary's required reads leave (stillstats#418), with an earlier range to read, where
  // it leads the earlier reads, and with none, where it follows the content types.
  test.for([
    ['the comparison on', {}],
    ['the comparison off', noEarlierRange],
  ] as const)(
    "with a format chosen, %s and quota left for the summary's required queries alone, its uploads' classification among them, the summary lands with its upload and without the whole channel's subscribers",
    async ([_case, preferences], { web, clock }) => {
      clock.set(noonToday)
      const api = await startSummaryApi(web)
      const { browser, channelId } = await earningCreator(api, {
        ...channel,
        uploads: [publishedUpload('an-upload', '2026-10-01T19:00:00Z')],
      })
      await savePreferences(browser, preferences)
      // The last processed day, the totals, the format's daily series, the three revenue queries
      // and the upload's content type.
      await spendAnalyticsQuotaToTheLast(web, 7)

      const { status, body } = await readSummary(browser, channelId, {
        window: 'last7',
        format: 'video',
      })

      expect({ status, body }).toMatchObject({
        status: 200,
        body: { format: 'video', uploads: [{ id: 'an-upload' }] },
      })
      expect(body).not.toHaveProperty('everyFormatSubscribers')
    },
  )

  test('a cached summary is still served once the quota is reserved', async ({ web }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const first = await readSummary(browser, channelId)
    await web.asUser('quota-writer', (tx) =>
      tx.sql
        .update(quotaUsage)
        .set({ units: usableAnalyticsQueries })
        .where(eq(quotaUsage.api, 'analytics')),
    )
    const refused = await readSummary(browser, channelId, { window: 'last7' })
    expect(refused.body).toEqual({ refusal: 'quota_reserved' })

    const cached = await readSummary(browser, channelId)

    expect(cached).toEqual({ status: 200, body: { ...first.body, fromCache: true } })
  })

  test('quota units are recorded for each call, including a call Google answers with an error', async ({
    web,
  }) => {
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await savePreferences(browser, noEarlierRange)
    await readSummary(browser, channelId)
    api.google.failAnalytics(500)

    const failed = await readSummary(browser, channelId, { window: 'last7' })

    expect(failed).toEqual({ status: 502, body: { refusal: 'google_failed' } })
    // The three queries of the first summary, and the failed totals query of the second.
    expect(await readAnalyticsQuota(web)).toEqual([{ units: 4 }])
  })

  test('a second summary inside the cache window does not call Google and says it came from the cache', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      days: { '2026-10-01': { engagedViews: 5, views: 9 } },
    })
    const first = await readSummary(browser, channelId, { window: 'last7' })
    const calls = api.google.analyticsRequests.length + api.google.dataApiRequests.length

    const second = await readSummary(browser, channelId, { window: 'last7' })

    expect(api.google.analyticsRequests.length + api.google.dataApiRequests.length).toBe(calls)
    expect(second.body).toEqual({ ...first.body, fromCache: true })
  })

  test('after channelTotals answers, the summary overlaps daily series with uploads, and stops before uploads when Analytics fails', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    let overlappedWithUploads = false
    let heldKind: 'daily' | 'uploads' | null = null
    let alreadyHeld = false
    let releaseHeld = () => {}
    const heldReleased = new Promise<void>((resolve) => {
      releaseHeld = resolve
    })
    api.google.onYouTubeApiRequest(async (url) => {
      const isDailySeries =
        url.pathname === '/v2/reports' &&
        url.searchParams.get('dimensions') === 'day' &&
        url.searchParams.get('metrics') === dayMetrics
      const isUploadsData =
        (url.pathname === '/youtube/v3/channels' &&
          url.searchParams.getAll('part').join(',').includes('contentDetails')) ||
        url.pathname === '/youtube/v3/playlistItems'
      const kind = isDailySeries ? 'daily' : isUploadsData ? 'uploads' : null
      if (!kind) return

      if (heldKind !== null && heldKind !== kind) {
        overlappedWithUploads = true
        releaseHeld()
        return
      }
      if (!alreadyHeld) {
        alreadyHeld = true
        heldKind = kind
        const timer = setTimeout(releaseHeld, 250)
        try {
          await heldReleased
        } finally {
          clearTimeout(timer)
          heldKind = null
        }
      }
    })

    try {
      const ok = await readSummary(browser, channelId, { window: 'last28' })
      expect(ok.status).toBe(200)
      expect(overlappedWithUploads).toBe(true)
    } finally {
      api.google.onYouTubeApiRequest(null)
    }

    // On a fresh connected channel (uploads cold, snippet cached from connect), a failing
    // Analytics API stops at the channelTotals gate before spending any Data API call on uploads.
    const other = await signIn(api, otherCreator)
    api.google.pickChannel('UC-summary-outage-gate')
    api.google.setChannel('UC-summary-outage-gate', channel)
    await connect(other)
    const otherChannelId = (await channelsOf(other)).channels[0]?.id
    if (!otherChannelId) throw new Error('expected second connected channel')

    api.google.failAnalytics(500)
    const dataBefore = api.google.dataApiRequests.length

    const failed = await readSummary(other, otherChannelId, { window: 'last7' })

    expect(failed).toEqual({ status: 502, body: { refusal: 'google_failed' } })
    expect(api.google.dataApiRequests.length - dataBefore).toBe(0)
  })
})

// The earlier range (stillstats#248), read with the creator's switch on. The fake answers a totals
// or revenue report over a range its fixture keys (`totalsByRange`, `byRange`) with that range's
// numbers, so an earlier total these tests see is the earlier query's, never the range's own. It
// cannot show that Google's real totals for two ranges differ as the fixture's do: Nick reading his
// own channel's change against Studio's figures for the two ranges on staging covers that.

/** The Analytics queries over the range from `from` to `to`. */
function queriesOver(api: StartedApi, { from, to }: { from: string; to: string }) {
  return api.google.analyticsRequests.filter(
    (query) => query.get('startDate') === from && query.get('endDate') === to,
  )
}

const hourMs = 60 * 60 * 1000

describe('seam 1: the earlier range of the channel summary', () => {
  // The rows are the table the Change switch's dates are held to too (stillstats#497).
  test.for(
    earlierRangeExamples.map(
      ({ query, earlier, lastProcessedDay }) => [query, earlier, lastProcessedDay] as const,
    ),
  )(
    'the earlier range of %o is the same number of days, ending the day before its start',
    async ([query, earlier, lastProcessedDay], { web, clock }) => {
      clock.set(noonToday)
      const api = await startSummaryApi(web)
      const { browser, channelId } = await connectedCreator(api)
      api.google.setLastProcessedDay(lastProcessedDay)

      const summary = await readSummary(browser, channelId, query)

      expect(summary.body.earlier).toMatchObject(earlier)
      expect(
        totalsQueriesOf(api).map((each) => [each.get('startDate'), each.get('endDate')]),
      ).toContainEqual([earlier.from, earlier.to])
    },
  )

  test("the earlier range's totals and revenue come in the same answer, read with the format filter and in the saved currency", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    // This channel's last row is on 2026-10-03, so Last 7 days ends there.
    const earlierDays = '2026-09-20..2026-09-26'
    const { browser, channelId } = await connectedCreator(api, {
      ...channelWithFormats,
      formats: {
        ...channelWithFormats.formats,
        shorts: {
          ...channelWithFormats.formats?.shorts,
          totalsByRange: {
            [earlierDays]: {
              engagedViews: 640,
              views: 2000,
              estimatedMinutesWatched: 12,
              subscribersGained: 25,
              averageViewDuration: 31,
            },
          },
          revenueByRange: { [earlierDays]: { estimatedRevenue: 1.75 } },
        },
      },
    })
    api.google.setRevenue('UC-summariser', channelRevenue)
    api.google.setLastProcessedDay('2026-10-04')
    await giveRevenueConsent(browser, channelId)
    await savePreferences(browser, { currency: 'EUR' })

    const summary = await readSummary(browser, channelId, { window: 'last7', format: 'short' })

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({ engagedViews: 800, revenue: { estimatedRevenue: 1.25 } })
    expect(summary.body.earlier).toEqual({
      from: '2026-09-20',
      to: '2026-09-26',
      totals: {
        engagedViews: 640,
        views: 2000,
        estimatedMinutesWatched: 12,
        subscribersGained: 25,
        averageViewDuration: 31,
        averageViewPercentage: 0,
        revenue: { estimatedRevenue: 1.75, currency: 'EUR' },
      },
      daily: expect.any(Array),
    })
    expect(
      queriesOver(api, { from: '2026-09-20', to: '2026-09-26' }).map((query) => [
        query.get('filters'),
        query.get('currency'),
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['creatorContentType==shorts', null],
        ['creatorContentType==shorts', 'EUR'],
      ]),
    )
  })

  // The earlier range's totals and its daily series are its two queries.
  test.for([
    ['the day after', '2026-09-22T12:00:00Z', { refusal: 'too_new' }, 0],
    ['the day', '2026-09-21T12:00:00Z', { totals: expect.anything(), daily: expect.any(Array) }, 2],
  ] as const)(
    'a channel created %s the earlier range starts gets too_new only when the range starts before its creation day, and too_new reads nothing',
    async ([_when, createdAt, earlier, queries], { web, clock }) => {
      clock.set(noonToday)
      const api = await startSummaryApi(web)
      const { browser, channelId } = await connectedCreator(api, { ...channel, createdAt })
      api.google.setLastProcessedDay('2026-10-04')

      const summary = await readSummary(browser, channelId, { window: 'last7' })

      expect(summary.body.earlier).toEqual({ from: '2026-09-21', to: '2026-09-27', ...earlier })
      expect(queriesOver(api, { from: '2026-09-21', to: '2026-09-27' })).toHaveLength(queries)
    },
  )

  test('a Google failure on the earlier read alone lands the summary, with the earlier part refused', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-10-04')
    // The summary's own reads are cached with the switch off, so only the earlier read goes out.
    await savePreferences(browser, { compareToEarlierRange: false })
    const first = await readSummary(browser, channelId, { window: 'last7' })
    await savePreferences(browser, { compareToEarlierRange: true })
    api.google.failAnalytics(500)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body).toEqual({
      ...first.body,
      fromCache: true,
      earlier: {
        from: '2026-09-21',
        to: '2026-09-27',
        refusal: 'google_failed',
        dailyRefusal: 'google_failed',
      },
    })
  })

  test.for([
    ['lifetime', {}, 'lifetime'],
    ['the stored preference off', { compareToEarlierRange: false }, 'last28'],
  ] as const)(
    'with %s, the summary carries no earlier part and makes no earlier read',
    async ([_case, preferences, window], { web, clock }) => {
      clock.set(noonToday)
      const api = await startSummaryApi(web)
      const { browser, channelId } = await connectedCreator(api)
      api.google.setLastProcessedDay('2026-10-04')
      await savePreferences(browser, preferences)

      const summary = await readSummary(browser, channelId, { window })

      expect(summary.status).toBe(200)
      expect(summary.body).not.toHaveProperty('earlier')
      // The last processed day's search, the totals and the daily series, as with no earlier read.
      expect(api.google.analyticsRequests).toHaveLength(3)
    },
  )

  test("with quota left for the summary's own six queries alone, the summary lands with its revenue and its earlier part carries quota_reserved", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await spendAnalyticsQuotaToTheLast(web, 6)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect([summary.status, summary.body.revenue, summary.body.earlier?.refusal]).toEqual([
      200,
      expect.objectContaining({ estimatedRevenue: channelRevenue.estimatedRevenue }),
      'quota_reserved',
    ])
  })

  test("with quota left for the summary's own queries and its uploads' classification alone, the summary lands with its upload and its earlier part carries quota_reserved", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api, {
      ...channel,
      uploads: [publishedUpload('an-upload', '2026-10-01T19:00:00Z')],
    })
    // The six queries of the summary's own reads and one for its upload's content type.
    await spendAnalyticsQuotaToTheLast(web, 7)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect([
      summary.status,
      summary.body.uploads?.map(({ id }) => id),
      summary.body.earlier?.refusal,
    ]).toEqual([200, ['an-upload'], 'quota_reserved'])
  })

  test('a channel outside the YouTube Partner Program stops after one revenue call, and its earlier part carries not_monetized as its revenue', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.earlier?.totals?.revenue).toEqual({ refusal: 'not_monetized' })
    expect(revenueQueriesOf(api)).toHaveLength(1)
  })

  test("a not_monetized from the earlier revenue read stays cached 6 hours, as the range's own does, so it no longer answers the range's own revenue after that", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    // The range's own reads are read again at 23.9 hours, so one second past 24 hours only the
    // earlier range's two entries have expired, and only the earlier revenue read meets the 403.
    await readSummary(browser, channelId, { window: 'last7' })
    clock.set(new Date(noonToday.getTime() + 23.9 * hourMs))
    await readSummary(browser, channelId, { window: 'last7' })
    clock.set(new Date(noonToday.getTime() + 24 * hourMs + 1000))
    api.google.setPartnerProgram('UC-summariser', false)
    await readSummary(browser, channelId, { window: 'last7' })
    api.google.setPartnerProgram('UC-summariser', true)
    // Past the range's own revenue entries, read at 23.9 hours, and past 6 hours of the refusal.
    clock.set(new Date(noonToday.getTime() + 30.5 * hourMs))

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.revenue).toMatchObject({
      estimatedRevenue: channelRevenue.estimatedRevenue,
    })
    expect(summary.body.earlier?.totals?.revenue).toMatchObject({
      estimatedRevenue: expect.any(Number),
    })
  })

  test('without revenue consent, the earlier part carries consent_missing as its revenue, and no revenue call', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.earlier?.totals?.revenue).toEqual({ refusal: 'consent_missing' })
    expect(revenueQueriesOf(api)).toHaveLength(0)
  })

  test("the answer's freshness is the earlier read's when it is the oldest of its reads", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'last7' })
    // Past every other read's window, the uploads' 6 hours and their 17 stale ones included.
    clock.set(new Date(noonToday.getTime() + 23.5 * hourMs))

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body).toMatchObject({ fetchedAt: noonToday.toISOString(), fromCache: false })
  })
})

// The earlier range's days (stillstats#281), read with the cards' earlier read.
// The fake answers a daily report over any range from the days its fixture holds, so these tests
// cannot show which days Google's real daily series leaves out of an earlier range, or its real
// numbers there: Nick reading his own channel's charts in staging, against
// Studio's figures for the two ranges, covers that.

/** The Analytics queries over the range from `from` to `to` that ask for its days. */
function dailyQueriesOver(api: StartedApi, range: { from: string; to: string }) {
  return queriesOver(api, range).filter((query) => query.get('dimensions') === 'day')
}

describe("seam 1: the earlier range's days, for the charts' earlier line (stillstats#281)", () => {
  // Last 7 days ends on 2026-10-04, the last processed day, so its earlier range is these days.
  const earlier = { from: '2026-09-21', to: '2026-09-27' }

  test("the earlier range's every day comes in the same answer, each with its numbers and its revenue, read with the format filter and in the saved currency", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channelWithFormats,
      formats: {
        ...channelWithFormats.formats,
        shorts: {
          ...channelWithFormats.formats?.shorts,
          days: {
            ...channelWithFormats.formats?.shorts?.days,
            '2026-09-22': {
              engagedViews: 40,
              views: 60,
              estimatedMinutesWatched: 20,
              subscribersGained: 3,
              subscribersLost: 1,
              averageViewDuration: 25,
            },
          },
          revenueDays: { '2026-09-23': { estimatedRevenue: 0.5, estimatedAdRevenue: 0.4 } },
        },
      },
    })
    api.google.setRevenue('UC-summariser', channelRevenue)
    api.google.setLastProcessedDay('2026-10-04')
    await giveRevenueConsent(browser, channelId)
    await savePreferences(browser, { currency: 'EUR' })

    const summary = await readSummary(browser, channelId, { window: 'last7', format: 'short' })

    const noRevenue = { estimatedRevenue: 0, estimatedAdRevenue: 0, estimatedRedPartnerRevenue: 0 }
    expect(summary.status).toBe(200)
    // This channel's last row is on 2026-10-03, so Last 7 days ends there, and its earlier range
    // runs from 2026-09-20 to 2026-09-26.
    expect(summary.body.earlier?.daily).toEqual([
      ...['2026-09-20', '2026-09-21'].map((day) => ({ ...zeroDay(day), ...noRevenue })),
      {
        day: '2026-09-22',
        engagedViews: 40,
        views: 60,
        estimatedMinutesWatched: 20,
        subscribersGained: 3,
        subscribersLost: 1,
        averageViewDuration: 25,
        averageViewPercentage: 0,
        ...noRevenue,
      },
      { ...zeroDay('2026-09-23'), ...noRevenue, estimatedRevenue: 0.5, estimatedAdRevenue: 0.4 },
      ...['2026-09-24', '2026-09-25', '2026-09-26'].map((day) => ({
        ...zeroDay(day),
        ...noRevenue,
      })),
    ])
    expect(
      dailyQueriesOver(api, { from: '2026-09-20', to: '2026-09-26' }).map((query) => [
        query.get('filters'),
        query.get('currency'),
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['creatorContentType==shorts', null],
        ['creatorContentType==shorts', 'EUR'],
      ]),
    )
  })

  test('a cold summary makes two Analytics queries more than the cards alone, one within 24 hours makes none for the earlier range, and one 24 hours after its read reads it again', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)

    await readSummary(browser, channelId, { window: 'last7' })
    const cold = api.google.analyticsRequests.length
    const coldQuota = await readAnalyticsQuota(web)
    clock.set(new Date(noonToday.getTime() + 24 * hourMs - 1000))
    await readSummary(browser, channelId, { window: 'last7' })
    const warm = dailyQueriesOver(api, earlier).length
    const warmWithTotals = queriesOver(api, earlier).length
    clock.set(new Date(noonToday.getTime() + 24 * hourMs))
    await readSummary(browser, channelId, { window: 'last7' })

    // The cards' eight, and the earlier range's daily series and daily revenue.
    expect(cold).toBe(10)
    expect(coldQuota).toEqual([{ units: 10 }])
    expect(warm).toBe(2)
    expect(dailyQueriesOver(api, earlier)).toHaveLength(4)
    // The cards' earlier totals and revenue keep the same 24 hours beside them (stillstats#248).
    expect(warmWithTotals).toBe(4)
    expect(queriesOver(api, earlier)).toHaveLength(8)
  })

  test('only with the switch on does the summary carry the earlier days and ask Google for them', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const read = async (compareToEarlierRange = true) => {
      const api = await startSummaryApi(web)
      const { browser, channelId } = await earningCreator(api)
      if (!compareToEarlierRange) await savePreferences(browser, { compareToEarlierRange })
      const summary = await readSummary(browser, channelId, { window: 'last7' })
      return [summary.body.earlier?.daily?.length, dailyQueriesOver(api, earlier).length]
    }

    // Lifetime and a too-new channel gate the earlier part as a whole, which the
    // earlier range's own tests above cover.
    expect([await read(), await read(false)]).toEqual([
      [7, 2],
      [undefined, 0],
    ])
  })

  test("a Google failure on the earlier range's days alone lands the summary and the cards' earlier totals, with no earlier days and why", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.failAnalytics(
      500,
      undefined,
      (query) =>
        query.get('dimensions') === 'day' &&
        query.get('startDate') === earlier.from &&
        query.get('endDate') === earlier.to,
    )

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.daily).toHaveLength(7)
    expect(summary.body.earlier).toMatchObject({
      ...earlier,
      totals: { engagedViews: 1200, revenue: { estimatedRevenue: 42.8 } },
      dailyRefusal: 'google_failed',
    })
    expect(summary.body.earlier).not.toHaveProperty('daily')
  })

  test("a Google failure on the earlier range's daily revenue alone leaves the earlier days out, with why, as a range's own revenue failure refuses its days", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.failAnalytics(
      500,
      undefined,
      (query) =>
        query.get('dimensions') === 'day' &&
        (query.get('metrics') ?? '').includes('estimatedRevenue') &&
        query.get('startDate') === earlier.from &&
        query.get('endDate') === earlier.to,
    )

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.revenue).toMatchObject({ estimatedRevenue: 42.8 })
    expect(summary.body.earlier).toMatchObject({
      ...earlier,
      totals: { engagedViews: 1200 },
      dailyRefusal: 'google_failed',
    })
    expect(summary.body.earlier).not.toHaveProperty('daily')
  })

  test('a failed cache lookup of the earlier reads refuses the earlier part alone with read_failed, is reported, and the summary lands with its own figures', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { channelId } = await earningCreator(api)
    const userId = await userIdOf(web, creator.email)
    const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
    // The batch that holds the earlier reads gets a scope whose first call, its cache lookup,
    // fails, as a dropped database connection would; every other batch reads as the API's does.
    const readManyScoped: typeof api.gateway.readManyScoped = (scope, channel, items, options) =>
      items.some(({ name }) => name === 'earlierChannelTotals')
        ? api.gateway.readManyScoped(
            () => Promise.reject(new Error('the earlier lookup lost its connection')),
            channel,
            items,
            options,
          )
        : api.gateway.readManyScoped(scope, channel, items, options)

    const summary = await summariseChannel(
      { ...api.gateway, readManyScoped },
      runScope,
      channelId,
      { window: 'last7', format: 'all', visibility: 'all' },
      { reporter: api.reporter },
    )

    if (!summary.ok) throw new Error(`The summary was refused: ${JSON.stringify(summary)}`)
    expect([
      summary.answer.engagedViews,
      summary.answer.revenue,
      summary.answer.earlier,
      api.reporter.reports.map(({ message, error }) => [message, (error as Error).message]),
    ]).toEqual([
      1200,
      expect.objectContaining({ estimatedRevenue: channelRevenue.estimatedRevenue }),
      { ...earlier, refusal: 'read_failed', dailyRefusal: 'read_failed' },
      [["The summary's earlier reads failed", 'the earlier lookup lost its connection']],
    ])
  })

  test("a Google failure on the cards' earlier totals alone keeps the earlier range's days", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.failAnalytics(
      500,
      undefined,
      (query) =>
        !query.has('dimensions') &&
        query.get('startDate') === earlier.from &&
        query.get('endDate') === earlier.to,
    )

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.earlier).toMatchObject({ ...earlier, refusal: 'google_failed' })
    expect(summary.body.earlier?.daily).toHaveLength(7)
  })

  test("a not_monetized from the earlier daily revenue read stays cached 6 hours, as the range's own does, so it no longer answers the range's own revenue after that", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    // The revenue reads probe as one group, and a read answered by another's refusal caches none of
    // its own, so the earlier daily revenue read meets the 403 itself only as the one revenue miss:
    // its first read fails, every other read is cached, and the next read is its alone.
    let failing = true
    api.google.failAnalytics(
      500,
      undefined,
      (query) =>
        failing &&
        query.get('dimensions') === 'day' &&
        (query.get('metrics') ?? '').includes('estimatedRevenue') &&
        query.get('startDate') === earlier.from,
    )
    await readSummary(browser, channelId, { window: 'last7' })
    failing = false
    api.google.setPartnerProgram('UC-summariser', false)
    clock.set(new Date(noonToday.getTime() + 0.1 * hourMs))
    const refused = await readSummary(browser, channelId, { window: 'last7' })
    api.google.setPartnerProgram('UC-summariser', true)
    // Past the range's own revenue entries, read at noon, and past 6 hours of the refusal.
    clock.set(new Date(noonToday.getTime() + 6.5 * hourMs))

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect([
      refused.body.earlier?.daily?.some((day) => 'estimatedRevenue' in day),
      summary.body.revenue,
      summary.body.earlier?.daily?.every((day) => 'estimatedRevenue' in day),
    ]).toEqual([
      false,
      expect.objectContaining({ estimatedRevenue: channelRevenue.estimatedRevenue }),
      true,
    ])
  })

  test("with quota left for the summary's own queries and the cards' earlier two alone, the summary and the earlier totals land, and the earlier days carry quota_reserved", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    await spendAnalyticsQuotaToTheLast(web, 8)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect([
      summary.status,
      summary.body.revenue,
      summary.body.earlier?.totals?.engagedViews,
      summary.body.earlier?.dailyRefusal,
    ]).toEqual([
      200,
      expect.objectContaining({ estimatedRevenue: channelRevenue.estimatedRevenue }),
      1200,
      'quota_reserved',
    ])
  })

  test('a channel outside the YouTube Partner Program stops after one revenue call, and its earlier days carry no revenue', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.setPartnerProgram('UC-summariser', false)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.body.earlier?.daily).toHaveLength(7)
    expect(summary.body.earlier?.daily?.some((day) => 'estimatedRevenue' in day)).toBe(false)
    expect(revenueQueriesOf(api)).toHaveLength(1)
  })
})

/** Noon in Pacific Time four days after `lastProcessedDay`, when Google has processed it. */
function noonAfter(lastProcessedDay: string): Date {
  const [year = 0, month = 1, day = 1] = lastProcessedDay.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 4, 20))
}

// The rows the API reads here: the doc's five screenshot cases, the leap-day cases and a custom
// span of no shape. `earlierRangeOf`'s own tests hold every row of the table.
const readMatchingRows = new Set([
  '2025',
  'November 2026',
  '2026 to date, through 12 December',
  '1 to 12 December 2026',
  'Last 12 months',
  'Last 12 months through 28 February 2025',
  '2025 through 1 March, a year to date across a leap day',
  'March 2024 through the 30th, after a leap February',
  'custom across a month boundary, 15 October to 14 November 2026',
])

describe('the earlier range matches a calendar pick (stillstats#533)', () => {
  test.for(matchingEarlierExamples.filter(({ name }) => readMatchingRows.has(name)))(
    '$name reads $earlier.from to $earlier.to',
    async ({ query, lastProcessedDay, earlier, match }, { web, clock }) => {
      clock.set(noonAfter(lastProcessedDay))
      const api = await startSummaryApi(web)
      const { browser, channelId } = await connectedCreator(api)
      api.google.setLastProcessedDay(lastProcessedDay)

      const summary = await readSummary(browser, channelId, query)

      expect(summary.status).toBe(200)
      const { from, to, match: answered } = summary.body.earlier ?? {}
      expect({ from, to, match: answered }).toEqual({ ...earlier, match })
      expect(
        totalsQueriesOf(api).map((each) => [each.get('startDate'), each.get('endDate')]),
      ).toContainEqual([earlier.from, earlier.to])
    },
  )

  test('2025 on a channel opened on 19 August 2024 asks for all of 2024, is too new and reads nothing earlier', async ({
    web,
    clock,
  }) => {
    clock.set(noonAfter('2026-12-12'))
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      createdAt: '2024-08-19T19:00:00Z',
    })
    api.google.setLastProcessedDay('2026-12-12')

    const summary = await readSummary(browser, channelId, {
      window: 'custom',
      from: '2025-01-01',
      to: '2025-12-31',
    })

    expect(summary.body.earlier).toEqual({
      from: '2024-01-01',
      to: '2024-12-31',
      match: { by: 'year' },
      refusal: 'too_new',
    })
    expect(queriesOver(api, { from: '2024-01-01', to: '2024-12-31' })).toHaveLength(0)
  })

  test('a channel awaiting its first processed day carries no earlier part and makes no earlier read', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    // Created on 6 October 2026 in Pacific Time, after the last processed day, 4 October.
    const { browser, channelId } = await connectedCreator(api, {
      ...channel,
      createdAt: '2026-10-06T19:00:00Z',
    })
    api.google.setLastProcessedDay('2026-10-04')

    const summary = await readSummary(browser, channelId, { window: 'last28' })

    expect(summary.status).toBe(200)
    expect(summary.body.earlier).toBeUndefined()
    // The last processed day's search, the totals and the daily series, with no earlier read.
    expect(api.google.analyticsRequests).toHaveLength(3)
  })
})

describe('last12months and last24months on the channel summary (stillstats#496)', () => {
  // The rows are the table the Change switch's dates are held to too (stillstats#497).
  test.for(
    monthWindowExamples.map(
      ({ query, now, lastProcessedDay, range, days, earlier }) =>
        [query.window, now, lastProcessedDay, range, days, earlier] as const,
    ),
  )(
    '%s through %s reads the resolved days and compares to the months before them',
    async ([window, now, lastProcessedDay, expected, days, earlier], { web, clock }) => {
      clock.set(new Date(now))
      const api = await startSummaryApi(web)
      const { browser, channelId } = await connectedCreator(api)
      api.google.setLastProcessedDay(lastProcessedDay)

      const summary = await readSummary(browser, channelId, { window })

      expect(summary.status).toBe(200)
      expect(summary.body.window).toBe(window)
      expect(summary.body.daily).toHaveLength(days)
      expect([summary.body.daily[0]?.day, summary.body.daily.at(-1)?.day]).toEqual([
        expected.from,
        expected.to,
      ])
      expect(summary.body.earlier).toMatchObject(earlier)
      expect(
        totalsQueriesOf(api).map((each) => [each.get('startDate'), each.get('endDate')]),
      ).toEqual(
        expect.arrayContaining([
          [expected.from, expected.to],
          [earlier.from, earlier.to],
        ]),
      )
    },
  )

  test.for([
    { window: 'last12months', from: '2025-12-13' },
    { window: 'last12months', to: '2026-12-12' },
    { window: 'last24months', from: '2024-12-13' },
    { window: 'last24months', to: '2026-12-12' },
  ] as const)(
    'refuses dates on %o with invalid_range before any read',
    async (query, { web, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const { browser, channelId } = await connectedCreator(api)

      const refused = await readSummary(browser, channelId, query)

      expect(refused).toEqual({ status: 400, body: { error: 'invalid_range' } })
      expect(api.google.analyticsRequests).toHaveLength(0)
    },
  )
})

// YouTube's own average view percentage for the channel (stillstats#634), asked for in the two
// reads the summary already sends of the range and of the earlier range. The fake answers it as its
// fixture holds it, a percent with its decimals, so these tests cannot show Google's real figure,
// that it passes 100 on a looping Short, or that Google takes it beside the other metrics for every
// format and with each format's filter: the live check of 2026-12-21 recorded on stillstats#634
// showed it does, and Nick reading his own channel's Average viewed card on staging against
// Studio's figure covers any change since.
describe("seam 1: YouTube's own average view percentage (stillstats#634)", () => {
  // Last 7 days ends on 2026-10-04, the last processed day, so its earlier range is these days.
  const range = { from: '2026-09-28', to: '2026-10-04' }
  const earlier = { from: '2026-09-21', to: '2026-09-27' }
  const percentChannel: FakeChannel = {
    ...channel,
    totals: {
      engagedViews: 1200,
      views: 3400,
      estimatedMinutesWatched: 4500,
      subscribersGained: 46,
      averageViewDuration: 212,
      averageViewPercentage: 134.2,
    },
    totalsByRange: {
      [`${earlier.from}..${earlier.to}`]: {
        engagedViews: 900,
        views: 2500,
        estimatedMinutesWatched: 3000,
        subscribersGained: 30,
        averageViewDuration: 190,
        averageViewPercentage: 38.6,
      },
    },
    days: {
      '2026-09-22': { engagedViews: 40, views: 60, averageViewPercentage: 96.4 },
      '2026-10-01': { engagedViews: 5, views: 9, averageViewPercentage: 22.5 },
      // The channel's latest row, so Last 7 days ends on the last processed day.
      '2026-10-04': { engagedViews: 3, views: 4, averageViewPercentage: 61.8 },
    },
  }

  /** Each day's average view percentage, by day. */
  function percentByDay(days: { day: string; averageViewPercentage?: number }[] | undefined) {
    return Object.fromEntries((days ?? []).map((day) => [day.day, day.averageViewPercentage]))
  }

  test("the answer carries the range's, the earlier range's and each day's figure as Google returned it, and 0 for a day YouTube has no row for, from the queries the summary already sends", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, percentChannel)
    api.google.setLastProcessedDay(range.to)

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body.averageViewPercentage).toBe(134.2)
    expect(summary.body.earlier?.totals?.averageViewPercentage).toBe(38.6)
    expect(percentByDay(summary.body.daily)).toEqual({
      '2026-09-28': 0,
      '2026-09-29': 0,
      '2026-09-30': 0,
      '2026-10-01': 22.5,
      '2026-10-02': 0,
      '2026-10-03': 0,
      '2026-10-04': 61.8,
    })
    expect(percentByDay(summary.body.earlier?.daily)).toEqual({
      '2026-09-21': 0,
      '2026-09-22': 96.4,
      '2026-09-23': 0,
      '2026-09-24': 0,
      '2026-09-25': 0,
      '2026-09-26': 0,
      '2026-09-27': 0,
    })
    // It rides in the totals and the daily series of each range, which already ask for average view
    // duration, and in no query of its own: the last processed day's probe asks the video list's
    // metrics, this among them, as it did before. The cold summary's count of queries is the test
    // of stillstats#281 above, unchanged.
    const asking = api.google.analyticsRequests.filter((query) => {
      const metrics = query.get('metrics')?.split(',') ?? []
      return metrics.includes('averageViewPercentage') && metrics.includes('averageViewDuration')
    })
    expect(
      asking.map((query) => [
        query.get('startDate'),
        query.get('dimensions'),
        query.get('metrics'),
      ]),
    ).toEqual(
      expect.arrayContaining([
        [range.from, null, `${totalsMetrics}`],
        [range.from, 'day', dayMetrics],
        [earlier.from, null, `${totalsMetrics}`],
        [earlier.from, 'day', dayMetrics],
      ]),
    )
    expect(asking).toHaveLength(4)
  })

  test.for(['video', 'short', 'live'] as const)(
    "with the %s format, the range's figure is that format's, asked for with its filter",
    async (format, { web, clock }) => {
      clock.set(noonToday)
      const api = await startSummaryApi(web)
      const percentOf = { video: 41.3, short: 118.9, live: 12.4 }
      const contentType = { video: 'videoOnDemand', short: 'shorts', live: 'liveStream' } as const
      const { browser, channelId } = await connectedCreator(api, {
        ...channel,
        formats: {
          [contentType[format]]: {
            totals: { engagedViews: 10, views: 20, averageViewPercentage: percentOf[format] },
          },
        },
      })
      await savePreferences(browser, noEarlierRange)
      api.google.setLastProcessedDay(range.to)

      const summary = await readSummary(browser, channelId, { window: 'last7', format })

      expect(summary.body.averageViewPercentage).toBe(percentOf[format])
      expect(totalsQueriesOf(api).map((query) => query.get('filters'))).toEqual([
        `creatorContentType==${contentType[format]}`,
      ])
    },
  )

  // The keys the four reads were cached under by the previous release, whose values carry no
  // average view percentage: the range's two reads at their third version, and the earlier range's
  // two under their names alone.
  test('values the previous release cached under the four reads still end in a whole answer, each figure read again from Google', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startSummaryApi(web)
    const { browser, channelId } = await connectedCreator(api, percentChannel)
    api.google.setLastProcessedDay(range.to)
    const oldTotals = {
      engagedViews: 99,
      views: 99,
      estimatedMinutesWatched: 99,
      subscribersGained: 99,
      averageViewDuration: 99,
    }
    const oldDays = (from: string) => [
      {
        day: from,
        engagedViews: 99,
        views: 99,
        estimatedMinutesWatched: 99,
        subscribersGained: 99,
        subscribersLost: 99,
        averageViewDuration: 99,
      },
    ]
    const cached = [
      [`channelTotals:v3:${range.from}:${range.to}`, oldTotals],
      [`channelDailySeries:v3:${range.from}:${range.to}`, oldDays(range.from)],
      [`earlierChannelTotals:${earlier.from}:${earlier.to}`, oldTotals],
      [`earlierChannelDailySeries:${earlier.from}:${earlier.to}`, oldDays(earlier.from)],
    ] as const
    await worker.forChannel(channelId, (tx) =>
      tx.sql.insert(readCache).values(
        cached.map(([key, value]) => ({
          channelId,
          key,
          payload: { value },
          fetchedAt: tx.now,
          expiresAt: new Date(tx.now.getTime() + 6 * hourMs),
        })),
      ),
    )

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(summary.body).toMatchObject({ engagedViews: 1200, averageViewPercentage: 134.2 })
    expect(summary.body.earlier?.totals).toMatchObject({
      engagedViews: 900,
      averageViewPercentage: 38.6,
    })
    expect(percentByDay(summary.body.daily)['2026-10-01']).toBe(22.5)
    expect(percentByDay(summary.body.earlier?.daily)['2026-09-22']).toBe(96.4)
    for (const day of [...summary.body.daily, ...(summary.body.earlier?.daily ?? [])]) {
      expect(day.averageViewPercentage).toEqual(expect.any(Number))
      expect(day.engagedViews).not.toBe(99)
    }
  })
})
