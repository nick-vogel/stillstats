// Limits: these tests read from the fake Google server, so they cannot prove Google's real totals
// for a year, that it still answers the ten figures in one query, how late its last processed day
// runs, what it answers for years before 2025, or its real quota accounting. The live check of
// 2026-12-24 recorded on stillstats#675 answered the ten together over a whole year. Nick reading
// his own channel's Year report on the deployed product, beside YouTube Studio's own totals for the
// same days, covers the rest.
import type { ChannelSummaryAnswer, YearReportAnswer } from '@creator-analytics/api-types'
import { quotaUsage, type WebDatabase } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import type { FakeChannel } from '@creator-analytics/fake-google'
import { quotaDayOf } from '@creator-analytics/youtube-gateway'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import {
  giveRevenueConsent,
  savePreferences,
  seedChannel,
  signIn,
  userIdOf,
} from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'
import { reportYear } from './year-report.ts'

const creator = { sub: '306770', email: 'year-reporter@example.com', name: 'A Year Reporter' }
const otherCreator = { sub: '406770', email: 'other-year-reporter@example.com', name: 'Another' }
const youtubeChannelId = 'UC-year-reporter'

// Noon on 30 December 2026 in Pacific Time.
const noonToday = new Date('2026-12-30T20:00:00Z')
const hourMs = 60 * 60 * 1000

/** Ten figures that tell one year's totals from another's: each is the year's own last digits. */
function figuresOf(year: number) {
  const n = year - 2000
  return {
    views: n * 100_000,
    engagedViews: n * 90_000,
    estimatedMinutesWatched: n * 60_000,
    averageViewDuration: n * 10,
    averageViewPercentage: n + 0.5,
    likes: n * 1_000,
    comments: n * 100,
    shares: n * 10 + 1,
    subscribersGained: n * 200,
    subscribersLost: n * 50,
  }
}

/** The revenue of a year in dollars, the year's own number, and its ad and YouTube Premium parts. */
function revenueOf(estimatedRevenue: number) {
  return {
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue - 400,
    estimatedRedPartnerRevenue: 150,
  }
}

const throughDecember = (year: number) => `${year}-01-01..${year}-12-28`
const wholeYear = (year: number) => `${year}-01-01..${year}-12-31`
const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]

/** Whole years carry one like more than the same year cut at 28 December. */
const channel: FakeChannel = {
  createdAt: '2019-03-01T18:00:00Z',
  uploads: [],
  totals: { engagedViews: 1, views: 1 },
  totalsByRange: Object.fromEntries(
    years.flatMap((year) => [
      [throughDecember(year), figuresOf(year)],
      [wholeYear(year), { ...figuresOf(year), likes: figuresOf(year).likes + 1 }],
    ]),
  ),
}

/** Signs the creator in and connects their channel, processed through 28 December 2026. */
async function connectedCreator(api: StartedApi) {
  const browser = await signIn(api, creator)
  api.google.pickChannel(youtubeChannelId)
  api.google.setChannel(youtubeChannelId, channel)
  api.google.setLastProcessedDay('2026-12-28')
  api.google.setRevenue(youtubeChannelId, {
    estimatedRevenue: 1,
    byRange: Object.fromEntries(
      years.flatMap((year) => [
        [throughDecember(year), revenueOf(year)],
        [wholeYear(year), revenueOf(year + 0.5)],
      ]),
    ),
  })
  const channelId = await seedChannel(api, browser, youtubeChannelId)
  return { browser, channelId }
}

/** `connectedCreator` with revenue consent given. */
async function earningCreator(api: StartedApi) {
  const connected = await connectedCreator(api)
  await giveRevenueConsent(connected.browser, connected.channelId)
  return connected
}

async function readReport(browser: Browser, channelId: string, search = '') {
  const response = await browser.fetch(`/api/channels/${channelId}/year-report${search}`)
  return { status: response.status, body: (await response.json()) as YearReportAnswer }
}

/** The Analytics queries for a year's numbers, all but the shared read of the last processed day. */
function yearQueriesOf(api: StartedApi) {
  return api.google.analyticsRequests.filter((query) => !query.has('dimensions'))
}

/** The days and the kind of each of `yearQueriesOf`, sorted. */
function readsOf(api: StartedApi) {
  return yearQueriesOf(api)
    .map((query) => {
      const kind = query.get('metrics')?.includes('estimatedRevenue') ? 'revenue' : 'totals'
      return `${query.get('startDate')}..${query.get('endDate')} ${kind}`
    })
    .sort()
}

