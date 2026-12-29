// @vitest-environment happy-dom
// Limits: a screen's file here is a promise the test settles, and its failure dispatches the
// `vite:preloadError` event as Vite's preload helper does (vite.dev, "Load Error Handling"), rather
// than a browser that asks a server for a file a deploy removed. docs/reviews/stillstats-875/repro
// does that in Chrome.
import { act, type ComponentType, createElement, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import { installPreloadErrorHandler, unlessReloading } from './chunk-error.ts'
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
  const loads: { land: () => void; lose: (error?: Error) => void }[] = []
  const load = () => {
    const file = new Promise<ComponentType>((resolve, reject) => {
      loads.push({
        land: () => resolve(() => createElement('p', { className: name })),
        lose: (error = new TypeError(`Failed to fetch dynamically imported module: ${name}`)) =>
          reject(error),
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
function pageHandler(lastReload: number | null = null) {
  const reload = vi.fn()
  const dispose = installPreloadErrorHandler({
    storage: () => ({
      getItem: () => (lastReload === null ? null : String(lastReload)),
      setItem: () => {},
    }),
    reload,
    loadedByReload: () => false,
  })
  onTestFinished(dispose)
  return { reload, dispose }
}

const pageReloads = () => pageHandler().reload

/** The screen behind the boundaries App gives it. */
function open(Screen: ComponentType, onCaughtError: (error: unknown) => void = () => {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container, { onCaughtError })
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

// A browser keeps a file that does not parse, and fails each later import of it with one error.
test('a click on a file that failed to parse in the background reloads the page while another background load is out', async () => {
  const reload = pageReloads()
  loadingAhead()
  const cutShort = new SyntaxError('Unexpected end of input')
  const video = fileOf('video')
  const Video = lazyScreen(video.load)
  Video.loadAhead()
  video.loads[0]?.lose(cutShort)
  await settled()
  expect(reload).not.toHaveBeenCalled()

  open(Video)
  video.loads[1]?.lose(cutShort)
  await settled()

  expect(reload).toHaveBeenCalledTimes(1)
})

test('two background loads that fail with the error of one file they share reload nothing', async () => {
  const reload = pageReloads()
  const cutShort = new SyntaxError('Unexpected end of input')
  const video = fileOf('video')
  const audience = fileOf('audience')
  lazyScreen(video.load).loadAhead()
  lazyScreen(audience.load).loadAhead()

  video.loads[0]?.lose(cutShort)
  audience.loads[0]?.lose(cutShort)
  await settled()

  expect(reload).not.toHaveBeenCalled()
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

function loadingAhead() {
  const audience = fileOf('audience')
  lazyScreen(audience.load).loadAhead()
  onTestFinished(() => audience.loads[0]?.land())
}

/**
 * Holds the handler's timer until the test runs it, so React always catches an error first, as it
 * can in a browser. React's own clock reads past the 300 ms it holds a fallback for.
 */
function holdTimers() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const now = performance.now.bind(performance)
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now() + 300)
  onTestFinished(() => {
    clock.mockRestore()
    vi.useRealTimers()
  })
}

/** Lets React draw the alert outside `act`, which would keep the draw until its callback ends. */
async function alertShown(container: HTMLElement) {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  environment.IS_REACT_ACT_ENVIRONMENT = false
  try {
    while (!container.querySelector('[role="alert"]')) {
      await new Promise((resolve) => setImmediate(resolve))
    }
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = true
  }
}

const plainLazy = (load: () => Promise<ComponentType>) =>
  lazy(() => load().then((Screen) => ({ default: Screen })))

const askedAhead = (load: () => Promise<ComponentType>) => {
  const Screen = lazyScreen(load)
  Screen.loadAhead()
  return Screen
}

// The rule of stillstats#155: a page that reloads for a missing file reports no error of a screen.
test.each([
  { kind: 'a screen loading ahead', screenOf: askedAhead },
  { kind: 'a screen that loads on a click alone', screenOf: plainLazy },
])(
  'a missing file of $kind is not reported when the page reloads for it beside background loads, one of them failed',
  async ({ screenOf }) => {
    const reload = pageReloads()
    const report = vi.fn()
    loadingAhead()
    const video = fileOf('video')
    lazyScreen(video.load).loadAhead()
    const clicked = fileOf('clicked')
    const { container } = open(screenOf(clicked.load), unlessReloading(report))
    holdTimers()

    video.loads[0]?.lose()
    clicked.loads[0]?.lose()
    await alertShown(container)
    vi.runAllTimers()

    expect(reload).toHaveBeenCalledTimes(1)
    expect(report).not.toHaveBeenCalled()
  },
)

test('a missing file beside a background load is reported when the page reloaded a moment ago', async () => {
  const { reload } = pageHandler(Date.now())
  const report = vi.fn()
  loadingAhead()
  const clicked = fileOf('clicked')
  const { container } = open(plainLazy(clicked.load), unlessReloading(report))
  holdTimers()

  clicked.loads[0]?.lose()
  await alertShown(container)
  vi.runAllTimers()

  expect(reload).not.toHaveBeenCalled()
  expect(report.mock.calls.map(([error]) => String(error))).toEqual([
    'TypeError: Failed to fetch dynamically imported module: clicked',
  ])
})

test('a render error caught as a background load fails is reported, once, and the next one at once', async () => {
  const reload = pageReloads()
  const reported: unknown[] = []
  const report = unlessReloading((error: unknown) => reported.push(error))
  const video = fileOf('video')
  lazyScreen(video.load).loadAhead()
  holdTimers()

  video.loads[0]?.lose()
  await new Promise((resolve) => setImmediate(resolve))
  report('a render error')
  vi.runAllTimers()
  report('a later one')

  expect(reload).not.toHaveBeenCalled()
  expect(reported).toEqual(['a render error', 'a later one'])
})

test('a page whose handler is removed before its timer runs does not reload', async () => {
  const { reload, dispose } = pageHandler()
  loadingAhead()
  const clicked = fileOf('clicked')
  const { container } = open(plainLazy(clicked.load))
  holdTimers()

  clicked.loads[0]?.lose()
  await alertShown(container)
  dispose()
  vi.runAllTimers()

  expect(reload).not.toHaveBeenCalled()
})
