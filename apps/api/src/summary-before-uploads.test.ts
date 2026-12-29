// Limits: these tests stand in for Google with packages/fake-google and hold its playlist answer by
// hand, so they show which answer waits on the playlist and how often it is read, never how long
// Google's real one takes. Nick opening a channel for the first time in 23 hours on the deployed
// product shows the wait itself: the numbers first, then the markers.

import type { ChannelSummaryAnswer, SummaryUploadsAnswer } from '@creator-analytics/api-types'
import {
  connections,
  quotaUsage,
  reachHistory,
  reachHistoryDays,
  readCache,
  type WebDatabase,
} from '@creator-analytics/database'
import { subscribeOwner, test } from '@creator-analytics/database/testing'
import type { FakeChannel, FakeUpload } from '@creator-analytics/fake-google'
import { createLogger } from '@creator-analytics/reporter'
import { createYouTubeGateway } from '@creator-analytics/youtube-gateway'
import { eq, like } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'

const creator = { sub: '3217883', email: 'numbers-first@example.com', name: 'Numbers First' }

// Noon on 2026-10-07 in Pacific Time, so today is 2026-10-07.
const noonToday = new Date('2026-10-07T19:00:00Z')

const metrics = { engagedViews: 10, views: 10, averageViewPercentage: 50, subscribersGained: 0 }

function upload(videoId: string, day: string, creatorContentType: string): FakeUpload {
  return {
    videoId,
    title: `Title of ${videoId}`,
    publishedAt: `${day}T18:00:00Z`,
    creatorContentType,
    metrics,
  } as FakeUpload
}

const channel: FakeChannel = {
  createdAt: '2019-03-01T06:00:00Z',
  uploads: [
    upload('v-video', '2026-10-02', 'videoOnDemand'),
    upload('v-short', '2026-10-03', 'shorts'),
  ],
  totals: { engagedViews: 1200, views: 3400, estimatedMinutesWatched: 4500 },
}

async function connectedCreator(api: StartedApi, web: WebDatabase) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-numbers-first')
  api.google.setChannel('UC-numbers-first', channel)
  api.google.setLastProcessedDay('2026-10-04')
  const channelId = await seedChannel(api, browser, 'UC-numbers-first')
  const userId = await userIdOf(web, creator.email)
  const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
  return { browser, channelId, runScope }
}

async function readSummary(browser: Browser, channelId: string, query: Record<string, string>) {
  const search = new URLSearchParams({ window: 'last7', ...query })
  const response = await browser.fetch(`/api/channels/${channelId}/summary?${search}`)
  return { status: response.status, body: (await response.json()) as ChannelSummaryAnswer }
}

const whenCached = { uploads: 'when-cached' }

/** Asks for the uploads alone, as the page does for its markers once the numbers show. */
async function readMarkers(
  browser: Browser,
  channelId: string,
  query: Record<string, string> = {},
) {
  const search = new URLSearchParams({ window: 'last7', ...query, uploads: 'only' })
  const response = await browser.fetch(`/api/channels/${channelId}/summary?${search}`)
  return { status: response.status, body: (await response.json()) as SummaryUploadsAnswer }
}

/**
 * Holds the playlist's answers until `release`, or for a second, so an answer that waits on the
 * playlist fails its assertion and not the test's time limit.
 */
function holdPlaylist(api: StartedApi) {
  const { promise, resolve } = Promise.withResolvers<void>()
  let released = false
  const release = () => {
    released = true
    resolve()
  }
  const timer = setTimeout(release, 1_000)
  let asked = 0
  api.google.onYouTubeApiRequest(({ pathname }) => {
    if (!pathname.endsWith('/playlistItems')) return undefined
    asked += 1
    return promise
  })
  return {
    release() {
      clearTimeout(timer)
      release()
    },
    isHeld: () => !released,
    /** The playlist requests that arrived, which the fake lists only once it answers them. */
    asked: () => asked,
  }
}

function playlistReads(api: StartedApi): number {
  return api.google.dataApiRequests.filter(({ pathname }) => pathname.endsWith('/playlistItems'))
    .length
}

