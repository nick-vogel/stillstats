// Limits: these playlist pages are scripted. Only Nick reading his own channel on the deployed
// product can show whether Google sends these sequences for a real uploads playlist.
import { once } from 'node:events'
import { createServer } from 'node:http'
import { expect, onTestFinished } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import { createLogger } from '../../../../packages/reporter/src/index.ts'
import { createYouTubeGateway } from '../../../../packages/youtube-gateway/src/index.ts'

const rows = (start: number) =>
  Array.from({ length: 50 }, (_, i) => ({
    id: `item-${start + i}`,
    snippet: { position: start + i },
    contentDetails: { videoId: `video-${start + i}` },
  }))

const first = rows(0)
const duplicates = [first, first, first, first, first]

for (const { name, pages, total, repeat } of [
  { name: 'overlap', pages: [first, rows(10), rows(20), []], total: 152, repeat: true },
  { name: 'overlap refresh', pages: [first, rows(10), rows(20), []], total: 152, repeat: true },
  { name: 'fifth terminal', pages: [...duplicates, first], total: 152, repeat: false },
  { name: 'fifth repeated token', pages: [...duplicates, []], total: 50, repeat: true },
]) {
  test(name, async ({ web, clock }) => {
    clock.set(new Date('2026-10-07T19:00:00Z'))
    const api = await startApi(web)
    const creator = { sub: '3217001', email: 'pagination@example.com', name: 'Pagination' }
    const browser = await signIn(api, creator)
    api.google.pickChannel('UC-sample')
    api.google.setChannel('UC-sample', { createdAt: '2020-01-01T00:00:00Z', uploads: [] })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected a connected channel')
    const userId = await userIdOf(web, creator.email)
    let calls = 0
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      response.setHeader('content-type', 'application/json')
      if (url.pathname.endsWith('/channels')) {
        const contentDetails = { relatedPlaylists: { uploads: 'playlist' } }
        response.end(JSON.stringify({ items: [{ contentDetails }] }))
      } else if (url.pathname.endsWith('/playlistItems')) {
        const i = Number(url.searchParams.get('pageToken') ?? 0)
        const next = i + 1 < pages.length ? String(i + 1) : repeat ? String(i) : undefined
        response.end(
          JSON.stringify({
            items: pages[i],
            nextPageToken: ++calls <= 16 ? next : undefined,
            pageInfo: { totalResults: total },
          }),
        )
      } else {
        response.end(JSON.stringify({ items: [] }))
      }
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    onTestFinished(() => {
      server.closeAllConnections()
      server.close()
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('expected a port')
    const root = `http://127.0.0.1:${address.port}/`
    const gateway = createYouTubeGateway({
      vault: api.vault,
      rootUrls: { data: root, analytics: root, reporting: root },
      logger: createLogger(() => {}),
    })
    const read = async () => {
      const result = await gateway.readScoped(
        (work) => web.asUser(userId, work),
        channelId,
        'uploads',
        {},
      )
      return result.ok
        ? { count: result.value.uploads.length, cached: result.fromCache }
        : result.refusal
    }
    if (name === 'overlap refresh') {
      const uploads = Array.from({ length: 152 }, (_, i) => ({
        videoId: `video-${i}`,
        title: `Sample ${i}`,
        publishedAt: '2025-01-01T00:00:00Z',
        duration: 'PT2M',
      }))
      api.google.setChannel('UC-sample', { createdAt: '2020-01-01T00:00:00Z', uploads })
      const initial = await api.gateway.readScoped(
        (work) => web.asUser(userId, work),
        channelId,
        'uploads',
        {},
      )
      expect(initial.ok && initial.value.uploads.length).toBe(152)
      clock.advance(7 * 60 * 60 * 1000)
      const stale = await read()
      await gateway.refreshesSettled()
      const after = await read()
      await gateway.refreshesSettled()
      expect({ stale, after, calls }).toEqual({
        stale: { count: 152, cached: true },
        after: { count: 152, cached: true },
        calls: 2 * pages.length,
      })
      return
    }
    const miss = await read()
    const retry = await read()
    expect({ miss, retry, calls }).toEqual({
      miss: 'google_failed',
      retry: 'google_failed',
      calls: 2 * pages.length,
    })
  })
}
