// Limits: these tests stand in for Google with packages/fake-google, which answers at once, so they
// cannot show how long Google's real uploads read takes (5.0 s for a channel of a few hundred uploads in
// the baseline, docs/performance/baseline.md) or how often a creator meets a kept list. The staging
// cold-cache walk, rerun with the channel's cache aged past 6 hours, measures that, and Nick reading
// his own channel on the deployed product shows the list it answers.

import type { WebDatabase } from '@creator-analytics/database'
import { readCache } from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import type { FakeUpload } from '@creator-analytics/fake-google'
import { sweepExpiredCache } from '@creator-analytics/youtube-gateway'
import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'

// Emails no other test file signs in with, so parallel files never deadlock on the email index.
const creator = { sub: '3217001', email: 'kept-uploads@example.com', name: 'Kept Uploads' }

const noonToday = new Date('2026-10-07T19:00:00Z')
const hourMs = 60 * 60 * 1000

function upload(n: number): FakeUpload {
  return {
    videoId: `kept-${n}`,
    title: `Kept ${n}`,
    publishedAt: new Date(Date.UTC(2026, 8, n, 15)).toISOString(),
    duration: 'PT2M',
  }
}

async function connectedCreator(web: WebDatabase, api: StartedApi, uploads: FakeUpload[]) {
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-kept')
  api.google.setChannel('UC-kept', { createdAt: '2020-01-01T00:00:00Z', uploads })
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('expected a connected channel')
  const userId = await userIdOf(web, creator.email)
  const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
  return { browser, channelId, runScope }
}

/** Holds every later YouTube API request until `release` is called. */
function holdGoogle(api: StartedApi): { release(): void } {
  let release!: () => void
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  api.google.onYouTubeApiRequest(() => released)
  return {
    release() {
      api.google.onYouTubeApiRequest(null)
      release()
    },
  }
}

function playlistReads(api: StartedApi): number {
  return api.google.dataApiRequests.filter(({ pathname }) => pathname.endsWith('/playlistItems'))
    .length
}

function videoIdsOf(result: { ok: boolean; value?: { uploads: { videoId: string }[] } }) {
  return result.ok ? result.value?.uploads.map(({ videoId }) => videoId) : result
}

