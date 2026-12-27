// @vitest-environment happy-dom
// Limits: these tests reject a mocked lazy module and dispatch synthetic vite:preloadError events
// in happy-dom rather than deploying a new asset hash to a live browser; Nick checks open-tab
// recovery after a real staging deploy.
import { CSPProvider } from '@base-ui/react/csp-provider'
import {
  type AppBootstrap,
  type ClientSettingsAnswer,
  preferencesAnswerOf,
} from '@creator-analytics/api-types'
import { act, createElement, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { App } from './App.tsx'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import { installPreloadErrorHandler, unlessReloading } from './chunk-error.ts'
import { installFakeApi, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./Settings.tsx', () => ({
  Settings: () => {
    throw new TypeError('Failed to fetch dynamically imported module: /app/assets/Settings-old.js')
  },
}))

function Failing({ error }: { error: Error }): never {
  throw error
}

const baseSettings: ClientSettingsAnswer = {
  environment: 'production',
  version: '2026.12.1',
  commit: null,
  releasePath: null,
  openPanelClientId: null,
  flags: {},
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/settings')
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('lazy chunk load failure recovery', () => {
  test('a failed lazy screen chunk keeps the app shell mounted, shows a reload alert, and reports through onCaughtError', async () => {
    const api = installFakeApi()
    const channel = api.channels[0]
    if (!channel) throw new Error('expected fake channel')

    const bootstrap: AppBootstrap = {
      signedIn: true,
      user: {
        email: api.me.email,
        name: api.me.name,
        createdAt: api.me.createdAt,
      },
      channels: [channel],
      channelsNeedNames: false,
      preferences: preferencesAnswerOf(api.preferences),
      support: api.support,
      entitlements: api.entitlements,
    }

    const caught: unknown[] = []
    const uncaught: unknown[] = []
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container, {
      onCaughtError: (error) => caught.push(error),
      onUncaughtError: (error) => uncaught.push(error),
    })

    try {
      await act(async () => {
        root.render(
          createElement(
            StrictMode,
            null,
            createElement(
              CSPProvider,
              { disableStyleElements: true },
              createElement(App, {
                landingMessage: null,
                clientSettings: baseSettings,
                initialBootstrap: bootstrap,
              }),
            ),
          ),
        )
      })
      await settle()

      // The root must NOT unmount to a blank page; the alert and reload action stay visible.
      expect(uncaught).toEqual([])
      expect(caught).toHaveLength(1)
      const alert = container.querySelector('[role="alert"]')
      expect(alert).not.toBeNull()
      expect(container.querySelector('button')?.textContent).toBeTruthy()
      expect(container.textContent).toContain('Reload')
    } finally {
      act(() => root.unmount())
      container.remove()
    }
  })

  test('installPreloadErrorHandler prevents the default error and reloads once on vite:preloadError', () => {
    const target = new EventTarget()
    const store = new Map<string, string>()
    const reload = vi.fn()
    const dispose = installPreloadErrorHandler({
      target,
      storage: () => ({
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => {
          store.set(key, value)
        },
      }),
      reload,
      now: () => 100_000,
    })

    const event = new Event('vite:preloadError', { cancelable: true })
    target.dispatchEvent(event)
    dispose()

    expect(event.defaultPrevented).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('installPreloadErrorHandler does not loop reloads when vite:preloadError fires again inside the guard window', () => {
    const target = new EventTarget()
    const store = new Map<string, string>()
    const reload = vi.fn()
    let clock = 100_000
    const dispose = installPreloadErrorHandler({
      target,
      storage: () => ({
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => {
          store.set(key, value)
        },
      }),
      reload,
      now: () => clock,
      guardWindowMs: 30_000,
    })

    target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
    clock += 5_000
    const second = new Event('vite:preloadError', { cancelable: true })
    target.dispatchEvent(second)
    dispose()

    expect(reload).toHaveBeenCalledTimes(1)
    expect(second.defaultPrevented).toBe(false)
  })

  test('an error caught while the page reloads for a missing chunk is not reported, and one caught before is', () => {
    const target = new EventTarget()
    const reported: string[] = []
    const report = unlessReloading((error: unknown) => reported.push(String(error)))
    const dispose = installPreloadErrorHandler({
      target,
      storage: () => ({ getItem: () => null, setItem: () => {} }),
      reload: () => {},
      loadedByReload: () => false,
    })

    report('a render error')
    target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
    // What React catches next: Vite answers the prevented import with no module.
    report("Cannot read properties of undefined (reading 'Settings')")
    dispose()

    expect(reported).toEqual(['a render error'])
  })

  test('the alert speaks of a newer version for a missing chunk, and not for a render error', () => {
    const missingChunk = new TypeError('Failed to fetch dynamically imported module')
    const target = new EventTarget()
    // No reload: the guard still holds the last one, so Vite rejects the import with this error.
    const dispose = installPreloadErrorHandler({
      target,
      storage: () => ({ getItem: () => '100000', setItem: () => {} }),
      reload: () => {},
      now: () => 100_001,
    })
    onTestFinished(dispose)
    target.dispatchEvent(
      Object.assign(new Event('vite:preloadError', { cancelable: true }), {
        payload: missingChunk,
      }),
    )

    const alertFor = (error: Error) => {
      const container = document.createElement('div')
      const root = createRoot(container, { onCaughtError: () => {} })
      act(() =>
        root.render(createElement(ChunkErrorBoundary, null, createElement(Failing, { error }))),
      )
      const text = container.querySelector('[role="alert"] p')?.textContent
      act(() => root.unmount())
      return text
    }

    expect(alertFor(missingChunk)).toContain('newer version')
    const renderError = alertFor(new TypeError('Cannot read properties of undefined'))
    expect(renderError).toBeTruthy()
    expect(renderError).not.toContain('newer version')
  })

  test('a page that loads again inside the guard window, its chunk still missing, does not reload a second time', () => {
    const store = new Map<string, string>()
    const storage = () => ({
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    })
    const reload = vi.fn()
    let clock = 100_000
    // Each page load installs its own handler, and only the storage outlives the page: the dispose
    // forgets what the page held in memory.
    const loadPageMissingChunk = () => {
      const target = new EventTarget()
      const dispose = installPreloadErrorHandler({ target, storage, reload, now: () => clock })
      target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
      dispose()
    }

    loadPageMissingChunk()
    clock += 5_000
    loadPageMissingChunk()

    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('a page that cannot store the reload does not reload again once a reload loaded it', () => {
    const reload = vi.fn()
    const loadPageMissingChunk = (loadedByReload: boolean) => {
      const target = new EventTarget()
      const dispose = installPreloadErrorHandler({
        target,
        storage: () => ({
          getItem: () => null,
          setItem: () => {
            throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
          },
        }),
        reload,
        loadedByReload: () => loadedByReload,
      })
      const event = new Event('vite:preloadError', { cancelable: true })
      target.dispatchEvent(event)
      dispose()
      return event
    }

    loadPageMissingChunk(false)
    const afterReload = loadPageMissingChunk(true)

    expect(reload).toHaveBeenCalledTimes(1)
    // Left to Vite, the error reaches the boundary, which shows its alert.
    expect(afterReload.defaultPrevented).toBe(false)
  })

  test('a browser whose sessionStorage getter throws SecurityError still installs the handler, mounts the app, and falls back to the in-memory reload guard', async () => {
    installFakeApi()
    const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() {
        throw new DOMException('Access is denied for this document.', 'SecurityError')
      },
    })

    const reload = vi.fn()
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    let dispose: (() => void) | undefined

    try {
      // Called with the default `storage`, matching `main.tsx:16`.
      dispose = installPreloadErrorHandler({ reload })

      await act(async () => {
        root.render(
          createElement(
            StrictMode,
            null,
            createElement(
              CSPProvider,
              { disableStyleElements: true },
              createElement(App, {
                landingMessage: null,
                clientSettings: baseSettings,
                initialBootstrap: { signedIn: false },
              }),
            ),
          ),
        )
      })
      await settle()

      expect(container.textContent?.trim().length).toBeGreaterThan(0)

      const first = new Event('vite:preloadError', { cancelable: true })
      window.dispatchEvent(first)
      const second = new Event('vite:preloadError', { cancelable: true })
      window.dispatchEvent(second)

      expect(first.defaultPrevented).toBe(true)
      expect(second.defaultPrevented).toBe(false)
      expect(reload).toHaveBeenCalledTimes(1)
    } finally {
      dispose?.()
      act(() => root.unmount())
      container.remove()
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'sessionStorage', originalDescriptor)
      }
    }
  })
})
