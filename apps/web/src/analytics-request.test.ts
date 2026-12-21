// @vitest-environment happy-dom
// Limits: OpenPanel's real SDK builds and sends each request here, and only `fetch` is a stand-in,
// so these tests read the body the SDK hands the network, not what the self-hosted OpenPanel
// stores from it. The server parses the path into its own path, origin and query, which these
// tests leave to OpenPanel; Nick checks the stored events after a deploy (stillstats#223).
import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'

const apiUrl = 'https://openpanel.invalid'

const settings: ClientSettingsAnswer = {
  environment: 'production',
  version: '2026.12.4',
  commit: 'abc1234',
  releasePath: '/releases/2026.12.4',
  openPanelClientId: 'a-web-client-id',
  flags: {},
}

// Sample IDs in YouTube's formats, a channel's 24 characters and a video's 11, from no real channel.
const channelId = 'UCsampleChannelId0000001'
const videoId = 'sampleVid01'

/** Each request body the SDK posts to OpenPanel, parsed, in the order it posts them. */
function stubOpenPanel(): Array<{ type: string; payload: { name: string; properties: object } }> {
  const bodies: Array<{ type: string; payload: { name: string; properties: object } }> = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (new URL(url, location.href).origin === new URL(apiUrl).origin)
        bodies.push(JSON.parse(String(init.body)))
      return Response.json({ deviceId: 'a-device', sessionId: 'a-session' })
    }),
  )
  return bodies
}

/** Lets the SDK's request settle. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

/** Gives the page this referrer until the test ends, however it ends. */
function stubReferrer(referrer: string): void {
  Object.defineProperty(document, 'referrer', { configurable: true, value: referrer })
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'referrer')
  })
}

/** The web app's analytics, loaded afresh as a page load does, with the real SDK. */
async function loadAnalytics() {
  vi.resetModules()
  return import('./analytics.ts')
}

const base = import.meta.env.BASE_URL

beforeEach(() => {
  vi.stubEnv('VITE_OPENPANEL_API_URL', apiUrl)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe("the request the web app's OpenPanel client sends", () => {
  test("from a video's detail screen with the channel in the address, carries neither ID nor any query value, and the screen's route template as its path", async () => {
    window.history.replaceState(
      null,
      '',
      `${base}videos/${videoId}?channel=${channelId}&window=last90&format=shorts`,
    )
    const bodies = stubOpenPanel()
    const { startAnalytics, track } = await loadAnalytics()
    const { studioLinkOpenedEvent } = await import('./studio-links.ts')
    startAnalytics(settings)

    track(studioLinkOpenedEvent('edit', 'detail', 'everything'))
    await settle()

    const sent = JSON.stringify(bodies)
    expect(sent).not.toContain(channelId)
    expect(sent).not.toContain(videoId)
    expect(sent).not.toContain('last90')
    expect(sent).not.toContain('shorts')
    expect(bodies).toEqual([
      {
        type: 'track',
        payload: expect.objectContaining({
          name: 'studio_link_opened',
          properties: expect.objectContaining({
            target: 'edit',
            place: 'detail',
            view: 'everything',
            __path: `${base}videos/:id`,
          }),
        }),
      },
    ])
  })

  test("from a video's sponsor report, carries the report's route template", async () => {
    window.history.replaceState(
      null,
      '',
      `${base}videos/${videoId}/sponsor-report?channel=${channelId}`,
    )
    const bodies = stubOpenPanel()
    const { startAnalytics, track } = await loadAnalytics()
    startAnalytics(settings)

    track({ name: 'settings_opened' })
    await settle()

    expect(bodies.map(({ payload }) => payload.properties)).toEqual([
      expect.objectContaining({ __path: `${base}videos/:id/sponsor-report` }),
    ])
  })

  test('carries only the origin of a referrer whose address holds a channel ID and a query', async () => {
    window.history.replaceState(null, '', `${base}?channel=${channelId}`)
    stubReferrer(
      `https://stillstats.example/tools/thumbnail-preview?channel=${channelId}&utm_source=a-newsletter`,
    )
    const bodies = stubOpenPanel()
    const { startAnalytics, track } = await loadAnalytics()
    startAnalytics(settings)

    track({ name: 'settings_opened' })
    await settle()

    expect(JSON.stringify(bodies)).not.toContain(channelId)
    expect(bodies.map(({ payload }) => payload.properties)).toEqual([
      expect.objectContaining({ __path: base, __referrer: 'https://stillstats.example' }),
    ])
  })

  test.each([
    ['a blank page', 'about:blank'],
    ['a data address', `data:text/html,${channelId}`],
    ['a file', `file:///videos/${videoId}.html`],
    ['no address at all', `not an address ${channelId}`],
  ])('carries an empty referrer from %s, which has no origin to keep', async (_kind, referrer) => {
    window.history.replaceState(null, '', base)
    stubReferrer(referrer)
    const bodies = stubOpenPanel()
    const { startAnalytics, track } = await loadAnalytics()
    startAnalytics(settings)

    track({ name: 'settings_opened' })
    await settle()

    expect(bodies.map(({ payload }) => payload.properties)).toEqual([
      expect.objectContaining({ __referrer: '' }),
    ])
  })
})
