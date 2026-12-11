// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) that answers the
// days and the earlier range a test gives it whatever the window, so a test's days stand for the
// range the API resolves. They read a chart's points through its slider, whose live region reads
// the hover card at a point, and its heading, neither of which needs layout. happy-dom lays nothing
// out and TanStack Charts draws nothing here, so no test shows the line's shape or that the charts
// card keeps its height in Running total mode: the browser walk (`pnpm test:browser`) measures the
// card against its placeholder in Chrome at 1440px and 375px. Nick checks the look at /app with the
// flag on in staging.

import { addDays, type ChannelDay, type ChannelSummaryEarlier } from '@creator-analytics/api-types'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { readingAt } from './chart-reading.ts'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

/** Every flag the summary's charts and their earlier line need. */
const chartFlags = {
  release_card_comparison: true,
  release_summary_rhythm: true,
  release_chart_grouping: true,
  release_chart_toggles: true,
}

/**
 * `count` days from `from`, each 10 engaged views earning `revenueOf(index)` dollars, with 100
 * impressions at a CTR of `ctrOf(index)`.
 */
function daysOf(
  from: string,
  count: number,
  revenueOf: (index: number) => number,
  ctrOf: (index: number) => number = () => 0.05,
): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => ({
    day: addDays(from, index),
    engagedViews: 10,
    views: 20,
    estimatedMinutesWatched: 60,
    estimatedRevenue: revenueOf(index),
    estimatedAdRevenue: revenueOf(index),
    estimatedRedPartnerRevenue: 0,
    impressions: 100,
    ctr: ctrOf(index),
  }))
}

function earlierOver(daily: ChannelDay[]): ChannelSummaryEarlier {
  return {
    from: daily[0]?.day ?? '',
    to: daily.at(-1)?.day ?? '',
    totals: {
      engagedViews: 1000,
      views: 1200,
      estimatedMinutesWatched: 600,
      subscribersGained: 40,
      averageViewDuration: 200,
      revenue: { refusal: 'consent_missing' },
    },
    daily,
  }
}

/**
 * The fake API for a paid channel with revenue consent and its stored history, answering `days`
 * and the earlier range's `earlierDays`, with `flags` over every chart flag on.
 */
function ratesApi(
  days: ChannelDay[],
  earlierDays: ChannelDay[],
  flags: Record<string, boolean> = {},
): FakeApi {
  const api = installFakeApi({})
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, ...chartFlags, ...flags },
  }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-09-01T00:00:00.000Z',
  }))
  api.summaryDays = days
  api.summaryEarlier = earlierOver(earlierDays)
  api.summaryRevenue = {
    estimatedRevenue: 100,
    estimatedAdRevenue: 100,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 100,
  }
  api.summaryHistory = {
    impressions: days.length * 100,
    ctr: 0.05,
    firstDay: days[0]?.day ?? '',
    newestDay: days.at(-1)?.day ?? '',
  }
  return api
}

async function render(address: string): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

describe("the summary's RPM and CTR charts in Running total with release_chart_grouping on (stillstats#382)", () => {
  // Seven days from Monday 28 September, day k earning k dollars over 10 engaged views, an RPM of
  // 100k, at a CTR of k%; the seven before them earning 2k dollars, an RPM of 200k, at 2k%.
  const week = daysOf(
    '2026-09-28',
    7,
    (index) => index + 1,
    (index) => (index + 1) / 100,
  )
  const earlierWeek = daysOf(
    '2026-09-21',
    7,
    (index) => 2 * (index + 1),
    (index) => (2 * (index + 1)) / 100,
  )

  test("by day, each RPM point and its earlier point are the day's own RPM, as daily", async () => {
    ratesApi(week, earlierWeek)
    const daily = await render('?window=last7&chart=daily&card=rpm')
    const dailyReading = await readingAt(daily, 'RPM', 2)
    rendered?.unmount()
    ratesApi(week, earlierWeek)
    const runningTotal = await render('?window=last7&chart=aggregate&card=rpm')

    // Day 3: $3 over 10 engaged views, against the earlier day 3's $6. To date it would be $200.
    expect([dailyReading, await readingAt(runningTotal, 'RPM by day', 2)]).toEqual([
      'RPM $300.00, Previous 7 days $600.00',
      'RPM $300.00, Previous 7 days $600.00',
    ])
  })

  test("by day, each CTR point and its earlier point are the day's own CTR, as daily", async () => {
    ratesApi(week, earlierWeek)
    const container = await render('?window=last7&chart=aggregate&card=ctr')

    // Day 3 at 3%, the earlier day 3 at 6%. To date they would be 2% and 4%.
    expect(await readingAt(container, 'Click-through rate by day', 2)).toBe(
      'CTR 3.0%, Previous 7 days 6.0%',
    )
  })

  // Wednesday 2 September to Tuesday 29 September, 28 days: a partial first week of 5 days, three
  // whole weeks, and a partial last week of 2. Day k earns k dollars at k%, and the earlier day k
  // 2k dollars at 2k%.
  const month = daysOf(
    '2026-09-02',
    28,
    (index) => index + 1,
    (index) => (index + 1) / 100,
  )
  const earlierMonth = daysOf(
    '2026-08-05',
    28,
    (index) => 2 * (index + 1),
    (index) => (2 * (index + 1)) / 100,
  )

  test("under Week, each RPM point and its earlier point are the week's own RPM, as daily", async () => {
    ratesApi(month, earlierMonth)
    const container = await render('?window=last28&group=week&chart=aggregate&card=rpm')

    // Days 6 to 12 earn $63 over 70 engaged views; to date it would be $78 over 120.
    expect(await readingAt(container, 'RPM by week', 1)).toBe(
      'RPM $900.00, Previous 28 days $1,800.00',
    )
  })

  test("under Week, each CTR point and its earlier point are the week's own CTR, as daily", async () => {
    ratesApi(month, earlierMonth)
    const container = await render('?window=last28&group=week&chart=aggregate&card=ctr')

    // Days 6 to 12 at 6% to 12% over 100 impressions each: 9%. To date it would be 6.5%.
    expect(await readingAt(container, 'Click-through rate by week', 1)).toBe(
      'CTR 9.0%, Previous 28 days 18.0%',
    )
  })
})

describe("a video's RPM chart in Running total with release_chart_grouping on (stillstats#382)", () => {
  test("each point is the day's own RPM, as daily", async () => {
    const api = installFakeApi({})
    api.clientSettings = {
      ...api.clientSettings,
      flags: {
        ...api.clientSettings.flags,
        release_chart_toggles: true,
        release_chart_grouping: true,
      },
    }
    api.channels = api.channels.map((channel) => ({
      ...channel,
      revenueConsentedAt: '2026-10-01T00:00:00.000Z',
    }))
    const earning = (day: string, estimatedRevenue: number) => ({
      day,
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      estimatedRevenue,
      estimatedAdRevenue: estimatedRevenue,
      estimatedRedPartnerRevenue: 0,
    })
    api.days = [earning('2026-10-03', 3), earning('2026-10-04', 2.48)]
    api.detailRevenue = {
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 5.48,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
    }
    const container = await render('videos/video-1?chart=aggregate&card=rpm')

    // $2.48 over 600 engaged views. To date it would be $5.48 over 1,200, $4.57.
    expect(await readingAt(container, 'RPM by day', -1)).toBe('RPM $4.13')
  })
})
