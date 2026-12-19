// @vitest-environment happy-dom
// Limits: mocks `./PhoneVideoList.tsx` to throw a dynamic import failure in happy-dom rather than
// serving a stale asset hash over HTTP; Nick checks open-tab recovery after a real staging deploy.

import { CSPProvider } from '@base-ui/react/csp-provider'
import {
  type AppBootstrap,
  type ClientSettingsAnswer,
  preferencesAnswerOf,
} from '@creator-analytics/api-types'
import { act, createElement, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from './App.tsx'
import { installFakeApi, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./PhoneVideoList.tsx', () => ({
  PhoneVideoList: () => {
    throw new TypeError(
      'Failed to fetch dynamically imported module: /app/assets/PhoneVideoList-old.js',
    )
  },
}))

const settingsWithPhoneControls: ClientSettingsAnswer = {
  environment: 'production',
  version: '2026.12.1',
  commit: null,
  releasePath: null,
  openPanelClientId: null,
  flags: { release_phone_controls: true },
}

function setViewport(size: { width: number; height: number }): void {
  const happyWindow = window as unknown as {
    happyDOM?: { setViewport: (next: { width: number; height: number }) => void }
  }
  happyWindow.happyDOM?.setViewport(size)
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/?window=last28')
  setViewport({ width: 375, height: 812 })
})

afterEach(() => {
  document.body.innerHTML = ''
  setViewport({ width: 1024, height: 768 })
  vi.unstubAllGlobals()
})

describe('lazy PhoneVideoList chunk load failure recovery (stillstats#573)', () => {
  test('a failed PhoneVideoList chunk keeps the app shell mounted, shows a reload alert, and reports through onCaughtError', async () => {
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
                clientSettings: settingsWithPhoneControls,
                initialBootstrap: bootstrap,
              }),
            ),
          ),
        )
      })
      await vi.waitFor(
        async () => {
          await settle()
          expect(container.querySelector('.video-list [role="alert"]')).not.toBeNull()
        },
        { timeout: 5000, interval: 20 },
      )

      expect(uncaught).toEqual([])
      expect(caught).toHaveLength(1)
      const alert = container.querySelector('.video-list [role="alert"]')
      expect(alert).not.toBeNull()
      expect(alert?.textContent).toContain('Reload')
      expect(container.querySelector('.controls-bar')).not.toBeNull()
    } finally {
      act(() => root.unmount())
      container.remove()
    }
  })
})
