// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), which lays nothing
// out, so they show which markers and which places the page holds and that the cards and the charts
// stay the same elements, never a height in pixels. The marker row and its place share one height in
// the stylesheet, which the browser walk (`pnpm test:browser`) measures in Chrome.

import type { SummaryUpload } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

const summaryPath = `/api/channels/${fakeChannel.id}/summary`
const summaryRead = `GET ${summaryPath}`

const october: SummaryUpload[] = [
  { id: 'v-1', title: 'First of October', publishDay: '2026-10-03', format: 'video' },
  { id: 'v-2', title: 'Second of October', publishDay: '2026-10-04', format: 'short' },
]
const otherView: SummaryUpload[] = [
  { id: 'v-9', title: 'Of another view', publishDay: '2026-10-03', format: 'live' },
]

let api: FakeApi
let rendered: RenderedApp | null = null

beforeEach(() => {
  api = installFakeApi({ chartChoice: ['engagedViews', 'watchTime'] })
  api.summaryDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  api.summaryUploads = october
  api.summaryUploadsPending = true
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

/**
 * Renders the channel screen, and waits for its charts' chunk. StrictMode sends the screen's first
 * read twice, and the page takes the second.
 */
async function render(address = '?window=last28'): Promise<HTMLElement> {
  rendered = await renderApp(address)
  const { container } = rendered
  await vi.waitFor(
    async () => {
      await settle()
      if (!container.querySelector('.metric-chart .chart')) throw new Error('No chart yet')
    },
    { timeout: 5000 },
  )
  return container
}

/** Follows the browser's Back or Forward to `address`. */
async function goTo(address: string): Promise<void> {
  await act(async () => {
    window.history.pushState(null, '', `/${address}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

async function release(held: { release(): void }): Promise<void> {
  await act(async () => held.release())
  await settle()
}

/** The names of the markers under the charts, as a screen reader hears them. */
function markersIn(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('fieldset.upload-markers .upload-marker')].map((marker) =>
    marker.getAttribute('aria-label'),
  )
}

/** How many marker rows the charts hold a place for: the landed rows and the places without one. */
function markerRowsIn(container: HTMLElement): number {
  return container.querySelectorAll(
    '.metric-charts .upload-markers, .metric-charts .placeholder-upload-markers',
  ).length
}

/** The summary's requests for its uploads alone, which ask for the markers. */
function markerReads(): number {
  return api.requests.filter(
    ({ path, query }) => path === summaryPath && query.get('uploads') === 'only',
  ).length
}

interface HeldMarkers {
  answerWith(uploads: SummaryUpload[] | null): Promise<void>
  fail(): Promise<void>
}

/**
 * Holds the request for the markers, which the page sends once its first read has landed. Every
 * other request is answered at once.
 */
function holdMarkers(): HeldMarkers[] {
  const answer = globalThis.fetch
  const held: HeldMarkers[] = []
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://localhost')
    if (url.pathname !== summaryPath || url.searchParams.get('uploads') !== 'only') {
      return answer(input, init)
    }
    await answer(input, init)
    const { promise, resolve } = Promise.withResolvers<object>()
    const settleWith = async (value: object) => {
      await act(async () => resolve(value))
      await settle()
    }
    held.push({
      answerWith: (uploads) =>
        settleWith({ ok: true, status: 200, json: async () => ({ uploads }) }),
      fail: () =>
        settleWith({ ok: false, status: 502, json: async () => ({ refusal: 'google_failed' }) }),
    })
    return promise
  })
  return held
}

describe('the upload markers land after the numbers (stillstats#883)', () => {
  test('the cards and the charts show while the markers are read, and the markers land in the place held for them, with every card and chart kept', async () => {
    const markers = holdMarkers()
    const container = await render()

    const card = container.querySelector('[data-card-type="engagedViews"] .card')
    const charts = [...container.querySelectorAll('.metric-chart .chart')]
    const rowsHeld = markerRowsIn(container)
    expect(card?.textContent).toContain('1,200')
    expect(charts).toHaveLength(2)
    expect(markersIn(container)).toEqual([])
    // Under the first chart and under the last.
    expect(rowsHeld).toBe(2)
    expect(markers).toHaveLength(1)

    const draws = rendered?.watchDraws() ?? []
    await markers[0]?.answerWith(october)

    expect(markersIn(container)).toEqual(['Video: First of October', 'Short: Second of October'])
    expect(markerRowsIn(container)).toBe(rowsHeld)
    expect(container.querySelector('[data-card-type="engagedViews"] .card')).toBe(card)
    expect([...container.querySelectorAll('.metric-chart .chart')]).toEqual(charts)
    expect(draws.length).toBeGreaterThan(0)
    expect(draws.every((text) => text.includes('Engaged views1,200'))).toBe(true)
    expect(markerReads()).toBe(1)
  })

  test('the request for the markers names the days on the charts, whatever days the window covers by then', async () => {
    const markers = holdMarkers()
    await render('?window=last7')

    expect(markers).toHaveLength(1)
    const asked = api.requests.filter(({ query }) => query.get('uploads') === 'only')
    expect(asked.map(({ query }) => query.toString())).toEqual([
      'window=custom&from=2026-10-03&to=2026-10-04&uploads=only',
    ])
  })

  test('a summary with no day yet asks for no markers', async () => {
    api.summaryDays = []
    rendered = await renderApp('?window=last28')
    await settle()

    expect(rendered.container.querySelector('[data-card-type="engagedViews"] .card')).not.toBeNull()
    expect(markerReads()).toBe(0)
    expect(rendered.container.querySelector('.placeholder-upload-markers')).toBeNull()
  })

  test('with the list in the cache, the markers come with the numbers, in one request', async () => {
    api.summaryUploadsPending = false

    const container = await render()

    expect(markersIn(container)).toEqual(['Video: First of October', 'Short: Second of October'])
    expect(markerReads()).toBe(0)
    const reads = api.requests.filter(({ path }) => path === summaryPath)
    expect(new Set(reads.map(({ query }) => query.toString()))).toEqual(
      new Set(['window=last28&uploads=when-cached']),
    )
  })

  test.for([
    { outcome: 'refused', land: (held?: HeldMarkers) => held?.fail() },
    { outcome: 'no longer being read', land: (held?: HeldMarkers) => held?.answerWith(null) },
  ])(
    'markers that are $outcome leave the numbers, the charts and the held place, say nothing, and are not asked for again',
    async ({ land }) => {
      const markers = holdMarkers()
      const container = await render()
      const rowsHeld = markerRowsIn(container)

      await land(markers[0])
      await settle()

      expect(
        container.querySelector('[data-card-type="engagedViews"] .card')?.textContent,
      ).toContain('1,200')
      expect(container.querySelector('.metric-chart .chart')).not.toBeNull()
      expect(container.querySelector('[role="alert"]')).toBeNull()
      expect(markersIn(container)).toEqual([])
      expect(markerRowsIn(container)).toBe(rowsHeld)
      expect(markerReads()).toBe(1)
    },
  )

  test('a window that turns out to have no upload keeps the held place, so nothing under it moves', async () => {
    const markers = holdMarkers()
    const container = await render()
    const rowsHeld = markerRowsIn(container)

    await markers[0]?.answerWith([])

    expect(markersIn(container)).toEqual([])
    expect(markerRowsIn(container)).toBe(rowsHeld)
    expect(container.querySelector('.placeholder-upload-markers')).toBeNull()
  })

  test("one view's markers never land on another: not on the window chosen while they were read, nor on the same window left and returned to", async () => {
    const markers = holdMarkers()
    const container = await render('?window=last28')
    await goTo('?window=last7')
    expect(markers).toHaveLength(2)

    await markers[0]?.answerWith(otherView)
    expect(markersIn(container)).toEqual([])

    await goTo('?window=last28')
    expect(markers).toHaveLength(3)
    await markers[1]?.answerWith(otherView)
    expect(markersIn(container)).toEqual([])

    await markers[2]?.answerWith(october)
    expect(markersIn(container)).toEqual(['Video: First of October', 'Short: Second of October'])
  })

  test('a format chosen while the markers are read answers whole, and the late markers of every format stay off it', async () => {
    api.summaryDaysByFormat = { short: api.summaryDays }
    const markers = holdMarkers()
    const container = await render('?window=last28')
    api.summaryUploads = october.slice(1)

    await goTo('?window=last28&format=short')
    await markers[0]?.answerWith(otherView)

    expect(markersIn(container)).toEqual(['Short: Second of October'])
    expect(markers).toHaveLength(1)
  })

  test('a summary read again for its change, while the list is still being read, keeps the one request for the markers and takes their answer', async () => {
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    const markers = holdMarkers()
    const container = await render()
    const change = container.querySelector<HTMLInputElement>('.controls-bar input[role="switch"]')
    if (!change) throw new Error('No change switch')
    const refresh = api.hold(summaryRead)

    await act(async () => change.click())
    await settle()
    await release(refresh)
    await markers[0]?.answerWith(october)

    expect(markersIn(container)).toEqual(['Video: First of October', 'Short: Second of October'])
    expect(markerReads()).toBe(1)
  })
})
