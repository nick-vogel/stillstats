// @vitest-environment happy-dom
// Limits: these tests run in happy-dom against fake-api.ts rather than a real browser with live
// network preloads; Nick checks real /app/ hydration and chart rendering in a signed-in browser.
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
import { readBootstrap, readEmbeddedClientSettings } from './bootstrap.ts'
import { installFakeApi, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

function addMeta(name: string, content: string): HTMLMetaElement {
  const meta = document.createElement('meta')
  meta.setAttribute('name', name)
  meta.setAttribute('content', content)
  document.head.append(meta)
  return meta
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
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('embedded HTML metadata readers', () => {
  test('readEmbeddedClientSettings parses embedded JSON without removing the meta tag', () => {
    addMeta('stillstats-client-settings', JSON.stringify(baseSettings))

    expect(readEmbeddedClientSettings()).toEqual(baseSettings)
    expect(document.querySelector('meta[name="stillstats-client-settings"]')).not.toBeNull()
  })

  test('readEmbeddedClientSettings returns null when absent or holding malformed JSON', () => {
    expect(readEmbeddedClientSettings()).toBeNull()
    addMeta('stillstats-client-settings', '{not-json')
    expect(readEmbeddedClientSettings()).toBeNull()
  })

  test('readBootstrap parses and removes the meta tag so it is consumed once', () => {
    const payload: AppBootstrap = { signedIn: false }
    addMeta('stillstats-bootstrap', JSON.stringify(payload))

    expect(readBootstrap()).toEqual(payload)
    expect(readBootstrap()).toBeNull()
    expect(document.querySelector('meta[name="stillstats-bootstrap"]')).toBeNull()
  })

  test('readBootstrap removes the meta tag and returns null on malformed JSON', () => {
    addMeta('stillstats-bootstrap', '{broken')

    expect(readBootstrap()).toBeNull()
    expect(document.querySelector('meta[name="stillstats-bootstrap"]')).toBeNull()
  })
})

describe('App initialBootstrap hydration', () => {
  async function mountWithBootstrap(initialBootstrap: AppBootstrap) {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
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
              initialBootstrap,
            }),
          ),
        ),
      )
    })
    await settle()
    return {
      container,
      unmount() {
        act(() => root.unmount())
        container.remove()
      },
    }
  }

  test('hydrates a signed-in session without issuing /api/me, /api/channels, preferences, support, or entitlements requests', async () => {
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

    const app = await mountWithBootstrap(bootstrap)
    try {
      const routes = api.requests.map((r) => `${r.method} ${r.path}`)
      expect(routes).not.toContain('GET /api/me')
      expect(routes).not.toContain('GET /api/channels')
      expect(routes).not.toContain('GET /api/me/preferences')
      expect(routes).not.toContain('GET /api/me/support')
      expect(routes).not.toContain('GET /api/me/entitlements')
      expect(routes).toContain(`GET /api/channels/${channel.id}/summary`)
      expect(routes).toContain(`GET /api/channels/${channel.id}/videos`)
    } finally {
      app.unmount()
    }
  })

  test('refreshes /api/channels in the background when bootstrap marks channelsNeedNames true', async () => {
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
      channels: [{ ...channel, title: null, handle: null }],
      channelsNeedNames: true,
      preferences: preferencesAnswerOf(api.preferences),
      support: api.support,
      entitlements: api.entitlements,
    }

    const app = await mountWithBootstrap(bootstrap)
    try {
      const routes = api.requests.map((r) => `${r.method} ${r.path}`)
      expect(routes).not.toContain('GET /api/me')
      expect(routes).toContain('GET /api/channels')
    } finally {
      app.unmount()
    }
  })

  test('hydrates a signed-out bootstrap directly without fetching /api/me', async () => {
    const api = installFakeApi()
    const app = await mountWithBootstrap({ signedIn: false })
    try {
      const routes = api.requests.map((r) => `${r.method} ${r.path}`)
      expect(routes).not.toContain('GET /api/me')
      expect(app.container.textContent).toContain('Sign in with Google')
    } finally {
      app.unmount()
    }
  })
})
