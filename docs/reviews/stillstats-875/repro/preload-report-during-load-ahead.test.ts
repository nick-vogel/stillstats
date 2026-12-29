// @vitest-environment happy-dom
// Repro for pre-PR review 1 finding 1 (stillstats#875):
// When a clicked lazy screen fails after Suspense has held its fallback (> 300 ms) while another
// screen's `loadAhead()` is still in flight, React catches the rejected import and invokes
// `onCaughtError` before `installPreloadErrorHandler`'s `setTimeout` runs `reloadOnce()`, so
// `unlessReloading` lets the false missing-chunk error through to error reporting before the page
// reloads.
import { type ComponentType, createElement, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { ChunkErrorBoundary } from '../../../../apps/web/src/ChunkErrorBoundary.tsx'
import {
  installPreloadErrorHandler,
  unlessReloading,
} from '../../../../apps/web/src/chunk-error.ts'
import { lazyScreen } from '../../../../apps/web/src/lazy-screen.tsx'

afterEach(() => {
  document.body.innerHTML = ''
})

function fileOf(name: string) {
  const loads: { land: () => void; lose: () => void }[] = []
  const load = () => {
    const file = new Promise<ComponentType>((resolve, reject) => {
      loads.push({
        land: () => resolve(() => createElement('p', { className: name })),
        lose: () => reject(new TypeError(`Failed to fetch dynamically imported module: ${name}`)),
      })
    })
    return file.catch((payload: unknown) => {
      const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload })
      window.dispatchEvent(event)
      if (!event.defaultPrevented) throw payload
      return undefined as unknown as ComponentType
    })
  }
  return { loads, load }
}

test.each(['lazyScreen', 'plainLazy'] as const)(
  '%s: a clicked missing chunk beside an in-flight background load reloads without reporting a false error',
  async (kind) => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    const reload = vi.fn()
    const report = vi.fn()
    const dispose = installPreloadErrorHandler({
      storage: () => ({ getItem: () => null, setItem: () => {} }),
      reload,
      loadedByReload: () => false,
    })

    const audience = fileOf('audience')
    lazyScreen(audience.load).loadAhead()

    const screenFile = fileOf('target')
    const Target =
      kind === 'lazyScreen'
        ? (() => {
            const Screen = lazyScreen(screenFile.load)
            Screen.loadAhead()
            return Screen
          })()
        : lazy(() => screenFile.load().then((Component) => ({ default: Component })))

    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container, { onCaughtError: unlessReloading(report) })
    root.render(
      createElement(
        ChunkErrorBoundary,
        null,
        createElement(Suspense, { fallback: null }, createElement(Target)),
      ),
    )

    try {
      await new Promise((resolve) => setTimeout(resolve, 400))
      screenFile.loads[0]?.lose()
      await new Promise((resolve) => setTimeout(resolve, 100))

      expect(reload).toHaveBeenCalledTimes(1)
      expect(report).toHaveBeenCalledTimes(0)
    } finally {
      audience.loads[0]?.land()
      await new Promise((resolve) => setTimeout(resolve, 20))
      root.unmount()
      dispose()
    }
  },
)
