import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AppBootstrap, ClientSettingsAnswer } from '@creator-analytics/api-types'
import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn } from '../test/flows.ts'
import { startApi, webRootWithIndex } from '../test/start-api.ts'

const creator = {
  sub: '2091001',
  email: 'web-entry@example.com',
  name: 'Creator <"Entry"> & Co',
}
const outsider = {
  sub: '2091002',
  email: 'web-entry-outsider@example.com',
  name: 'Outsider',
}
const youtubeChannelId = 'UC-web-entry'

const fullIndexHtml = [
  '<!doctype html>',
  '<html lang="en">',
  '<head><meta charset="utf-8"><title>Stillstats</title></head>',
  '<body><div id="root"></div><script type="module" src="/app/assets/index.js"></script></body>',
  '</html>',
].join('')

function decodeEntities(value: string): string {
  return value
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
}

function readMetaJson<T>(html: string, name: string): T | null {
  const match = new RegExp(`<meta name="${name}" content="([^"]*)">`).exec(html)
  if (!match?.[1]) return null
  return JSON.parse(decodeEntities(match[1])) as T
}

function preloadHrefsOf(html: string): string[] {
  const hrefs: string[] = []
  for (const match of html.matchAll(
    /<link rel="preload" href="([^"]*)" as="fetch" crossorigin="use-credentials">/g,
  )) {
    if (match[1]) hrefs.push(decodeEntities(match[1]))
  }
  return hrefs
}

async function webRootWithFullIndex() {
  const webRoot = await webRootWithIndex()
  await writeFile(join(webRoot, 'index.html'), fullIndexHtml)
  await mkdir(join(webRoot, 'assets'), { recursive: true })
  await writeFile(join(webRoot, 'assets', 'index-abc123.js'), 'export {}')
  return webRoot
}