/** How many requests each Google API took, the calls both requests of a page load make together. */
function googleCalls(api: StartedApi) {
  return { data: api.google.dataApiRequests.length, analytics: api.google.analyticsRequests.length }
}

function quotaOf(web: WebDatabase) {
  return web.asUser('quota-reader', (tx) =>
    tx.sql.select({ api: quotaUsage.api, units: quotaUsage.units }).from(quotaUsage),
  )
}

/** The answer less its uploads and its age, which are all the two requests may differ in. */
function numbersOf(body: ChannelSummaryAnswer) {
  const { uploads: _, uploadsPending: __, fetchedAt: ___, fromCache: ____, ...numbers } = body
  return numbers
}

describe("the channel summary's numbers before its uploads are read (stillstats#883)", () => {
  test('with no uploads list in the cache, the numbers answer while the playlist is still being read, and say the uploads are pending', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    const playlist = holdPlaylist(api)

    const first = await readSummary(browser, channelId, whenCached)
    const answeredWhileHeld = playlist.isHeld()
    playlist.release()
    await api.gateway.refreshesSettled()

    expect(first.status).toBe(200)
    expect(answeredWhileHeld).toBe(true)
    expect(first.body).toMatchObject({ engagedViews: 1200, views: 3400, uploadsPending: true })
    expect(first.body).not.toHaveProperty('uploads')
    expect(first.body.daily).toHaveLength(7)
  })

  test('the request for the markers joins the read already running, and both requests together make the Google calls and spend the quota of one', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    const whole = await readSummary(browser, channelId, {})
    const callsOfOne = googleCalls(api)
    const quotaOfOne = await quotaOf(web)
    await web.asUser(await userIdOf(web, creator.email), (tx) =>
      tx.sql.delete(readCache).where(eq(readCache.channelId, channelId)),
    )
    const playlist = holdPlaylist(api)

    const first = await readSummary(browser, channelId, whenCached)
    const second = readMarkers(browser, channelId)
    playlist.release()
    const markers = await second

    expect(first.body.uploadsPending).toBe(true)
    expect(whole.body.uploads?.map(({ id }) => id)).toEqual(['v-short', 'v-video'])
    expect(markers).toEqual({ status: 200, body: { uploads: whole.body.uploads } })
    expect(numbersOf(first.body)).toEqual(numbersOf(whole.body))
    expect(googleCalls(api)).toEqual({
      data: 2 * callsOfOne.data,
      analytics: 2 * callsOfOne.analytics,
    })
    const doubled = quotaOfOne.map(({ api: name, units }) => ({ api: name, units: 2 * units }))
    expect(await quotaOf(web)).toEqual(expect.arrayContaining(doubled))
  })

  test('with the list in the cache, the parameter changes nothing: one request answers the uploads', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    await readSummary(browser, channelId, {})
    const calls = googleCalls(api)

    const today = await readSummary(browser, channelId, {})
    const asked = await readSummary(browser, channelId, whenCached)

    expect(asked).toEqual(today)
    expect(asked.body.uploads).toHaveLength(2)
    expect(googleCalls(api)).toEqual(calls)
  })

  test('without the parameter, a summary with no list in the cache waits for it and carries its uploads', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)

    const { body } = await readSummary(browser, channelId, {})

    expect(body.uploads).toHaveLength(2)
    expect(body).not.toHaveProperty('uploadsPending')
  })

  test("a window with no upload answers an empty list once the list is read, never the pending state's missing one", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    api.google.setChannel('UC-numbers-first', { ...channel, uploads: [] })

    const first = await readSummary(browser, channelId, whenCached)
    await api.gateway.refreshesSettled()
    const second = await readSummary(browser, channelId, whenCached)

    expect(first.body).toMatchObject({ uploadsPending: true })
    expect(first.body).not.toHaveProperty('uploads')
    expect(second.body.uploads).toEqual([])
    expect(second.body).not.toHaveProperty('uploadsPending')
  })

  test.for([
    { tier: 'paid', subscription: {}, purgeDate: undefined },
    {
      tier: 'ended',
      subscription: { status: 'canceled', purgeAfter: new Date('2026-11-06T19:00:00Z') },
      purgeDate: '2026-11-06',
    },
  ])(
    "one format's summary of a channel on the $tier tier waits for the list, which decides the videos its impressions and CTR count",
    async ({ subscription, purgeDate }, { web, worker, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const { browser, channelId } = await connectedCreator(api, web)
      await subscribeOwner(web, worker, channelId, subscription)
      await worker.forChannel(channelId, async (tx) => {
        const row = { channelId, trafficSourceType: 5, day: '2026-10-03' }
        await tx.sql.insert(reachHistory).values([
          { ...row, videoId: 'v-video', impressions: 100, ctr: 0.1 },
          { ...row, videoId: 'v-short', impressions: 300, ctr: 0.02 },
        ])
        await tx.sql
          .insert(reachHistoryDays)
          .values({ channelId, day: '2026-10-03', reportCreatedAt: tx.now })
      })

      const { body } = await readSummary(browser, channelId, { ...whenCached, format: 'short' })

      expect(body.history).toMatchObject({ impressions: 300, ctr: 0.02 })
      expect(body.history?.purgeDate).toBe(purgeDate)
      expect(body.uploads?.map(({ id }) => id)).toEqual(['v-short'])
      expect(body).not.toHaveProperty('uploadsPending')
    },
  )

  test('an unknown value, or the parameter sent twice, is refused with invalid_uploads before any read', async ({
    web,
  }) => {
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)

    const unknown = await readSummary(browser, channelId, { uploads: 'never' })
    const empty = await readSummary(browser, channelId, { uploads: '' })
    const twice = await browser.fetch(
      `/api/channels/${channelId}/summary?uploads=when-cached&uploads=when-cached`,
    )

    const refused = { status: 400, body: { error: 'invalid_uploads' } }
    expect([unknown, empty, { status: twice.status, body: await twice.json() }]).toEqual([
      refused,
      refused,
      refused,
    ])
    expect(googleCalls(api)).toEqual({ data: 0, analytics: 0 })
  })

  test('an uploads read that failed leaves the numbers answered and is logged, the request for the markers does not start another, and the next summary does', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    // The playlist answers and the videos' details do not, so each read that starts is counted.
    api.google.dropDataApi('/youtube/v3/videos')

    const first = await readSummary(browser, channelId, whenCached)
    await api.gateway.refreshesSettled()
    const markers = await readMarkers(browser, channelId)
    const readsAfterMarkers = playlistReads(api)
    const again = await readSummary(browser, channelId, whenCached)
    await api.gateway.refreshesSettled()
    const waited = await readSummary(browser, channelId, {})

    expect(first).toMatchObject({ status: 200, body: { views: 3400, uploadsPending: true } })
    expect(markers).toEqual({ status: 200, body: { uploads: null } })
    expect(readsAfterMarkers).toBe(1)
    expect(again).toMatchObject({ status: 200, body: { views: 3400, uploadsPending: true } })
    expect(waited).toEqual({ status: 502, body: { refusal: 'google_failed' } })
    expect(playlistReads(api)).toBe(3)
    expect(
      api.logs.filter((line) =>
        line.includes('A read no answer waited on was refused, google_failed'),
      ),
    ).toHaveLength(2)
  })

  test("the days of a summary answered just before Pacific midnight still answer their first day's upload after it", async ({
    web,
    clock,
  }) => {
    clock.set(new Date('2026-10-08T06:59:59Z'))
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    api.google.setChannel('UC-numbers-first', {
      ...channel,
      uploads: [upload('v-first-day', '2026-09-27', 'videoOnDemand')],
    })
    api.google.setLastProcessedDay('2026-10-03')

    const { body } = await readSummary(browser, channelId, whenCached)
    await api.gateway.refreshesSettled()
    clock.advance(2_000)
    const [from = '', to = ''] = [body.daily.at(0)?.day, body.daily.at(-1)?.day]
    const byDays = await readMarkers(browser, channelId, { window: 'custom', from, to })
    const byWindow = await readMarkers(browser, channelId)
    const past = await readMarkers(browser, channelId, { window: 'custom', from, to: '2026-10-05' })

    expect([from, to]).toEqual(['2026-09-27', '2026-10-03'])
    expect(byDays.body.uploads?.map(({ id }) => id)).toEqual(['v-first-day'])
    expect(byWindow.body.uploads).toEqual([])
    expect(past).toEqual({ status: 400, body: { error: 'invalid_range' } })
    expect(playlistReads(api)).toBe(1)
  })

  test("a new channel's only day, shown before the cached last processed day moves on to it, takes no custom range, and its window answers its upload", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId, runScope } = await connectedCreator(api, web)
    api.google.setChannel('UC-numbers-first', {
      ...channel,
      createdAt: '2026-10-06T16:00:00Z',
      uploads: [upload('v-new', '2026-10-06', 'videoOnDemand')],
    })
    await api.gateway.readScoped(runScope, channelId, 'lastProcessedDay', {
      startDate: '2026-07-10',
      endDate: '2026-10-07',
    })
    api.google.setLastProcessedDay('2026-10-06')

    const { body } = await readSummary(browser, channelId, whenCached)
    const day = '2026-10-06'
    const byDays = await readMarkers(browser, channelId, { window: 'custom', from: day, to: day })
    const byWindow = await readMarkers(browser, channelId)

    expect(body.daily.map((each) => each.day)).toEqual([day])
    expect(body.lastProcessedDay < day).toBe(true)
    expect(byDays).toEqual({ status: 400, body: { error: 'invalid_range' } })
    expect(byWindow.body.uploads?.map(({ id }) => id)).toEqual(['v-new'])
  })

  test('the markers follow the visibility and the format asked for, and a list past its 6 hours answers them with no refresh', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    const hidden = { ...upload('v-hidden', '2026-10-04', 'shorts'), privacyStatus: 'unlisted' }
    api.google.setChannel('UC-numbers-first', {
      ...channel,
      uploads: [...(channel.uploads ?? []), hidden as FakeUpload],
    })
    await readSummary(browser, channelId, {})
    clock.advance(7 * 60 * 60 * 1000)

    const idsOf = async (query: Record<string, string>) =>
      (await readMarkers(browser, channelId, query)).body.uploads?.map(({ id }) => id)
    const shown = {
      public: await idsOf({}),
      all: await idsOf({ visibility: 'all' }),
      shorts: await idsOf({ format: 'short' }),
    }
    await api.gateway.refreshesSettled()

    expect(shown).toEqual({
      public: ['v-short', 'v-video'],
      all: ['v-hidden', 'v-short', 'v-video'],
      shorts: ['v-short'],
    })
    expect(playlistReads(api)).toBe(1)
  })

  test('a summary Analytics refuses at its first cached gate starts no uploads read', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId, runScope } = await connectedCreator(api, web)
    await api.gateway.readScoped(runScope, channelId, 'lastProcessedDay', {
      startDate: '2026-07-10',
      endDate: '2026-10-07',
    })
    api.google.failAnalytics(500)

    const refused = await readSummary(browser, channelId, whenCached)
    await api.gateway.refreshesSettled()

    expect(refused).toEqual({ status: 502, body: { refusal: 'google_failed' } })
    expect(playlistReads(api)).toBe(0)
  })

  test("a channel's list read for one user answers no user without a membership, and a revoked connection gets no pending answer", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, web)
    const stranger = await signIn(api, {
      sub: '4217883',
      email: 'stranger@example.com',
      name: 'A Stranger',
    })
    const playlist = holdPlaylist(api)

    const first = await readSummary(browser, channelId, whenCached)
    const strangers = await Promise.all([
      readSummary(stranger, channelId, whenCached),
      readSummary(stranger, channelId, {}),
      readMarkers(stranger, channelId),
    ])
    const heldDuringStrangers = playlist.isHeld()
    playlist.release()
    await api.gateway.refreshesSettled()
    await web.asUser(await userIdOf(web, creator.email), (tx) =>
      tx.sql
        .update(connections)
        .set({ status: 'revoked' })
        .where(eq(connections.channelId, channelId)),
    )
    const revoked = await readSummary(browser, channelId, whenCached)
    const revokedMarkers = await readMarkers(browser, channelId)

    expect(first.body.uploadsPending).toBe(true)
    expect(heldDuringStrangers).toBe(true)
    expect(strangers.map(({ body }) => body)).toEqual([
      { refusal: 'not_connected' },
      { refusal: 'not_connected' },
      { refusal: 'not_connected' },
    ])
    expect(revoked.body).toEqual({ refusal: 'connection_revoked' })
    expect(revokedMarkers.body).toEqual({ refusal: 'connection_revoked' })
  })
})

