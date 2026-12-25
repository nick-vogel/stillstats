// Limits: these tests sign in and connect a channel through the fake Google server that
// start-api.ts starts, so they cannot show Google's real consent screen or the channel it grants.
// No route here reads anything from Google. The human step is Nick saving a choice of metrics on
// the Year report of his own channel on staging, once the page has its checklist, and seeing it
// again after a reload.
import type {
  YearReportMetricsAnswer,
  YearReportMetricsSavedAnswer,
} from '@creator-analytics/api-types'
import {
  memberships,
  sponsorReportFigureChoices,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'

// Emails no other test file signs in with. Test files run in parallel against one database, and
// two files that sign in the same emails in a different order deadlock on the unique email index.
const creator = { sub: '306781', email: 'year-reporter@example.com', name: 'A Year Reporter' }
const otherCreator = {
  sub: '406781',
  email: 'other-year-reporter@example.com',
  name: 'Another Year Reporter',
}
const channelMember = {
  sub: '506781',
  email: 'year-report-member@example.com',
  name: 'A Year Report Member',
}

// Written out, not read from the API types, so a metric renamed, moved or dropped there fails here.
const everyMetricInOrder = [
  'estimatedRevenue',
  'engagedViews',
  'estimatedMinutesWatched',
  'rpm',
  'views',
  'netSubscribers',
  'averageViewDuration',
  'averageViewPercentage',
  'likes',
  'comments',
  'shares',
  'subscribersGained',
]

const notConnected = { status: 404, body: { refusal: 'not_connected' } }

async function connectedCreator(api: StartedApi) {
  const browser = await signIn(api, creator)
  return { browser, channelId: await seedChannel(api, browser, 'UC-year-report') }
}

async function readChoice(browser: Browser, channelId: string) {
  const response = await browser.fetch(`/api/channels/${channelId}/year-report-metrics`)
  return { status: response.status, body: (await response.json()) as YearReportMetricsAnswer }
}

async function putChoice(browser: Browser, channelId: string, body: unknown) {
  const response = await browser.fetch(`/api/channels/${channelId}/year-report-metrics`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { status: response.status, body: (await response.json()) as YearReportMetricsSavedAnswer }
}

/**
 * A membership with a role other than owner. The role column has no database check, so the test
 * inserts one as the worker would, as sponsor-report.test.ts does.
 */
async function addMember(
  web: WebDatabase,
  worker: WorkerDatabase,
  channelId: string,
  email: string,
): Promise<void> {
  const userId = await userIdOf(web, email)
  await worker.forChannel(channelId, (scope) =>
    scope.sql.insert(memberships).values({ channelId, userId, role: 'member' as 'owner' }),
  )
}

describe("seam 1: the Year report's metric choice, stored for the channel", () => {
  test('a channel with no stored choice answers as having none, apart from one that chose the three defaults', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const defaults = ['estimatedRevenue', 'engagedViews', 'estimatedMinutesWatched']

    const before = await readChoice(browser, channelId)
    await putChoice(browser, channelId, { metrics: defaults })
    const after = await readChoice(browser, channelId)

    expect(before).toEqual({ status: 200, body: { metrics: null } })
    expect(after).toEqual({ status: 200, body: { metrics: defaults } })
  })

  test('a saved choice reads back in the fixed order, each metric once, and a later one replaces it', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    const saved = await putChoice(browser, channelId, {
      metrics: ['likes', 'views', 'estimatedRevenue', 'likes'],
    })
    const read = await readChoice(browser, channelId)
    const replaced = await putChoice(browser, channelId, { metrics: ['shares'] })
    const readAgain = await readChoice(browser, channelId)

    const inOrder = { status: 200, body: { metrics: ['estimatedRevenue', 'views', 'likes'] } }
    expect(saved).toEqual(inOrder)
    expect(read).toEqual(inOrder)
    expect(replaced).toEqual({ status: 200, body: { metrics: ['shares'] } })
    expect(readAgain).toEqual({ status: 200, body: { metrics: ['shares'] } })
  })

  test('a choice of all twelve metrics is stored, so the database holds the same set as the API', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)

    const saved = await putChoice(browser, channelId, {
      metrics: [...everyMetricInOrder].reverse(),
    })

    expect(saved).toEqual({ status: 200, body: { metrics: everyMetricInOrder } })
    expect(await readChoice(browser, channelId)).toEqual(saved)
  })

  test("a channel's other member reads the owner's choice and writes one the owner reads", async ({
    web,
    worker,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const member = await signIn(api, channelMember)
    await addMember(web, worker, channelId, channelMember.email)
    await putChoice(browser, channelId, { metrics: ['views', 'likes'] })

    const readByMember = await readChoice(member, channelId)
    const savedByMember = await putChoice(member, channelId, { metrics: ['comments'] })
    const readByOwner = await readChoice(browser, channelId)

    expect(readByMember).toEqual({ status: 200, body: { metrics: ['views', 'likes'] } })
    expect(savedByMember).toEqual({ status: 200, body: { metrics: ['comments'] } })
    expect(readByOwner).toEqual({ status: 200, body: { metrics: ['comments'] } })
  })

  test('a creator who is no member of the channel gets not_connected for the read and the write, and changes nothing', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    await putChoice(browser, channelId, { metrics: ['views'] })
    const other = await signIn(api, otherCreator)
    const otherChannelId = await seedChannel(api, other, 'UC-other-year-report')
    await putChoice(other, otherChannelId, { metrics: ['shares'] })

    expect(await readChoice(other, channelId)).toEqual(notConnected)
    expect(await putChoice(other, channelId, { metrics: ['comments'] })).toEqual(notConnected)
    expect(await readChoice(other, 'not-a-channel')).toEqual(notConnected)
    expect(await putChoice(other, 'not-a-channel', { metrics: ['comments'] })).toEqual(notConnected)

    expect((await readChoice(browser, channelId)).body).toEqual({ metrics: ['views'] })
    expect((await readChoice(other, otherChannelId)).body).toEqual({ metrics: ['shares'] })
  })

  test('a read and a write that answered while signed in each answer 401 once signed out', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    expect((await putChoice(browser, channelId, { metrics: ['views'] })).status).toBe(200)
    expect((await readChoice(browser, channelId)).status).toBe(200)
    await browser.postJson('/api/auth/sign-out', {})

    const signedOut = { status: 401, body: { error: 'unauthenticated' } }
    expect(await readChoice(browser, channelId)).toEqual(signedOut)
    expect(await putChoice(browser, channelId, { metrics: ['views'] })).toEqual(signedOut)
  })

  test.for([
    ['an empty list', { metrics: [] }],
    ['an unknown name', { metrics: ['views', 'impressions'] }],
    ['an extra key', { metrics: ['views'], year: 2026 }],
    ['malformed JSON', '{"metrics": ["views"'],
    ['no body', ''],
  ] as const)(
    'a choice with %s is refused with invalid_metric, and the stored one stays as it was',
    async ([, body], { web }) => {
      const api = await startApi(web)
      const { browser, channelId } = await connectedCreator(api)
      await putChoice(browser, channelId, { metrics: ['views', 'likes'] })

      const refused = await putChoice(browser, channelId, body)

      expect(refused).toEqual({ status: 400, body: { error: 'invalid_metric' } })
      expect((await readChoice(browser, channelId)).body).toEqual({ metrics: ['views', 'likes'] })
    },
  )

  test("the Year report's choice and the sponsor report's own leave each other as they were", async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api)
    const userId = await userIdOf(web, creator.email)
    const sponsorFigures = () =>
      web.asUser(userId, (tx) =>
        tx.sql
          .select({ figures: sponsorReportFigureChoices.figures })
          .from(sponsorReportFigureChoices),
      )
    const putSponsorFigures = (figures: string[]) =>
      browser.fetch(`/api/channels/${channelId}/sponsor-figures`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ figures }),
      })
    await putSponsorFigures(['shares', 'comments'])

    await putChoice(browser, channelId, { metrics: ['estimatedRevenue', 'likes'] })
    expect(await sponsorFigures()).toEqual([{ figures: ['comments', 'shares'] }])

    await putSponsorFigures(['views'])
    expect((await readChoice(browser, channelId)).body).toEqual({
      metrics: ['estimatedRevenue', 'likes'],
    })
  })
})