describe('web app entry HTML bootstrap and preloads', () => {
  test('serves signed-out /app/ with private no-store cache headers, embedded meta payloads, zero inline scripts, and no API preloads', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })

    const response = await fetch(`${api.origin}/app/`)
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(response.headers.get('vary')).toContain('Cookie')
    // Zero inline <script> tags so strict CSP (`script-src 'self'`) never trips.
    expect(html.match(/<script\b(?![^>]*\bsrc=)/g) ?? []).toEqual([])
    expect(readMetaJson<ClientSettingsAnswer>(html, 'stillstats-client-settings')).toEqual({
      environment: 'production',
      version: null,
      commit: null,
      releasePath: null,
      openPanelClientId: null,
    })
    expect(readMetaJson<AppBootstrap>(html, 'stillstats-bootstrap')).toEqual({ signedIn: false })
    expect(preloadHrefsOf(html)).toEqual([])
  })

  test('serves signed-in /app/* with DB-only bootstrap (zero Google calls), safe HTML escaping, and route-matched fetch preloads', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })
    const browser = await signIn(api, creator)
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Channel <"Alpha"> & Friends',
      handle: '@alpha',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)

    // Before `/api/channels` populates `channelSnippet`, `/app/` makes zero Google calls and flags
    // `channelsNeedNames: true` so the client refreshes channel names in the background.
    const googleBeforeFirst =
      api.google.dataApiRequests.length + api.google.analyticsRequests.length
    const firstHtmlResponse = await browser.fetch('/app/')
    const firstHtml = await firstHtmlResponse.text()
    expect(firstHtmlResponse.status).toBe(200)
    expect(api.google.dataApiRequests.length + api.google.analyticsRequests.length).toBe(
      googleBeforeFirst,
    )
    expect(firstHtml.match(/<script\b(?![^>]*\bsrc=)/g) ?? []).toEqual([])

    const firstBootstrap = readMetaJson<AppBootstrap>(firstHtml, 'stillstats-bootstrap')
    expect(firstBootstrap).toMatchObject({
      signedIn: true,
      user: { email: creator.email, name: creator.name },
      channelsNeedNames: true,
    })
    if (!firstBootstrap?.signedIn) throw new Error('expected signed-in bootstrap')
    const channelId = firstBootstrap.channels[0]?.id
    expect(channelId).toBeTruthy()
    expect(firstBootstrap.channels[0]?.title).toBeNull()

    expect(preloadHrefsOf(firstHtml)).toEqual([
      `/api/channels/${channelId}/summary?window=last28`,
      `/api/channels/${channelId}/videos?page=1&window=last28&sort=-publishedAt&format=all&pageSize=10&visibility=public`,
    ])

    // Once `/api/channels` has cached the snippet, `/app/` embeds the title directly with zero
    // Google calls and sets `channelsNeedNames: false`.
    await channelsOf(browser)
    const googleBeforeSecond =
      api.google.dataApiRequests.length + api.google.analyticsRequests.length
    const secondHtml = await (await browser.fetch('/app/')).text()
    expect(api.google.dataApiRequests.length + api.google.analyticsRequests.length).toBe(
      googleBeforeSecond,
    )
    const secondBootstrap = readMetaJson<AppBootstrap>(secondHtml, 'stillstats-bootstrap')
    expect(secondBootstrap).toMatchObject({
      signedIn: true,
      channelsNeedNames: false,
      channels: [
        expect.objectContaining({
          id: channelId,
          title: 'Channel <"Alpha"> & Friends',
          handle: '@alpha',
        }),
      ],
    })

    // Secondary budget screens preload their own API read.
    const audienceHtml = await (await browser.fetch('/app/audience?window=last90')).text()
    expect(preloadHrefsOf(audienceHtml)).toEqual([
      `/api/channels/${channelId}/audience?window=last90`,
    ])

    const videoHtml = await (await browser.fetch('/app/videos/vid-123?window=lifetime')).text()
    expect(preloadHrefsOf(videoHtml)).toEqual([
      `/api/channels/${channelId}/videos/vid-123?window=lifetime`,
    ])
  })

  test('serves hashed /app/assets/* files with immutable cache headers', async ({ web }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })

    const response = await fetch(`${api.origin}/app/assets/index-abc123.js`)

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
  })

  test('coalesces shared cold Google reads across concurrent /summary and /videos while keeping unauthorized callers isolated', async ({
    web,
  }) => {
    const api = await startApi(web)
    const browser = await signIn(api, creator)
    const other = await signIn(api, outsider)
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Shared Channel',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [
        {
          videoId: 'vid-1',
          title: 'Video 1',
          publishedAt: '2026-09-01T12:00:00Z',
          duration: 'PT3M',
          metrics: {
            engagedViews: 10,
            views: 15,
            averageViewPercentage: 50,
            subscribersGained: 1,
            estimatedMinutesWatched: 20,
          },
        },
      ],
    })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected connected channel')

    const dataBefore = api.google.dataApiRequests.length
    const [summaryRes, videosRes, unauthorizedRes] = await Promise.all([
      browser.fetch(`/api/channels/${channelId}/summary?window=last28`),
      browser.fetch(`/api/channels/${channelId}/videos?window=last28`),
      other.fetch(`/api/channels/${channelId}/summary?window=last28`),
    ])

    expect(summaryRes.status).toBe(200)
    expect(videosRes.status).toBe(200)
    expect(unauthorizedRes.status).toBe(404)
    expect(await unauthorizedRes.json()).toEqual({ refusal: 'not_connected' })

    // `uploads` makes 1 playlistItems.list + 1 videos.list + 1 channels.list = 3 Data API calls;
    // singleflight coalescing ensures concurrent /summary + /videos execute `uploads` once, not
    // twice (`channelSnippet` was already cached by `channelsOf`).
    const newDataPaths = api.google.dataApiRequests.slice(dataBefore).map((url) => url.pathname)
    expect(newDataPaths.filter((path) => path === '/youtube/v3/playlistItems')).toHaveLength(1)
    expect(newDataPaths.filter((path) => path === '/youtube/v3/videos')).toHaveLength(1)
  })
})