/** Leaves the Analytics API's usable quota for today with `left` queries. */
function leaveAnalyticsQueries(web: WebDatabase, left: number) {
  return web.asUser('quota-writer', (tx) =>
    tx.sql.insert(quotaUsage).values({
      api: 'analytics',
      quotaDay: quotaDayOf(tx.now),
      // 90% of the Analytics API's 100,000 queries a day.
      units: 90_000 - left,
    }),
  )
}

describe('seam 1: the year report (stillstats#677)', () => {
  test("it answers YouTube's own ten totals and revenue for the running year and four before it, each stopped on the last processed day", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    await savePreferences(browser, { currency: 'EUR' })

    const { status, body } = await readReport(browser, channelId)

    expect(status).toBe(200)
    expect(body).toMatchObject({
      years: [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019],
      lastProcessedDay: '2026-12-28',
      creationDay: '2019-03-01',
      fromCache: false,
    })
    expect([body.selected, ...body.earlier]).toEqual(
      [2026, 2025, 2024, 2023, 2022].map((year) => ({
        year,
        from: `${year}-01-01`,
        to: `${year}-12-28`,
        held: year === 2024 ? 363 : 362,
        totals: { ...figuresOf(year), revenue: { ...revenueOf(year), currency: 'EUR' } },
      })),
    )
    expect(
      yearQueriesOf(api)
        .filter((query) => query.get('metrics')?.includes('estimatedRevenue'))
        .map((query) => query.get('currency')),
    ).toEqual(['EUR', 'EUR', 'EUR', 'EUR', 'EUR'])
  })

  test('a past year is whole, beside whole years, back to the one the channel started in', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)

    const { body } = await readReport(browser, channelId, '?year=2021')

    expect(
      [body.selected, ...body.earlier].map(({ from, to, held, totals }) => [
        from,
        to,
        held,
        totals?.likes,
        totals?.revenue,
      ]),
    ).toEqual([
      ['2021-01-01', '2021-12-31', 365, 21_001, { ...revenueOf(2021.5), currency: 'USD' }],
      ['2020-01-01', '2020-12-31', 366, 20_001, { ...revenueOf(2020.5), currency: 'USD' }],
      ['2019-01-01', '2019-12-31', 306, 19_001, { ...revenueOf(2019.5), currency: 'USD' }],
    ])
  })

  // The two halves of every RPM in the app, so one worked out from either answer is the same.
  test("a year's revenue, its parts and its engaged views are the channel summary's over the same days (stillstats#698)", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)

    const { body } = await readReport(browser, channelId)
    const { from, to, totals } = body.selected
    const summary = await browser.fetch(
      `/api/channels/${channelId}/summary?window=custom&from=${from}&to=${to}`,
    )
    const { engagedViews, revenue } = (await summary.json()) as ChannelSummaryAnswer

    expect({ engagedViews: totals.engagedViews, ...totals.revenue }).toEqual({
      engagedViews: 2_340_000,
      estimatedRevenue: 2026,
      estimatedAdRevenue: 1626,
      estimatedRedPartnerRevenue: 150,
      currency: 'USD',
    })
    expect({ engagedViews, ...revenue }).toMatchObject({
      engagedViews: totals.engagedViews,
      ...totals.revenue,
    })
  })

  test('in January it opens on the year that ended, and a year the channel does not have opens it too', async ({
    web,
    clock,
  }) => {
    clock.set(new Date('2027-01-12T20:00:00Z'))
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2027-01-10')

    const reports = [
      await readReport(browser, channelId),
      await readReport(browser, channelId, '?year=2018'),
      await readReport(browser, channelId, '?year=2027'),
    ]

    expect(
      reports.map(({ body }) => [body.years[0], body.selected.from, body.selected.to]),
    ).toEqual([
      [2027, '2026-01-01', '2026-12-31'],
      [2027, '2026-01-01', '2026-12-31'],
      [2027, '2027-01-01', '2027-01-10'],
    ])
  })

  test('a new year starts by the Pacific day, not the UTC one', async ({ web, clock }) => {
    // 23:30 on 4 January in Pacific Time, whose latest settled day is 31 December. By the UTC day it
    // is 1 January.
    clock.set(new Date('2027-01-05T07:30:00Z'))
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    api.google.setLastProcessedDay('2026-12-20')

    const { body } = await readReport(browser, channelId)

    expect([body.years[0], body.lastProcessedDay, body.selected.to]).toEqual([
      2026,
      '2026-12-31',
      '2026-12-31',
    ])
  })

  test('five uncached years cost ten Analytics queries, two a year, and none again while cached', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)

    await readReport(browser, channelId)

    expect(readsOf(api)).toEqual(
      [2022, 2023, 2024, 2025, 2026].flatMap((year) => [
        `${throughDecember(year)} revenue`,
        `${throughDecember(year)} totals`,
      ]),
    )

    const again = await readReport(browser, channelId)

    expect(again.body.fromCache).toBe(true)
    expect(yearQueriesOf(api)).toHaveLength(10)
  })

  test('a year that has ended is read once for 23 hours, picked or beside another, and a running one for 6', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    await readReport(browser, channelId, '?year=2025')
    const first = yearQueriesOf(api).length

    // 2024 reaches one year further back, 2020, and the other four are cached.
    await readReport(browser, channelId, '?year=2024')
    expect(yearQueriesOf(api).length - first).toBe(2)

    await readReport(browser, channelId)
    const beforeSevenHours = yearQueriesOf(api).length
    clock.set(new Date(noonToday.getTime() + 5 * hourMs))
    await readReport(browser, channelId)
    expect(yearQueriesOf(api)).toHaveLength(beforeSevenHours)
    clock.set(new Date(noonToday.getTime() + 7 * hourMs))
    await readReport(browser, channelId)
    expect(readsOf(api).length - beforeSevenHours).toBe(2)
    expect(
      yearQueriesOf(api)
        .slice(beforeSevenHours)
        .map((query) => query.get('startDate')),
    ).toEqual(['2026-01-01', '2026-01-01'])

    const startsAt = async (ms: number) => {
      const before = yearQueriesOf(api).length
      clock.set(new Date(noonToday.getTime() + ms))
      await readReport(browser, channelId)
      return yearQueriesOf(api)
        .slice(before)
        .map((query) => query.get('startDate')?.slice(0, 4))
        .sort()
    }
    // Then the running year alone, and at 23 hours each ended year's totals and revenue.
    expect(await startsAt(23 * hourMs - 1000)).toEqual(['2026', '2026'])
    expect(await startsAt(23 * hourMs)).toEqual(
      ['2022', '2023', '2024', '2025'].flatMap((year) => [year, year]),
    )
  })
})

