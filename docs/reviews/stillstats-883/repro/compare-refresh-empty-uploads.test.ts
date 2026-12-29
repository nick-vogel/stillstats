// @vitest-environment happy-dom
// Limits: renders App in happy-dom against fake-api.ts (no CSS layout), asserting the held marker
// row DOM nodes directly rather than pixel heights.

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

const summaryPath = `/api/channels/${fakeChannel.id}/summary`
let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('stillstats#883 repro: compare refresh with empty uploads drops held marker rows', () => {
  test('marker rows stay held when a compare refresh lands with empty uploads before readLateUploads settles', async () => {
    const api = installFakeApi({
      chartChoice: ['engagedViews', 'watchTime'],
      compareToEarlierRange: false,
    })
    api.summaryDays = [
      { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
      { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
    ]
    api.summaryUploads = []
    api.summaryUploadsPending = true

    const answer = globalThis.fetch
    const heldMarkers = Promise.withResolvers<object>()
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const url = new URL(input, 'http://localhost')
      if (url.pathname === summaryPath && !url.searchParams.has('uploads')) {
        return heldMarkers.promise
      }
      return answer(input, init)
    })

    rendered = await renderApp('?window=last28')
    const { container } = rendered
    await vi.waitFor(
      async () => {
        await settle()
        if (!container.querySelector('.metric-chart .chart')) throw new Error('No chart yet')
      },
      { timeout: 5000 },
    )

    const markerRows = () =>
      container.querySelectorAll(
        '.metric-charts .upload-markers, .metric-charts .placeholder-upload-markers',
      ).length

    expect(markerRows()).toBe(2)

    api.summaryUploadsPending = false
    const change = container.querySelector<HTMLInputElement>('.controls-bar input[role="switch"]')
    if (!change) throw new Error('No change switch')
    await act(async () => change.click())
    await settle()

    expect(markerRows()).toBe(2)
  })
})