describe('the uploads list is kept for 23 hours and refreshed after 6', () => {
  // The sweep runs by hand at the time its schedule would ('0 * * * *', `cacheSweep`), so this
  // shows what one hourly run leaves in the table, never how late pg-boss starts a run on main-box.
  test('an uploads list no read replaces has left the table 24 hours after its read, with the sweep run on the hour', async ({
    web,
    worker,
    clock,
  }) => {
    const tenPastNoon = new Date('2026-10-07T19:10:00Z')
    clock.set(tenPastNoon)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(web, api, [upload(1)])
    await api.gateway.readScoped(runScope, channelId, 'uploads', {})

    // The last run on the hour inside the 24 hours: 23 hours 50 minutes after the read.
    clock.set(new Date(tenPastNoon.getTime() + 24 * hourMs - 10 * 60 * 1000))
    await worker.asSystem((tx) => sweepExpiredCache(tx))
    clock.set(new Date(tenPastNoon.getTime() + 24 * hourMs))
    const rows = await runScope((tx) => tx.sql.select({ key: readCache.key }).from(readCache))

    expect(rows.filter(({ key }) => key.startsWith('uploads'))).toEqual([])
  })

  test('past its 6 hours, the uploads list answers from the cache without waiting on Google, and one refresh in the background replaces it', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(web, api, [upload(1)])
    await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    api.google.setChannel('UC-kept', {
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [upload(1), upload(2)],
    })

    clock.advance(7 * hourMs)
    const google = holdGoogle(api)
    const kept = await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    google.release()
    await api.gateway.refreshesSettled()
    const refreshed = await api.gateway.readScoped(runScope, channelId, 'uploads', {})

    expect(kept).toMatchObject({ ok: true, fromCache: true, fetchedAt: noonToday })
    expect(videoIdsOf(kept)).toEqual(['kept-1'])
    expect(refreshed).toMatchObject({
      ok: true,
      fromCache: true,
      fetchedAt: new Date(noonToday.getTime() + 7 * hourMs),
    })
    expect(videoIdsOf(refreshed)).toEqual(['kept-1', 'kept-2'])
  })

  test('reads past the window that arrive together start one refresh, so a kept list costs no more quota than a miss', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(web, api, [upload(1)])
    await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    const coldReads = playlistReads(api)

    clock.advance(7 * hourMs)
    const google = holdGoogle(api)
    // As a page load sends its reads: the summary, the list and the detail at once.
    const kept = await Promise.all([
      api.gateway.readScoped(runScope, channelId, 'uploads', {}),
      api.gateway.readScoped(runScope, channelId, 'uploads', {}),
      api.gateway.readScoped(runScope, channelId, 'uploads', {}),
    ])
    google.release()
    await api.gateway.refreshesSettled()

    expect(kept.map((result) => result.ok && result.fromCache)).toEqual([true, true, true])
    expect(playlistReads(api)).toBe(2 * coldReads)
  })

  // ADR 0025: each per-video read is keyed on its batch's video ids, so the load that answers the
  // kept list reads them for the old ids, and the load after the refresh reads them for the new.
  test('after a new upload, the load after the refresh reads the per-video batches once more, and no other read', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(web, api, [upload(1)])
    const path = `/api/channels/${channelId}/videos?window=lifetime`
    const load = async () => {
      const start = api.google.analyticsRequests.length
      expect((await browser.fetch(path)).status).toBe(200)
      await api.gateway.refreshesSettled()
      return api.google.analyticsRequests
        .slice(start)
        .map((query) => ({ dimensions: query.get('dimensions'), filters: query.get('filters') }))
    }
    await load()
    api.google.setChannel('UC-kept', {
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [upload(1), upload(2)],
    })

    clock.advance(7 * hourMs)
    await load()
    const afterRefresh = await load()
    const next = await load()

    expect(afterRefresh).toEqual([
      { dimensions: 'video', filters: 'video==kept-1,kept-2' },
      { dimensions: 'video,creatorContentType', filters: 'video==kept-1,kept-2' },
    ])
    expect(next).toEqual([])
  })

  test('a failed Analytics gate spends no Data API request refreshing an uploads list past its 6 hours', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(web, api, [upload(1)])
    await api.gateway.readScoped(runScope, channelId, 'uploads', {})

    clock.advance(7 * hourMs)
    api.google.failAnalytics(500)
    const before = api.google.dataApiRequests.length
    const [totals, kept] = await api.gateway.readManyScoped(
      runScope,
      channelId,
      [
        { name: 'channelTotals', request: { startDate: '2026-09-10', endDate: '2026-10-03' } },
        { name: 'uploads', request: {} },
      ] as const,
      { gateMiss: 'channelTotals' },
    )
    await api.gateway.refreshesSettled()

    expect(totals).toEqual({ ok: false, refusal: 'google_failed' })
    expect(kept).toMatchObject({ ok: true, fromCache: true, fetchedAt: noonToday })
    expect(api.google.dataApiRequests.length - before).toBe(0)
  })

  test('a refresh Google does not answer leaves the kept list answering, logs its refusal, and the next read tries again', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(web, api, [upload(1)])
    await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    const coldReads = playlistReads(api)

    clock.advance(7 * hourMs)
    api.google.dropDataApi('/youtube/v3/playlistItems')
    const first = await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    await api.gateway.refreshesSettled()
    const second = await api.gateway.readScoped(runScope, channelId, 'uploads', {})
    await api.gateway.refreshesSettled()

    expect([first, second]).toMatchObject([
      { ok: true, fromCache: true, fetchedAt: noonToday },
      { ok: true, fromCache: true, fetchedAt: noonToday },
    ])
    expect(playlistReads(api)).toBe(3 * coldReads)
    expect(
      api.logs.filter((line) =>
        line.includes('A read past its cache window was not refreshed, google_failed'),
      ),
    ).toHaveLength(2)
  })

  test('a refresh whose database scope fails is reported, and the kept list still answered', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId, runScope } = await connectedCreator(web, api, [upload(1)])
    await api.gateway.readScoped(runScope, channelId, 'uploads', {})

    clock.advance(7 * hourMs)
    const scopeFailure = new Error('refresh scope down')
    let scopes = 0
    // The kept answer's own lookup is the first scope; every scope after it is the refresh's.
    const failingAfterLookup: typeof runScope = (work) => {
      scopes += 1
      return scopes === 1 ? runScope(work) : Promise.reject(scopeFailure)
    }
    const kept = await api.gateway.readScoped(failingAfterLookup, channelId, 'uploads', {})
    await api.gateway.refreshesSettled()

    expect(kept).toMatchObject({ ok: true, fromCache: true, fetchedAt: noonToday })
    expect(api.reporter.reports).toContainEqual(
      expect.objectContaining({
        message: 'A read past its cache window failed to refresh',
        error: scopeFailure,
        context: { channelId, reads: 'uploads' },
      }),
    )
  })
})
