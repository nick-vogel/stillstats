// @vitest-environment happy-dom
// Repro for pre-pr-review-1.md, finding 1 (stillstats#292, adversarial pass).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-292/repro/vitest.config.ts --root .
// It renders App on a video's detail address against the fake API with `release_chart_toggles` on
// and no embedded bootstrap, holds the channel list's read and the video's, and counts the chart
// places the detail's placeholder holds before the channel list lands, after it lands, and the
// charts that land. happy-dom lays nothing out, so it counts places and shows no height.

import type { Preferences } from '@creator-analytics/api-types'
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

const amounts = (estimatedRevenue: number) => ({
  estimatedRevenue,
  estimatedAdRevenue: estimatedRevenue / 2,
  estimatedRedPartnerRevenue: 0,
})

/** A channel with revenue consent whose video earned on both its days, with the flag on. */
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
  api.days = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      ...amounts(3),
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      ...amounts(2.48),
    },
  ]
  api.detailRevenue = { ...amounts(5.48), currency: 'USD' }
  return api
}

const placesIn = (root: Element | null, legend: string) => ({
  charts: root?.querySelectorAll('.metric-chart').length,
  legends: root?.querySelectorAll(legend).length,
})

const heldIn = (container: HTMLElement) =>
  placesIn(container.querySelector('[aria-busy="true"] .metric-charts'), '.placeholder-legend')

const detailRead = 'GET /api/channels/c-1/videos/video-1'

/** The places held before the channel list lands, after it lands, and the charts that land. */
async function placesThrough(saved: Preferences) {
  const api = consentedApi(saved)
  // StrictMode runs each read's effect twice, so each read is held twice.
  const channels = [api.hold('GET /api/channels'), api.hold('GET /api/channels')]
  const details = [api.hold(detailRead), api.hold(detailRead)]
  rendered = await renderApp('videos/video-1')
  const { container } = rendered
  const beforeChannels = heldIn(container)
  await act(async () => {
    for (const read of channels) read.release()
  })
  await settle()
  const afterChannels = heldIn(container)
  await act(async () => {
    for (const read of details) read.release()
  })
  await settle()
  const landed = placesIn(container.querySelector('section.metric-charts'), '.views-chart-legend')
  return { beforeChannels, afterChannels, landed }
}

describe("a video's charts placeholder holds the same places before the channel list lands as after it, with release_chart_toggles on", () => {
  test('a saved choice of revenue and RPM on a channel with revenue consent', async () => {
    const { beforeChannels, afterChannels, landed } = await placesThrough({
      chartChoice: ['revenue', 'rpm'],
      chartCard: 'revenue',
    })

    expect(landed).toEqual({ charts: 2, legends: 0 })
    expect(afterChannels).toEqual(landed)
    expect(beforeChannels).toEqual(afterChannels)
  })

  test('a saved choice of engaged views and revenue on a channel with revenue consent', async () => {
    const { beforeChannels, afterChannels, landed } = await placesThrough({
      chartChoice: ['engagedViews', 'revenue'],
      chartCard: 'engagedViews',
    })

    expect(landed).toEqual({ charts: 2, legends: 1 })
    expect(afterChannels).toEqual(landed)
    expect(beforeChannels).toEqual(afterChannels)
  })

  test('Revenue only with nothing saved, on a channel with revenue consent', async () => {
    const { beforeChannels, afterChannels, landed } = await placesThrough(revenueOnlySaved)

    expect(landed).toEqual({ charts: 1, legends: 0 })
    expect(afterChannels).toEqual(landed)
    expect(beforeChannels).toEqual(afterChannels)
  })
})
