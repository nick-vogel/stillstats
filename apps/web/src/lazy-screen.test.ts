// @vitest-environment happy-dom
// Limits: a screen's file here is a promise the test settles, and its failure dispatches the
// `vite:preloadError` event as Vite's preload helper does (vite.dev, "Load Error Handling"), rather
// than a browser that asks a server for a file a deploy removed. docs/reviews/stillstats-875/repro
// does that in Chrome.
import { act, type ComponentType, createElement, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import { installPreloadErrorHandler } from './chunk-error.ts'
import { lazyScreen } from './lazy-screen.tsx'

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(() => {
  document.body.innerHTML = ''
})

/** Lets the promises settled so far run, then the timer of no wait the handler may start in them. */
const settled = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve))
    await new Promise((resolve) => setTimeout(resolve))
  })

/** A screen's file as Vite imports it: each load waits until the test lands it or loses it. */
function fileOf(name: string) {
  const loads: { land: () => void; lose: () => void }[] = []
  const load = () => {
    const file = new Promise<ComponentType>((resolve, reject) => {
      loads.push({
        land: () => resolve(() => createElement('p', { className: name })),
        lose: () => reject(new TypeError(`Failed to fetch dynamically imported module: ${name}`)),
      })
    })
    // Vite's own handling of a failed import: the event, then the same error unless prevented.
    return file.catch((payload: unknown) => {
      const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload })
      window.dispatchEvent(event)
      if (!event.defaultPrevented) throw payload
      return undefined as unknown as ComponentType
    })
  }
  return { loads, load }
}

/** The page's handler, its storage empty as on a page that has not reloaded, and its reloads. */
function pageReloads() {
  const reload = vi.fn()
  onTestFinished(
    installPreloadErrorHandler({
      storage: () => ({ getItem: () => null, setItem: () => {} }),
      reload,
      loadedByReload: () => false,
    }),
  )
  return reload
}

/** The screen behind the boundaries App gives it. */
function open(Screen: ComponentType) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container, { onCaughtError: () => {} })
  const draw = () =>
    root.render(
      createElement(
        ChunkErrorBoundary,
        null,
        createElement(Suspense, { fallback: null }, createElement(Screen)),
      ),
    )
  act(draw)
  onTestFinished(() => act(() => root.unmount()))
  return { container, redraw: () => act(draw) }
}

test('a background load that fails reloads nothing, and the click after it loads the file again', async () => {
  const reload = pageReloads()
  const video = fileOf('video')
  const Video = lazyScreen(video.load)

  Video.loadAhead()
  video.loads[0]?.lose()
  await settled()
  expect(reload).not.toHaveBeenCalled()

  const { container } = open(Video)
  expect(video.loads).toHaveLength(2)
  video.loads[1]?.land()
  await settled()
  expect(container.querySelector('.video')).not.toBeNull()
})

test('a click after a failed background load reloads the page when the file is still missing', async () => {
  const reload = pageReloads()
  const video = fileOf('video')
  const Video = lazyScreen(video.load)
  Video.loadAhead()
  video.loads[0]?.lose()
  await settled()

  open(Video)
  video.loads[1]?.lose()
  await settled()

  expect(reload).toHaveBeenCalledTimes(1)
})

test('a click during the background load waits for that load, and opens the screen', async () => {
  const video = fileOf('video')
  const Video = lazyScreen(video.load)
  Video.loadAhead()

  const { container } = open(Video)
  expect(video.loads).toHaveLength(1)
  video.loads[0]?.land()
  await settled()

  expect(container.querySelector('.video')).not.toBeNull()
})

test.each([
  { audience: 'not loading', loading: false },
  { audience: 'still loading too', loading: true },
])(
  'a click during a background load that then fails reloads the page, Audience $audience',
  async ({ loading }) => {
    const reload = pageReloads()
    const video = fileOf('video')
    const Video = lazyScreen(video.load)
    Video.loadAhead()
    if (loading) lazyScreen(fileOf('audience').load).loadAhead()

    open(Video)
    video.loads[0]?.lose()
    await settled()

    expect(reload).toHaveBeenCalledTimes(1)
  },
)

test("another screen's clicked file reloads the page while a background load is out, and a background load's own failure does not", async () => {
  const reload = pageReloads()
  const video = fileOf('video')
  lazyScreen(video.load).loadAhead()
  lazyScreen(fileOf('audience').load).loadAhead()
  video.loads[0]?.lose()
  await settled()
  expect(reload).not.toHaveBeenCalled()

  // As the screens that load on a click alone do, which know of no background load.
  const settings = fileOf('settings')
  settings.load().catch(() => {})
  settings.loads[0]?.lose()
  await settled()

  expect(reload).toHaveBeenCalledTimes(1)
})

test('a screen already asked for, or already loaded, loads no second time', async () => {
  const opened = fileOf('video')
  const Opened = lazyScreen(opened.load)
  open(Opened)
  Opened.loadAhead()
  expect(opened.loads).toHaveLength(1)

  const ahead = fileOf('audience')
  const Ahead = lazyScreen(ahead.load)
  Ahead.loadAhead()
  Ahead.loadAhead()
  ahead.loads[0]?.land()
  await settled()
  Ahead.loadAhead()
  expect(ahead.loads).toHaveLength(1)
})

// The rule of stillstats#209: a new component type would mount a new screen and drop its state.
test('a screen on the page stays the one mounted once its file has loaded, and the next mount draws at once', async () => {
  const video = fileOf('video')
  const Video = lazyScreen(video.load)
  const { container, redraw } = open(Video)
  video.loads[0]?.land()
  await settled()
  const mounted = container.querySelector('.video')

  redraw()

  expect(mounted).not.toBeNull()
  expect(container.querySelector('.video')).toBe(mounted)
  expect(open(Video).container.querySelector('.video')).not.toBeNull()
})
