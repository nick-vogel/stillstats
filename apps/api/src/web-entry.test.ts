// Limits: these tests stand in for Google with packages/fake-google, so they cannot observe live
// YouTube quota, real OAuth consent or real channel snippets, nor Cloudflare CDN caching behavior.
// The human step is Nick signing in on the deployed product, loading /app/ and checking his own
// channel and response headers in a signed-in browser.
import { mkdir, mkdtemp, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AppBootstrap, ClientSettingsAnswer } from '@creator-analytics/api-types'
import { suiteFlags } from '@creator-analytics/api-types/testing'
import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import { channelsOf, connect, savePreferences, signIn } from '../test/flows.ts'
import { productionWithFlags, startApi, webRootWithIndex } from '../test/start-api.ts'
import { preloadUrlsFor } from './web-entry.ts'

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
const secondYoutubeChannelId = 'UC-web-entry-2'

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

describe('web app assets and entry HTML bootstrap', () => {
  test('a missing file under /app/assets/ answers 404 without signed-in bootstrap data or public caching', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })
    const browser = await signIn(api, creator)
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Private Channel',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)

    const response = await browser.fetch('/app/assets/stale-chunk-999.js')
    const body = await response.text()

    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).not.toContain('public')
    expect(response.headers.get('cache-control')).not.toContain('immutable')
    expect(body).not.toContain(creator.email)
    expect(body).not.toContain('stillstats-bootstrap')
  })

  test('an existing file under /app/assets/ answers 200 with immutable cache headers', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })

    const response = await fetch(`${api.origin}/app/assets/index-abc123.js`)

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
  })

  test('signed-out /app/ answers private no-store, Vary: Cookie, signedOut bootstrap, and no fetch preloads', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })

    const response = await fetch(`${api.origin}/app/`)
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(response.headers.get('vary')).toContain('Cookie')
    expect(readMetaJson<ClientSettingsAnswer>(html, 'stillstats-client-settings')).toEqual({
      environment: 'production',
      version: null,
      commit: null,
      releasePath: null,
      openPanelClientId: null,
      flags: suiteFlags(process.env.STILLSTATS_SUITE_FLAGS),
    })
    expect(readMetaJson<AppBootstrap>(html, 'stillstats-bootstrap')).toEqual({ signedIn: false })
    expect(preloadHrefsOf(html)).toEqual([])
  })

  test('signed-in /app/ reads only cached channel snippets with zero Google calls and safely escapes entities', async ({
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

    const googleBefore = api.google.dataApiRequests.length + api.google.analyticsRequests.length
    const firstHtml = await (await browser.fetch('/app/')).text()
    expect(api.google.dataApiRequests.length + api.google.analyticsRequests.length).toBe(
      googleBefore,
    )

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

    await channelsOf(browser)
    const googleAfterCache = api.google.dataApiRequests.length + api.google.analyticsRequests.length
    const secondHtml = await (await browser.fetch('/app/')).text()
    expect(api.google.dataApiRequests.length + api.google.analyticsRequests.length).toBe(
      googleAfterCache,
    )
    expect(readMetaJson<AppBootstrap>(secondHtml, 'stillstats-bootstrap')).toMatchObject({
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
  })

  test('?channel= picks another held channel for preloads and ignores an unheld channel id', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })
    const browser = await signIn(api, creator)
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'First',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)
    api.google.pickChannel(secondYoutubeChannelId)
    api.google.setChannel(secondYoutubeChannelId, {
      title: 'Second',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)
    const other = await signIn(api, outsider)
    api.google.pickChannel('UC-outsider')
    api.google.setChannel('UC-outsider', {
      title: 'Outsider',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(other)

    const { channels: mine } = await channelsOf(browser)
    const { channels: theirs } = await channelsOf(other)
    const firstId = mine[0]?.id
    const secondId = mine[1]?.id
    const outsiderId = theirs[0]?.id
    if (!firstId || !secondId || !outsiderId) throw new Error('expected channels')

    const secondHtml = await (
      await browser.fetch(`/app/audience?channel=${secondId}&window=last90`)
    ).text()
    expect(preloadHrefsOf(secondHtml)).toEqual([`/api/channels/${secondId}/audience?window=last90`])

    const outsiderHtml = await (await browser.fetch(`/app/audience?channel=${outsiderId}`)).text()
    expect(preloadHrefsOf(outsiderHtml)).toEqual([
      `/api/channels/${firstId}/audience?window=last28`,
    ])
  })

  test('bootstrap hydrates support and billing entitlements inside the user scope', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, {
      webRoot,
      stripe: {
        paymentLinkUrl: 'https://buy.stripe.com/test_tip',
        webhookSecret: 'whsec_test_tip',
        paymentLinkId: 'plink_test_tip',
      },
      billing: {
        secretKey: 'sk_test_bootstrap',
        prices: { monthly: 'price_monthly', annual: 'price_annual' },
        webhookSecret: 'whsec_test_bootstrap',
      },
    })
    const browser = await signIn(api, creator)
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Pro Candidate',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)

    const html = await (await browser.fetch('/app/')).text()
    const bootstrap = readMetaJson<AppBootstrap>(html, 'stillstats-bootstrap')
    expect(bootstrap).toMatchObject({
      signedIn: true,
      support: {
        link: expect.stringContaining('https://buy.stripe.com/test_tip'),
        prompt: true,
      },
      entitlements: {
        paidTierOffered: true,
        canSubscribe: true,
      },
    })
  })

  // stillstats#276: the web app reads the bootstrap's preferences before any GET, so the comparison
  // switch and the grouping come with it as the preferences answer gives them.
  test("the bootstrap's preferences carry the comparison switch and the grouping, unsaved and saved", async ({
    web,
  }) => {
    const api = await startApi(web, { webRoot: await webRootWithFullIndex() })
    const browser = await signIn(api, creator)
    const bootstrapPreferences = async (): Promise<unknown> => {
      const bootstrap = readMetaJson<AppBootstrap>(
        await (await browser.fetch('/app/')).text(),
        'stillstats-bootstrap',
      )
      return bootstrap?.signedIn ? bootstrap.preferences : undefined
    }

    expect(await bootstrapPreferences()).toEqual({
      compareToEarlierRange: true,
      chartGrouping: 'day',
    })

    await savePreferences(browser, { compareToEarlierRange: false, chartGrouping: 'month' })

    expect(await bootstrapPreferences()).toEqual({
      compareToEarlierRange: false,
      chartGrouping: 'month',
    })
  })

  // stillstats#279: the server's preload of the summary is the API's own summary read, which reads
  // the stored comparison switch, so the preloaded answer matches what the screen asks for.
  test.for([
    [false, 'no earlier part'],
    [true, 'its earlier part'],
  ] as const)(
    'with the comparison switch saved %s, the preloaded summary carries %s',
    async ([compareToEarlierRange, _part], { web }) => {
      const api = await startApi(web, {
        webRoot: await webRootWithFullIndex(),
        clientSettings: {
          environment: 'production',
          version: null,
          commit: null,
          releasePath: null,
          openPanelClientId: null,
          flags: {
            ...suiteFlags(process.env.STILLSTATS_SUITE_FLAGS),
            release_card_comparison: true,
          },
        },
      })
      const browser = await signIn(api, creator)
      api.google.pickChannel(youtubeChannelId)
      api.google.setChannel(youtubeChannelId, {
        title: 'Channel',
        createdAt: '2020-01-01T00:00:00Z',
        uploads: [],
      })
      await connect(browser)
      await savePreferences(browser, { compareToEarlierRange })

      const [summaryPreload] = preloadHrefsOf(await (await browser.fetch('/app/')).text())
      if (!summaryPreload?.includes('/summary?')) throw new Error('No summary preload')
      const response = await browser.fetch(summaryPreload)
      const preloaded = (await response.json()) as object

      // A refusal carries no earlier part either, so the answer has to be a summary first.
      expect(response.status).toBe(200)
      expect(preloaded).toMatchObject({ window: 'last28', engagedViews: expect.any(Number) })
      expect('earlier' in preloaded).toBe(compareToEarlierRange)
    },
  )

  test('a malformed percent-encoding on /app/videos/:id keeps bootstrap intact and emits no preloads', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })
    const browser = await signIn(api, creator)
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, {
      title: 'Channel',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(browser)

    const response = await browser.fetch('/app/videos/%ZZ')
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(readMetaJson<AppBootstrap>(html, 'stillstats-bootstrap')).toMatchObject({
      signedIn: true,
    })
    expect(preloadHrefsOf(html)).toEqual([])
    expect(api.reporter.reports).toEqual([])
  })

  test('a bootstrap database failure is reported to the error reporter while still serving the entry HTML', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const failingWeb = {
      ...web,
      asUser: async () => {
        throw new Error('simulated bootstrap db outage')
      },
    } as typeof web
    // Sign in against the real db first, then reuse the same cookie against an API whose asUser fails.
    const authApi = await startApi(web, { webRoot })
    const browser = await signIn(authApi, creator)
    const failingApi = await startApi(failingWeb, { webRoot })
    // Share the session cookie header from browser onto failingApi.
    const sessionCheck = await authApi.app.request('/api/me', {
      headers: { cookie: browser.cookieHeader },
    })
    expect(sessionCheck.status).toBe(200)

    const response = await failingApi.app.request('/app/', {
      headers: { cookie: browser.cookieHeader },
    })
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(html).toContain('stillstats-client-settings')
    expect(readMetaJson<AppBootstrap>(html, 'stillstats-bootstrap')).toBeNull()
    expect(failingApi.reporter.reports).toContainEqual(
      expect.objectContaining({ message: 'The web entry bootstrap failed' }),
    )
  })

  test('loadIndexHtml recovers after an initial missing index.html error', async ({ web }) => {
    const webRoot = await webRootWithFullIndex()
    const api = await startApi(web, { webRoot })
    await unlink(join(webRoot, 'index.html'))

    const failed = await fetch(`${api.origin}/app/`)
    expect(failed.status).toBe(500)

    await writeFile(join(webRoot, 'index.html'), fullIndexHtml)
    const recovered = await fetch(`${api.origin}/app/`)
    expect(recovered.status).toBe(200)
    expect(await recovered.text()).toContain('stillstats-bootstrap')
  })

  test('preloadUrlsFor skips leading-zero params, invalid custom ranges, and Pro filters on free channels', () => {
    const channel = {
      id: 'ch-1',
      youtubeChannelId: 'UC-1',
      title: 'Test',
      handle: null,
      owner: true,
      revenueConsented: false,
      revenueConsentedAt: null,
    }

    // Leading-zero minImpressions is ignored by route.ts, so preloadUrlsFor must drop it too.
    expect(
      preloadUrlsFor('https://stillstats.com/app/?page=01&minImpressions=05', channel, {}, false),
    ).toEqual([
      '/api/channels/ch-1/summary?window=last28',
      '/api/channels/ch-1/videos?page=1&window=last28&sort=-publishedAt&format=all&pageSize=10&visibility=public',
    ])

    // Invalid custom range emits no preloads.
    expect(
      preloadUrlsFor(
        'https://stillstats.com/app/?window=custom&from=2026-10-10&to=2026-10-01',
        channel,
        {},
        true,
      ),
    ).toEqual([])

    // After-publish window skips /summary preload and preloads /videos.
    expect(
      preloadUrlsFor('https://stillstats.com/app/?window=first28', channel, {}, false),
    ).toEqual([
      '/api/channels/ch-1/videos?page=1&window=first28&sort=-publishedAt&format=all&pageSize=10&visibility=public',
    ])

    // Free channel with Pro history filter skips /videos preload so it never preloads a 400.
    expect(
      preloadUrlsFor(
        'https://stillstats.com/app/?trafficSource=YT_SEARCH&minImpressions=100',
        channel,
        {},
        false,
      ),
    ).toEqual(['/api/channels/ch-1/summary?window=last28'])

    // Paid channel keeps Pro history filter preload.
    expect(
      preloadUrlsFor(
        'https://stillstats.com/app/?trafficSource=YT_SEARCH&minImpressions=100',
        channel,
        {},
        true,
      ),
    ).toEqual([
      '/api/channels/ch-1/summary?window=last28',
      '/api/channels/ch-1/videos?page=1&window=last28&sort=-publishedAt&format=all&trafficSource=YT_SEARCH&minImpressions=100&pageSize=10&visibility=public',
    ])

    // Valid video detail path preloads /videos/:id.
    expect(
      preloadUrlsFor(
        'https://stillstats.com/app/videos/vid-123?window=lifetime',
        channel,
        {},
        false,
      ),
    ).toEqual(['/api/channels/ch-1/videos/vid-123?window=lifetime'])
  })

  test('a failed index.html read resets the cache so a later request succeeds once the file exists', async ({
    web,
  }) => {
    const webRoot = await mkdtemp(join(tmpdir(), 'web-entry-missing-'))
    const api = await startApi(web, { webRoot })

    const failed = await fetch(`${api.origin}/app/`)
    expect(failed.status).toBe(500)

    await writeFile(join(webRoot, 'index.html'), fullIndexHtml)
    const recovered = await fetch(`${api.origin}/app/`)
    expect(recovered.status).toBe(200)
    expect(recovered.headers.get('cache-control')).toBe('private, no-store')
  })

  test('/app/?window=last12months preloads last12months with release_date_range_picker on and falls back to last28 with it off (stillstats#496)', async ({
    web,
  }) => {
    const webRoot = await webRootWithFullIndex()
    const onApi = await startApi(web, {
      webRoot,
      clientSettings: productionWithFlags({ release_date_range_picker: true }),
    })
    const onBrowser = await signIn(onApi, creator)
    onApi.google.pickChannel(youtubeChannelId)
    onApi.google.setChannel(youtubeChannelId, {
      title: 'Channel',
      createdAt: '2020-01-01T00:00:00Z',
      uploads: [],
    })
    await connect(onBrowser)
    const { channels } = await channelsOf(onBrowser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('expected channel')

    const onHtml = await (await onBrowser.fetch('/app/?window=last12months')).text()
    expect(preloadHrefsOf(onHtml)).toEqual([
      `/api/channels/${channelId}/summary?window=last12months`,
      `/api/channels/${channelId}/videos?page=1&window=last12months&sort=-publishedAt&format=all&pageSize=10&visibility=public`,
    ])

    const offApi = await startApi(web, {
      webRoot,
      clientSettings: productionWithFlags({ release_date_range_picker: false }),
    })
    const offHtml = await (
      await offApi.app.request('/app/?window=last12months', {
        headers: { cookie: onBrowser.cookieHeader },
      })
    ).text()
    expect(preloadHrefsOf(offHtml)).toEqual([
      `/api/channels/${channelId}/summary?window=last28`,
      `/api/channels/${channelId}/videos?page=1&window=last28&sort=-publishedAt&format=all&pageSize=10&visibility=public`,
    ])
  })
})
