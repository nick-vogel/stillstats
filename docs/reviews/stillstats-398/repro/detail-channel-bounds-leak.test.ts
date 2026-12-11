// @vitest-environment happy-dom
// Repro for stillstats#398 Finding 2:
// Switching channel on VideoDetail while keeping the same video id leaks the previous channel's
// lastProcessedDay into the new channel's useChannelBounds because viewOfVideo checks only video id
// and the bounds effect runs in the same commit as useViewInSavedCurrency's setView(null).
//
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-398/repro/vitest.config.ts --root . docs/reviews/stillstats-398/repro/detail-channel-bounds-leak.test.ts

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

describe('VideoDetail bounds do not leak across channels (stillstats#398)', () => {
  test('changing channel on the same video path clears c-1 processed day while c-2 loads', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: true } }
    api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]

    rendered = await renderApp('videos/video-1?channel=c-1&window=last28')
    const bar = () => document.querySelector<HTMLElement>('.controls-bar')!
    expect(bar().textContent).toContain('Data through October 4, 2026')

    const inner = globalThis.fetch
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      new URL(input, 'http://localhost').pathname.startsWith('/api/channels/c-2/')
        ? new Promise<Response>(() => {})
        : inner(input, init),
    )

    await act(async () => {
      window.history.pushState(null, '', '/videos/video-1?channel=c-2&window=last28')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()

    expect(bar().textContent).not.toContain('Data through')
    expect(bar().querySelector('button[aria-label="About the processed data"]')).toBeNull()
  })
})
