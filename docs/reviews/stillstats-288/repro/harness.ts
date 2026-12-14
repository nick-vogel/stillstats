import type { Browser } from '../../../../apps/api/test/browser.ts'
import { channelsOf, connect, signIn } from '../../../../apps/api/test/flows.ts'
import type { StartedApi } from '../../../../apps/api/test/start-api.ts'
import type { ChannelSummaryAnswer } from '../../../../packages/api-types/src/index.ts'
import type { FakeChannel } from '../../../../packages/fake-google/src/index.ts'

// An email no other test file signs in with, as `channel-summary.test.ts` asks of each file.
const creator = { sub: '288001', email: 'breaker-288@example.com', name: 'A Breaker' }

/** Noon on 2026-10-07 in Pacific Time, so today is 2026-10-07 and the delay bound is 2026-10-03. */
export const noonToday = new Date('2026-10-07T19:00:00Z')

const totals = {
  engagedViews: 1200,
  views: 3400,
  estimatedMinutesWatched: 4500,
  subscribersGained: 46,
  averageViewDuration: 212,
}

const dayOf = (subscribersGained: number, subscribersLost: number) => ({
  engagedViews: 5,
  views: 9,
  estimatedMinutesWatched: 12,
  subscribersGained,
  subscribersLost,
  averageViewDuration: 80,
})

/**
 * A channel created on 2026-09-28 whose every-format days hold 2026-10-04 and 2026-10-05, and whose
 * Shorts hold the days given. The fake answers a day only up to `setLastProcessedDay`.
 */
export function channelOf(shortsDays: string[], createdAt = '2026-09-28T19:00:00Z'): FakeChannel {
  return {
    createdAt,
    uploads: [],
    totals,
    days: { '2026-10-04': dayOf(4, 1), '2026-10-05': dayOf(2, 5) },
    formats: {
      shorts: { totals, days: Object.fromEntries(shortsDays.map((day) => [day, dayOf(1, 0)])) },
    },
  }
}

export async function connectedCreator(api: StartedApi, fakeChannel: FakeChannel) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-breaker-288')
  api.google.setChannel('UC-breaker-288', fakeChannel)
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('The creator has no connected channel')
  return { browser, channelId }
}

export async function readSummary(
  browser: Browser,
  channelId: string,
  query: Record<string, string>,
) {
  const response = await browser.fetch(
    `/api/channels/${channelId}/summary?${new URLSearchParams(query)}`,
  )
  return {
    status: response.status,
    serverTiming: response.headers.get('server-timing') ?? '',
    body: (await response.json()) as ChannelSummaryAnswer,
  }
}

/** The Analytics queries for every format's six day by day metrics, with no filter. */
export function everyFormatDayQueriesOf(api: StartedApi) {
  return api.google.analyticsRequests.filter(
    (query) =>
      query.get('dimensions') === 'day' &&
      query.get('metrics') ===
        'engagedViews,views,estimatedMinutesWatched,subscribersGained,subscribersLost,averageViewDuration' &&
      !query.has('filters'),
  )
}

export const daysOf = (rows: { day: string }[] | undefined) => rows?.map(({ day }) => day)
