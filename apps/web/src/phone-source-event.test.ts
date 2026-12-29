// @vitest-environment happy-dom
// Limits: the app runs against the fake API. The mock observes events at track, not delivery
// to OpenPanel. Nick checks delivery on staging.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { renderPhoneFilters, settle, setViewport } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

// A separate module graph gives this test a fresh page session. An impressions sort in
// phone-video-list.test.ts consumes the same once-per-session event.
test('the first source picked in Filters sends repackaging_view_opened and the second sends nothing', async () => {
  const { app, filters } = await renderPhoneFilters()
  try {
    await act(async () => filters.click())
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
    setViewport({ width: 1024, height: 768 })
  }
})