describe('seam 1: refusals of the year report (stillstats#677)', () => {
  /** Whether a query asks for this year's numbers, and of this kind. */
  const asks = (year: number, kind: 'totals' | 'revenue') => (query: URLSearchParams) =>
    !query.has('dimensions') &&
    query.get('startDate') === `${year}-01-01` &&
    query.get('metrics')?.includes('estimatedRevenue') === (kind === 'revenue')

  /** What each year on view answers: its views and revenue, or why it has none. */
  const readsAs = ({ selected, earlier }: YearReportAnswer) =>
    [selected, ...earlier].map((year) => {
      if (!('totals' in year) || !year.totals) return [year.year, year.refusal]
      const { views, revenue } = year.totals
      return [year.year, views, revenue.refusal ?? revenue.estimatedRevenue]
    })

  test('a refused selected year refuses the report, before any earlier year is asked for', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.failAnalytics(500, undefined, asks(2026, 'totals'))

    const { status, body } = await readReport(browser, channelId)

    expect([status, body]).toEqual([502, { refusal: 'google_failed' }])
    expect(new Set(yearQueriesOf(api).map((query) => query.get('startDate')))).toEqual(
      new Set(['2026-01-01']),
    )
  })

  test('a refused earlier year costs that year alone', async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.failAnalytics(500, undefined, asks(2024, 'totals'))

    const { status, body } = await readReport(browser, channelId)

    expect(status).toBe(200)
    expect(readsAs(body)).toEqual([
      [2026, 2_600_000, 2026],
      [2025, 2_500_000, 2025],
      [2024, 'google_failed'],
      [2023, 2_300_000, 2023],
      [2022, 2_200_000, 2022],
    ])
  })

  test("a refused earlier year's revenue costs that year's revenue alone", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    api.google.failAnalytics(500, undefined, asks(2025, 'revenue'))

    const { body } = await readReport(browser, channelId)

    expect(readsAs(body).slice(0, 3)).toEqual([
      [2026, 2_600_000, 2026],
      [2025, 2_500_000, 'google_failed'],
      [2024, 2_400_000, 2024],
    ])
  })

  test.for([
    {
      name: 'no revenue consent',
      refusal: 'consent_missing',
      revenueQueries: 0,
      prepare: (api: StartedApi) => connectedCreator(api),
    },
    {
      name: 'a channel outside the YouTube Partner Program',
      refusal: 'not_monetized',
      revenueQueries: 1,
      prepare: async (api: StartedApi) => {
        const connected = await earningCreator(api)
        api.google.setPartnerProgram(youtubeChannelId, false)
        return connected
      },
    },
    {
      name: "a Google failure on the selected year's revenue",
      refusal: 'google_failed',
      revenueQueries: 1,
      prepare: async (api: StartedApi) => {
        const connected = await earningCreator(api)
        api.google.failAnalytics(500, undefined, asks(2026, 'revenue'))
        return connected
      },
    },
  ])(
    '$name costs the revenue alone, and no earlier year is asked for its own',
    async ({ refusal, revenueQueries, prepare }, { web, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const { browser, channelId } = await prepare(api)

      const { status, body } = await readReport(browser, channelId)

      expect(status).toBe(200)
      expect(readsAs(body)).toEqual(
        [2026, 2025, 2024, 2023, 2022].map((year) => [year, (year - 2000) * 100_000, refusal]),
      )
      const asked = readsOf(api).filter((read) => read.endsWith('revenue'))
      // The client asks again after a 500, so a failed read can show more than once.
      expect(new Set(asked).size).toBe(revenueQueries)
    },
  )

  test('with quota left for the selected year alone, the report lands and the earlier years say why not', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    // One for the last processed day, and two for the selected year.
    await leaveAnalyticsQueries(web, 3)

    const { status, body } = await readReport(browser, channelId)

    expect(status).toBe(200)
    expect(readsAs(body)).toEqual([
      [2026, 2_600_000, 2026],
      ...[2025, 2024, 2023, 2022].map((year) => [year, 'quota_reserved']),
    ])
  })

  test('with quota left for the earlier totals but not their revenue, every earlier year keeps its totals', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await earningCreator(api)
    // One for the last processed day, two for the selected year and four for the earlier totals.
    await leaveAnalyticsQueries(web, 7)

    const { body } = await readReport(browser, channelId)

    expect(readsAs(body)).toEqual([
      [2026, 2_600_000, 2026],
      ...[2025, 2024, 2023, 2022].map((year) => [year, (year - 2000) * 100_000, 'quota_reserved']),
    ])
  })

  test('a failed cache lookup of the earlier years refuses them alone and is reported', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId } = await earningCreator(api)
    const userId = await userIdOf(web, creator.email)
    // The batch of earlier years gets a scope that fails, as a dropped database connection would.
    const readManyScoped: typeof api.gateway.readManyScoped = (scope, channel, items, options) =>
      items.some(({ name }) => name === 'endedYearTotals')
        ? api.gateway.readManyScoped(
            () => Promise.reject(new Error('the earlier lookup lost its connection')),
            channel,
            items,
            options,
          )
        : api.gateway.readManyScoped(scope, channel, items, options)

    const report = await reportYear(
      { ...api.gateway, readManyScoped },
      (work) => web.asUser(userId, work),
      channelId,
      undefined,
      { reporter: api.reporter },
    )

    if (!report.ok) throw new Error(`The report was refused: ${report.refusal}`)
    expect(readsAs(report.answer)).toEqual([
      [2026, 2_600_000, 2026],
      ...[2025, 2024, 2023, 2022].map((year) => [year, 'read_failed']),
    ])
    expect(api.reporter.reports.map(({ error }) => (error as Error).message)).toEqual([
      'the earlier lookup lost its connection',
    ])
  })

  test.for(['?year=26', '?year=twenty', '?year=2025&year=2024'])(
    'the query %s is refused before any read',
    async (search, { web, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const { browser, channelId } = await connectedCreator(api)

      const { status, body } = await readReport(browser, channelId, search)

      expect([status, body]).toEqual([400, { error: 'invalid_query' }])
      expect(api.google.analyticsRequests).toEqual([])
    },
  )

  test("another creator's channel is refused as not connected", async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId } = await connectedCreator(api)
    const other = await signIn(api, otherCreator)

    const { status, body } = await readReport(other, channelId)

    expect([status, body]).toEqual([404, { refusal: 'not_connected' }])
  })
})
