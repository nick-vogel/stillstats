// @vitest-environment happy-dom
// Limits: OpenPanel's SDK is mocked, so these tests show which client the web app builds and what
// it hands it, not that an event reaches the self-hosted project; Nick checks that in OpenPanel
// after a deploy. The client settings come from the fake API, as the API answers them.
import type { OpenPanel } from '@openpanel/web'
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { installFakeApi } from './fake-api.ts'

vi.mock('@openpanel/web', () => ({
  OpenPanel: vi.fn(
    class {
      track = vi.fn(async () => {})
    },
  ),
}))

const apiUrl = 'https://openpanel.invalid'

/** The web app's analytics, loaded afresh, as a page load does, with OpenPanel's mocked client. */
async function loadAnalytics() {
  vi.resetModules()
  // One at a time: imported together, the mocked SDK can load twice, once for each importer.
  const analytics = await import('./analytics.ts')
  const client = await import('@openpanel/web')
  const settings = await import('./client-settings.ts')
  const timing = await import('./screen-timing.ts')
  const built = vi.mocked(client.OpenPanel)
  const started = async () => analytics.startAnalytics(await settings.readClientSettings())
  return { ...analytics, built, started, timing }
}

/**
 * Starts the screen timing on a page whose clock reads `ms` and whose first input comes when the
 * test calls it, with one LCP candidate at 1200ms, and answers that input.
 */
function startTimingAt(
  { startScreenTiming }: typeof import('./screen-timing.ts'),
  ms: number,
): () => void {
  const page = new EventTarget()
  const stop = startScreenTiming({
    now: () => ms,
    observe: (type, onEntries) => {
      if (type === 'largest-contentful-paint') onEntries([{ startTime: 1200, duration: 0 }])
      return () => {}
    },
    document: Object.assign(page, { visibilityState: 'visible' as const }),
  })
  onTestFinished(stop)
  return () => page.dispatchEvent(new Event('pointerdown'))
}

function tracksOf(built: ReturnType<typeof vi.mocked<typeof OpenPanel>>) {
  return built.mock.instances.flatMap((panel) => vi.mocked(panel.track).mock.calls)
}

beforeEach(() => {
  vi.stubEnv('VITE_OPENPANEL_API_URL', apiUrl)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("the web app's OpenPanel client", () => {
  test("starts once, with the client ID from the client settings and the build's API URL", async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, openPanelClientId: 'a-staging-client-id' }
    const { built, started } = await loadAnalytics()

    await started()
    await started()

    expect(built.mock.calls).toEqual([[{ clientId: 'a-staging-client-id', apiUrl }]])
  })

  test('sends each event to the client it started', async () => {
    installFakeApi()
    const { built, started, track } = await loadAnalytics()
    await started()

    track({ name: 'settings_opened' })

    expect(tracksOf(built)).toEqual([['settings_opened', {}]])
  })

  test("sends a YouTube link's target, place and view, and nothing more (stillstats#100, stillstats#101)", async () => {
    installFakeApi()
    const { built, started, track } = await loadAnalytics()
    const { studioLinkOpenedEvent } = await import('./studio-links.ts')
    await started()

    track(studioLinkOpenedEvent('upload', 'summary_card', 'everything'))
    track(studioLinkOpenedEvent('edit', 'detail', 'revenue'))

    expect(tracksOf(built)).toEqual([
      ['studio_link_opened', { target: 'upload', place: 'summary_card', view: 'everything' }],
      ['studio_link_opened', { target: 'edit', place: 'detail', view: 'revenue' }],
    ])
  })

  // A saved layout is sent as `saved`, never by its name, and a save of one carries nothing at all
  // (stillstats#131).
  test('sends an applied layout with its key or saved, and a saved layout with nothing more (stillstats#128, stillstats#131)', async () => {
    installFakeApi()
    const { built, started, track } = await loadAnalytics()
    const { layoutAppliedEvent, layoutSavedAsNewEvent, layoutSavedEvent } = await import(
      './layout-dialog.ts'
    )
    await started()

    track(layoutAppliedEvent('revenue_only'))
    track(layoutAppliedEvent('everything'))
    track(layoutAppliedEvent('saved'))
    track(layoutSavedAsNewEvent)
    track(layoutSavedEvent)

    expect(tracksOf(built)).toEqual([
      ['layout_applied', { layout: 'revenue_only' }],
      ['layout_applied', { layout: 'everything' }],
      ['layout_applied', { layout: 'saved' }],
      ['layout_saved_as_new', {}],
      ['layout_saved', {}],
    ])
  })

  // "Start blank" carries nothing at all (stillstats#132).
  test('sends "Start blank" with nothing more (stillstats#132)', async () => {
    installFakeApi()
    const { built, started, track } = await loadAnalytics()
    const { layoutStartBlankEvent } = await import('./layout-choice.ts')
    await started()

    track(layoutStartBlankEvent)

    expect(tracksOf(built)).toEqual([['layout_start_blank', {}]])
  })

  test('is never built when the client settings carry no client ID', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, openPanelClientId: null }
    const { built, started } = await loadAnalytics()

    await started()

    expect(built).not.toHaveBeenCalled()
  })

  test('is never built when the client settings cannot be read', async () => {
    const api = installFakeApi()
    api.failNext('GET /api/client-settings')
    const { built, started } = await loadAnalytics()

    await started()

    expect(built).not.toHaveBeenCalled()
  })

  test('is never built when the build names no OpenPanel API, which would send to its cloud', async () => {
    vi.stubEnv('VITE_OPENPANEL_API_URL', '')
    installFakeApi()
    const { built, started } = await loadAnalytics()

    await started()

    expect(built).not.toHaveBeenCalled()
  })

  test('an event before the client starts is sent nowhere', async () => {
    installFakeApi()
    const { built, started, track } = await loadAnalytics()

    track({ name: 'settings_opened' })
    await started()

    expect(tracksOf(built)).toEqual([])
  })

  test("a budget screen's web vital and answer shown reach the client it started", async () => {
    installFakeApi()
    const { built, started, timing } = await loadAnalytics()
    await started()
    const input = startTimingAt(timing, 1840)

    timing.screenShown('/app/audience')
    timing.answerShown('/app/audience', 'last28', 'hit')
    input()

    expect(tracksOf(built)).toEqual([
      [
        'answer_shown',
        { screen: '/app/audience', trigger: 'load', window: 'last28', cache: 'hit', ms: 1840 },
      ],
      ['web_vital', { metric: 'LCP', value: 1200, screen: '/app/audience' }],
    ])
  })

  test('a timing event before the client starts is sent nowhere', async () => {
    installFakeApi()
    const { built, started, timing } = await loadAnalytics()
    const input = startTimingAt(timing, 1840)

    timing.screenShown('/app/')
    timing.answerShown('/app/', 'last28', 'miss')
    input()
    await started()

    expect(tracksOf(built)).toEqual([])
  })
})
