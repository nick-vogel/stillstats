// @vitest-environment happy-dom
// Limits: these tests run in happy-dom against fake-api.ts rather than a real browser with live
// network preloads; Nick checks real /app/ hydration and chart rendering in a signed-in browser.
import type { AppBootstrap, ClientSettingsAnswer } from '@creator-analytics/api-types'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { readBootstrap, readEmbeddedClientSettings } from './bootstrap.ts'
import { bootstrapOf, installFakeApi, mountFromBootstrap } from './fake-api.ts'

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
  test('hydrates a signed-in session without issuing /api/me, /api/channels, preferences, support, or entitlements requests', async () => {
    const api = installFakeApi()
    const channel = api.channels[0]
    if (!channel) throw new Error('expected fake channel')

    const app = await mountFromBootstrap(bootstrapOf(api), baseSettings)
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

    const bootstrap = {
      ...bootstrapOf(api),
      channels: [{ ...channel, title: null, handle: null }],
      channelsNeedNames: true,
    }

    const app = await mountFromBootstrap(bootstrap, baseSettings)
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
    const app = await mountFromBootstrap({ signedIn: false }, baseSettings)
    try {
      const routes = api.requests.map((r) => `${r.method} ${r.path}`)
      expect(routes).not.toContain('GET /api/me')
      expect(app.container.textContent).toContain('Sign in with Google')
    } finally {
      app.unmount()
    }
  })
})