describe('a read a batch starts and does not wait on (`deferMisses`)', () => {
  const totals = { startDate: '2026-09-10', endDate: '2026-10-03' }
  const batch = [
    { name: 'channelTotals', request: totals },
    { name: 'uploads', request: {} },
  ] as const
  const deferUploads = { deferMisses: new Set(['uploads'] as const) }

  test('answers pending, keeps its answer as it was once the read ends, and reads on in scopes of its own after the caller is done', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    const playlist = holdPlaylist(api)

    const results = await api.gateway.readManyScoped(runScope, channelId, batch, deferUploads)
    const [, atFirst] = [...results]
    playlist.release()
    await api.gateway.refreshesSettled()
    const kept = await runScope((tx) =>
      tx.sql.select({ key: readCache.key }).from(readCache).where(like(readCache.key, 'uploads%')),
    )

    expect(atFirst).toEqual({ ok: false, pending: true })
    expect(results[1]).toEqual({ ok: false, pending: true })
    expect(kept).toHaveLength(1)
  })

  test('a read that found no list in the cache just before the running read stored it takes that answer, and does not ask Google again', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    const playlist = holdPlaylist(api)
    await api.gateway.readManyScoped(runScope, channelId, batch, deferUploads)

    // The cache lookup finds nothing, and its answer comes back only once the other read has ended.
    let scopes = 0
    const slowLookup: typeof runScope = async (work) => {
      scopes += 1
      const first = scopes === 1
      const answer = await runScope(work)
      if (first) {
        playlist.release()
        await api.gateway.refreshesSettled()
      }
      return answer
    }
    const joined = await api.gateway.readScoped(slowLookup, channelId, 'uploads', {})

    expect(joined).toMatchObject({ ok: true, value: { uploads: [{ videoId: 'v-video' }, {}] } })
    expect(playlistReads(api)).toBe(1)
  })

  // As the video list beside the summary: its content types wait on its gate, while the request for
  // the markers reads the same ones and ends.
  test('a read that another request started and ended while this batch waited on its gate is not asked of Google again', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    const gate = Promise.withResolvers<void>()
    const gateAsked = Promise.withResolvers<void>()
    api.google.onYouTubeApiRequest(({ pathname }) => {
      if (!pathname.endsWith('/reports')) return undefined
      gateAsked.resolve()
      return gate.promise
    })

    const gated = api.gateway.readManyScoped(runScope, channelId, batch, {
      gateMiss: 'channelTotals',
    })
    await gateAsked.promise
    const beside = await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    gate.resolve()
    const [, uploads] = await gated

    expect(beside).toMatchObject({ ok: true, fromCache: false })
    expect(uploads).toEqual(beside)
    expect(playlistReads(api)).toBe(1)
  })

  test('a read whose database scope fails is logged and reported, never an unhandled rejection, and the next read tries again', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    await api.gateway.readScoped(runScope, channelId, 'channelTotals', totals)
    const unhandled: unknown[] = []
    const onUnhandled = (error: unknown) => unhandled.push(error)
    process.on('unhandledRejection', onUnhandled)

    const scopeFailure = new Error('uploads scope down')
    let scopes = 0
    // The batch's own lookup is the first scope; every scope after it is the uploads read's.
    const failingAfterLookup: typeof runScope = (work) => {
      scopes += 1
      return scopes === 1 ? runScope(work) : Promise.reject(scopeFailure)
    }
    const [, pending] = await api.gateway.readManyScoped(
      failingAfterLookup,
      channelId,
      batch,
      deferUploads,
    )
    await api.gateway.refreshesSettled()
    await new Promise((resolve) => setImmediate(resolve))
    process.off('unhandledRejection', onUnhandled)
    const next = await api.gateway.readScoped(runScope, channelId, 'uploads', {})

    expect(pending).toEqual({ ok: false, pending: true })
    expect(unhandled).toEqual([])
    expect(api.logs.filter((line) => line.includes('A read no answer waited on'))).toHaveLength(1)
    expect(next).toMatchObject({ ok: true, fromCache: false })
  })

  test('a read that only joins takes the refusal of the read it joined, and starts none itself', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    api.google.dropDataApi('/youtube/v3/videos')
    const playlist = holdPlaylist(api)
    await api.gateway.readManyScoped(runScope, channelId, batch, deferUploads)

    const joined = api.gateway.joinScoped(runScope, channelId, 'uploads', {})
    playlist.release()

    expect(await joined).toEqual({ ok: false, refusal: 'google_failed' })
    expect(await api.gateway.joinScoped(runScope, channelId, 'uploads', {})).toBeNull()
    expect(playlistReads(api)).toBe(1)
  })

  test('a read that only joins follows the reader that takes over from a failed one, and starts none itself', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    await api.gateway.readScoped(runScope, channelId, 'channelTotals', totals)
    const playlist = holdPlaylist(api)
    // Its scopes fail once the playlist is out, so its read ends with nothing for who joined it.
    const failing: typeof runScope = (work) =>
      playlist.asked() === 0 ? runScope(work) : Promise.reject(new Error('leader scope down'))
    const leader = api.gateway.readScoped(failing, channelId, 'uploads', {}).catch(() => 'failed')
    await expect.poll(playlist.asked, { timeout: 900 }).toBe(1)

    const [, pending] = await api.gateway.readManyScoped(runScope, channelId, batch, deferUploads)
    const joined = api.gateway.joinScoped(runScope, channelId, 'uploads', {})
    // The join's own cache lookup is one scope, over by the time another read's has run.
    await api.gateway.joinScoped(runScope, channelId, 'channelTotals', totals)
    playlist.release()

    expect(await leader).toBe('failed')
    expect(pending).toEqual({ ok: false, pending: true })
    expect(await joined).toMatchObject({
      ok: true,
      value: { uploads: [{ videoId: 'v-video' }, {}] },
    })
    expect(playlistReads(api)).toBe(2)
  })

  test('at another API process, which cannot see the running read, a read that only joins answers nothing and asks Google nothing, and any other reads the list once more', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(api, web)
    const other = createYouTubeGateway({
      vault: api.vault,
      rootUrls: {
        data: api.google.youtubeRootUrl,
        analytics: api.google.youtubeRootUrl,
        reporting: api.google.youtubeRootUrl,
      },
      logger: createLogger(() => {}),
    })
    const playlist = holdPlaylist(api)

    await api.gateway.readManyScoped(runScope, channelId, batch, deferUploads)
    const joined = await other.joinScoped(runScope, channelId, 'uploads', {})
    const askedAfterJoin = playlist.asked()
    const there = other.readScoped(runScope, channelId, 'uploads', {})
    await expect.poll(playlist.asked, { timeout: 900 }).toBe(2)
    playlist.release()
    const answered = await there
    await api.gateway.refreshesSettled()
    const cached = await other.joinScoped(runScope, channelId, 'uploads', {})

    expect(joined).toBeNull()
    expect(askedAfterJoin).toBe(1)
    expect(answered).toMatchObject({ ok: true, fromCache: false })
    expect(cached).toMatchObject({ ok: true, fromCache: true })
    expect(playlistReads(api)).toBe(2)
  })
})
