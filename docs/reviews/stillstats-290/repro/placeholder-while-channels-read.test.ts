// @vitest-environment happy-dom
// Repro for pre-pr-review-1.md, finding 1 (stillstats#290, adversarial pass).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-290/repro/vitest.config.ts --root .
// It renders App against the fake API with `release_chart_toggles` on and no embedded bootstrap,
// holds the channel list's read and the summary's, and counts the chart places the placeholder
// holds before the channel list lands, after it lands, and the charts that land.

import type { ChannelDay, Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import { revenueOnlySaved } from '../../../../apps/web/src/layout-seeds.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

/** A channel with revenue consent whose days carry revenue, with `release_chart_toggles` on. */
function consentedApi(saved: Preferences): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_chart_toggles: true },
  }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 2.74,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  const days: ChannelDay[] = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  api.summaryDays = days.map((day, index) => ({
    ...day,
    estimatedRevenue: index === 0 ? 3 : 2.48,
    estimatedAdRevenue: index === 0 ? 1.5 : 1.24,
    estimatedRedPartnerRevenue: 0,
  }))
  api.summaryUploads = [
    { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
  ]
  return api
}

const placesIn = (root: Element | null, legend: string, markers: string) => ({
  charts: root?.querySelectorAll('.metric-chart').length,
  legends: root?.querySelectorAll(legend).length,
  markerRows: root?.querySelectorAll(markers).length,
})

const heldIn = (container: HTMLElement) =>
  placesIn(
    container.querySelector('.placeholders'),
    '.placeholder-legend',
    '.placeholder-upload-markers',
  )

/** The places held before the channel list lands, after it lands, and the charts that land. */
async function placesThrough(saved: Preferences) {
  const api = consentedApi(saved)
  // StrictMode runs each read's effect twice, so each read is held twice.
  const channels = [api.hold('GET /api/channels'), api.hold('GET /api/channels')]
  const summaries = [
    api.hold('GET /api/channels/c-1/summary'),
    api.hold('GET /api/channels/c-1/summary'),
  ]
  rendered = await renderApp()
  const { container } = rendered
  const beforeChannels = heldIn(container)
  await act(async () => {
    for (const read of channels) read.release()
  })
  await settle()
  const afterChannels = heldIn(container)
  await act(async () => {
    for (const read of summaries) read.release()
  })
  await settle()
  const landed = placesIn(
    container.querySelector('.metric-charts'),
    '.views-chart-legend',
    '.upload-markers-track',
  )
  return { beforeChannels, afterChannels, landed }
}

describe('the charts placeholder holds the same places before the channel list lands as after it, with release_chart_toggles on', () => {
  test('a saved choice of engaged views, revenue and RPM on a channel with revenue consent', async () => {
    const { beforeChannels, afterChannels, landed } = await placesThrough({
      chartChoice: ['engagedViews', 'revenue', 'rpm'],
      chartCard: 'engagedViews',
    })

    expect(landed).toEqual({ charts: 3, legends: 1, markerRows: 2 })
    expect(afterChannels).toEqual(landed)
    expect(beforeChannels).toEqual(afterChannels)
  })

  test('Revenue only with nothing saved, on a channel with revenue consent', async () => {
    const { beforeChannels, afterChannels, landed } = await placesThrough(revenueOnlySaved)

    expect(landed).toEqual({ charts: 1, legends: 0, markerRows: 0 })
    expect(afterChannels).toEqual(landed)
    expect(beforeChannels).toEqual(afterChannels)
  })
})
