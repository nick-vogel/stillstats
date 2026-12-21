// @vitest-environment happy-dom
// Limits: mocks the phone list and sheet chunks to throw a dynamic import failure in happy-dom rather than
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
let stale: 'PhoneVideoList' | 'VideoSheets'
vi.mock(import('./PhoneVideoList.tsx'), async (original) => {
  const { PhoneVideoList } = await original()
  return {
    PhoneVideoList: (props) => {
      if (stale === 'PhoneVideoList') {
        throw new TypeError(
          'Failed to fetch dynamically imported module: /app/assets/PhoneVideoList-old.js',
        )
      }
      return createElement(PhoneVideoList, props)
    },
  }
})
vi.mock('./VideoSheets.tsx', () => ({
  default: () => {
    throw new TypeError(
      'Failed to fetch dynamically imported module: /app/assets/VideoSheets-old.js',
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
  test.each(['PhoneVideoList', 'VideoSheets'] as const)(
    'a failed %s chunk keeps the app shell mounted, shows a reload alert, and reports through onCaughtError',
    async (chunk) => {
      stale = chunk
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
        if (chunk === 'VideoSheets') {
          await vi.waitFor(async () => {
            await settle()
            expect(container.querySelector('.video-list-phone-title')).not.toBeNull()
            expect(container.querySelector('.video-list [aria-label="Filters"]')).not.toBeNull()
          })
          expect(caught).toHaveLength(0)
          await act(async () =>
            container
              .querySelector<HTMLButtonElement>('.video-list [aria-label="Filters"]')
              ?.click(),
          )
        }
        await vi.waitFor(
          async () => {
            await settle()
            expect(container.querySelector('.video-list [role="alert"]')).not.toBeNull()
          },
          { timeout: 5000, interval: 20 },
        )

        expect(uncaught).toEqual([])
        expect(caught).toHaveLength(1)
        expect(String(caught[0])).toContain(`${chunk}-old.js`)
        if (chunk === 'VideoSheets')
          expect(container.querySelector('.video-list-phone-title')).not.toBeNull()
        const alert = container.querySelector('.video-list [role="alert"]')
        expect(alert).not.toBeNull()
        expect(alert?.textContent).toContain('Reload')
        expect(container.querySelector('.controls-bar')).not.toBeNull()
      } finally {
        act(() => root.unmount())
        container.remove()
      }
    },
  )
})
