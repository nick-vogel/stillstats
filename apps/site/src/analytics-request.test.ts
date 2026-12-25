// @vitest-environment happy-dom
// Limits: OpenPanel's real SDK builds and sends each request here, and only `fetch` is a stand-in,
// so these tests read the body the SDK hands the network, not what the self-hosted OpenPanel
// stores from it. The server parses the path into its own path, origin and query, which these
// tests leave to OpenPanel; Nick checks the stored events after a deploy (stillstats#223). The
// canonical link is written here as the build writes it on every page but the not-found page.
import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const apiUrl = 'https://openpanel.invalid'

const clientSettings: ClientSettingsAnswer = {
  environment: 'production',
  version: '2026.12.4',
  commit: 'abc1234',
  releasePath: '/releases/2026.12.4',
  openPanelClientId: 'a-site-client-id',
  flags: {},
}

// Sample IDs in YouTube's formats, a channel's 24 characters and a video's 11, from no real channel.
const channelId = 'UCsampleChannelId0000001'
const videoId = 'sampleVid01'

interface SentEvent {
  type: string
  payload: { name: string; properties: Record<string, unknown> }
}

/** Each request body the SDK posts to OpenPanel, parsed, in the order it posts them. */
function stubFetch(): SentEvent[] {
  const bodies: SentEvent[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/client-settings') return Response.json(clientSettings)
      if (new URL(url, location.href).origin === new URL(apiUrl).origin)
        bodies.push(JSON.parse(String(init?.body)))
      return Response.json({ deviceId: 'a-device', sessionId: 'a-session' })
    }),
  )
  return bodies
}

/** Lets the settings land, the SDK's first screen view fire and each request settle. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 3; turn++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** analytics.ts loaded afresh as a page load does, with the real SDK. */
async function loadAnalytics() {
  vi.resetModules()
  return import('./analytics.ts')
}

// The SDK never takes its listeners off the window, and sends a page view 50 ms after each address
// change it hears. The window outlives a test here, so each test's cleanup takes them off, before
// its own address change.
const listenerAdds = vi.spyOn(window, 'addEventListener')

beforeEach(() => {
  listenerAdds.mockClear()
  vi.stubEnv('VITE_OPENPANEL_API_URL', apiUrl)
})

afterEach(() => {
  for (const [type, listener] of listenerAdds.mock.calls) window.removeEventListener(type, listener)
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  document.head.replaceChildren()
  window.history.replaceState(null, '', '/')
})

describe("the requests the site's OpenPanel client sends", () => {
  test('from a tool page whose address holds a channel ID and a video ID, carry neither, nor any query value, and the page path as their path', async () => {
    document.head.innerHTML =
      '<link rel="canonical" href="https://stillstats.com/tools/thumbnail-preview">'
    window.history.replaceState(
      null,
      '',
      `/tools/thumbnail-preview?channel=${channelId}&v=${videoId}#${videoId}`,
    )
    const bodies = stubFetch()
    const { sendToolEvent } = await loadAnalytics()

    sendToolEvent({ name: 'thumbnail_title_entered', properties: { slot: 'b' } })
    await settle()

    const sent = JSON.stringify(bodies)
    expect(sent).not.toContain(channelId)
    expect(sent).not.toContain(videoId)
    expect(bodies.map(({ payload }) => [payload.name, payload.properties])).toEqual([
      [
        'thumbnail_title_entered',
        expect.objectContaining({ slot: 'b', __path: '/tools/thumbnail-preview' }),
      ],
      ['screen_view', expect.objectContaining({ __path: '/tools/thumbnail-preview' })],
    ])
  })

  test('from the not-found page, which answers at any address, carry no path at all', async () => {
    window.history.replaceState(null, '', `/videos/${videoId}?channel=${channelId}`)
    const bodies = stubFetch()
    const { sendToolEvent } = await loadAnalytics()

    sendToolEvent({ name: 'thumbnail_title_entered', properties: { slot: 'a' } })
    await settle()

    const sent = JSON.stringify(bodies)
    expect(sent).not.toContain(channelId)
    expect(sent).not.toContain(videoId)
    expect(bodies.map(({ payload }) => [payload.name, '__path' in payload.properties])).toEqual([
      ['thumbnail_title_entered', false],
      ['screen_view', false],
    ])
  })

  test.each([
    ['an empty canonical link', ''],
    ['a relative canonical link', `/videos/${videoId}?channel=${channelId}`],
    ['a canonical link that is no address', 'https://'],
  ])('from a page with %s, carry no path, never the page address', async (_kind, href) => {
    document.head.innerHTML = `<link rel="canonical" href="${href}">`
    window.history.replaceState(null, '', `/videos/${videoId}?channel=${channelId}`)
    const bodies = stubFetch()
    const { sendToolEvent } = await loadAnalytics()

    sendToolEvent({ name: 'thumbnail_title_entered', properties: { slot: 'a' } })
    await settle()

    const sent = JSON.stringify(bodies)
    expect(sent).not.toContain(channelId)
    expect(sent).not.toContain(videoId)
    expect(bodies.map(({ payload }) => [payload.name, '__path' in payload.properties])).toEqual([
      ['thumbnail_title_entered', false],
      ['screen_view', false],
    ])
  })
})

describe('the page view the SDK sends after an address change', () => {
  test('goes to the test that loaded the client', async () => {
    window.history.replaceState(null, '', '/tools/thumbnail-preview')
    const bodies = stubFetch()
    await loadAnalytics()
    await settle()
    expect(bodies.map(({ payload }) => payload.name)).toEqual(['screen_view'])
  })

  test('never reaches the test after it, which changes the address too', async () => {
    const bodies = stubFetch()
    window.history.replaceState(null, '', '/pricing')
    window.dispatchEvent(new Event('popstate'))
    // Past the 50 ms the SDK waits. A slow machine keeps the order: the SDK's timer is due first.
    await new Promise((resolve) => setTimeout(resolve, 90))
    expect(bodies).toEqual([])
  })
})
