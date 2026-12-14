// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { processedNoteName } from '../../../../apps/web/src/processing.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const line = 'Data through October 4, 2026'
const note =
  'YouTube has processed data up to October 4, 2026. New numbers usually take two to three days to appear.'

const sampleDays = [
  {
    day: '2026-10-03',
    engagedViews: 100,
    views: 150,
    estimatedMinutesWatched: 300,
    subscribersGained: 5,
    subscribersLost: 1,
  },
  {
    day: '2026-10-04',
    engagedViews: 120,
    views: 170,
    estimatedMinutesWatched: 360,
    subscribersGained: 6,
    subscribersLost: 0,
  },
]

function bar(): HTMLElement {
  const only = document.querySelector<HTMLElement>('.controls-bar')
  if (!only) throw new Error('No controls bar rendered')
  return only
}

describe('stillstats#385 repro: channel summary processed note when video list fails or lags', () => {
  test('when the video list fails while the summary succeeds, the controls bar still shows the processed line', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: true } }
    api.summaryDays = sampleDays
    // StrictMode issues two initial reads of the video list.
    api.failNext('GET /api/channels/c-1/videos', 'status')
    api.failNext('GET /api/channels/c-1/videos', 'status')

    rendered = await renderApp('?window=last28')

    expect(document.querySelector('.summary-grid')).not.toBeNull()
    expect(document.querySelector('.metric-charts')).not.toBeNull()
    expect(document.body.textContent).not.toContain(note)
    expect(bar().textContent).toContain(line)
    expect(bar().querySelector(`button[aria-label="${processedNoteName}"]`)).not.toBeNull()
  })

  test('when the summary lands before the video list, the controls bar shows the processed line immediately', async () => {
    const api = installFakeApi()
    api.clientSettings = { ...api.clientSettings, flags: { release_summary_rhythm: true } }
    api.summaryDays = sampleDays
    const reads = [
      api.hold('GET /api/channels/c-1/videos'),
      api.hold('GET /api/channels/c-1/videos'),
    ]

    rendered = await renderApp('?window=last28')
    const barTextBeforeVideos = bar().textContent ?? ''

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(document.querySelector('.summary-grid')).not.toBeNull()
    expect(barTextBeforeVideos).toContain(line)
  })
})
