// @vitest-environment happy-dom
// Limits: the app runs against the fake API. The mock observes events at track, not delivery
// to OpenPanel. Nick checks delivery on staging.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { pickerApi, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

// A separate module graph gives this test a fresh page session. An impressions sort in
// phone-video-list.test.ts consumes the same once-per-session event.
test('the first source picked in Filters sends repackaging_view_opened and the second sends nothing', async () => {
  const api = pickerApi(true)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: true },
  }
  api.listHistory = { firstDay: '2026-01-01', newestDay: '2026-12-12' }
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport: (size: { width: number; height: number }) => void }
  }
  happyDOM.setViewport({ width: 375, height: 812 })
  const app = await renderApp('?window=last28')
  try {
    const button = await vi.waitFor(
      async () => {
        await settle()
        const found = app.container.querySelector<HTMLButtonElement>(
          '.video-list [aria-label="Filters"]',
        )
        if (!found) throw new Error('No Filters button')
        return found
      },
      { timeout: 5000 },
    )
    await act(async () => button.click())
    const source = await vi.waitFor(
      async () => {
        await settle()
        const found = document.querySelector<HTMLSelectElement>('.video-filters select')
        if (!found) throw new Error('No traffic source select')
        return found
      },
      { timeout: 5000 },
    )
    vi.mocked(track).mockClear()
    for (const value of ['YT_SEARCH', 'EXT_URL']) {
      await act(async () => {
        source.value = value
        source.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await settle()
      expect(app.address()).toContain(`trafficSource=${value}`)
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: 'repackaging_view_opened', source: 'YT_SEARCH' }],
      ])
    }
  } finally {
    app.unmount()
    happyDOM.setViewport({ width: 1024, height: 768 })
  }
})
