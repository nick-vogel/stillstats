// @vitest-environment happy-dom
// Repro for stillstats#571 adversarial finding 1:
// On a phone with `release_phone_controls` on, `chartFirstOrderOf` emits the "Add a chart" heading
// whenever any uncharted metric card exists, even when none of those cards can draw a chart (no
// revenue consent, unmonetized / zero revenue, free tier, or a range before stored history starts).
//
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-571/repro/vitest.config.ts --root .
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'
import {
  appliedCopyOf,
  type Layout,
  type Preferences,
} from '../../../../packages/api-types/src/index.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  localStorage.clear()
})

function setViewport(viewport: { width: number; height: number }): void {
  ;(
    window as unknown as { happyDOM: { setViewport(size: typeof viewport): void } }
  ).happyDOM.setViewport(viewport)
}

const phone = { width: 375, height: 812 }

function chartFirstApi(saved: Preferences = {}): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: true },
  }
  api.summaryDays = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      subscribersGained: 12,
      subscribersLost: 2,
      averageViewDuration: 150,
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      subscribersGained: 10,
      subscribersLost: 1,
      averageViewDuration: 165,
    },
  ]
  return api
}

function customLayout(types: Layout['cards'][number]['type'][]): Preferences {
  const { from: _, ...everything } = appliedCopyOf('everything')
  return { layout: { ...everything, cards: types.map((type) => ({ type, width: 12 })) } }
}

describe('stillstats#571 finding 1: "Add a chart" renders with zero addable charts', () => {
  test('omits "Add a chart" when the only remaining metric card is revenue without revenue consent (placeholder and landed)', async () => {
    setViewport(phone)
    const api = chartFirstApi(customLayout(['engagedViews', 'charts', 'revenue']))
    const held = api.hold('GET /api/channels/c-1/summary')
    rendered = await renderApp()

    expect(rendered.container.querySelector('.placeholders .summary-add-chart')).toBeNull()

    held.release()
    await settle()

    expect(
      rendered.container.querySelector(
        '.summary-grid:not(.placeholders .summary-grid) .summary-add-chart',
      ),
    ).toBeNull()
  })

  test('omits "Add a chart" when the only remaining metric cards are impressions and CTR with no stored history', async () => {
    setViewport(phone)
    chartFirstApi(customLayout(['engagedViews', 'charts', 'impressions', 'ctr']))
    rendered = await renderApp()

    expect(
      rendered.container.querySelector(
        '.summary-grid:not(.placeholders .summary-grid) .summary-add-chart',
      ),
    ).toBeNull()
  })

  test('omits "Add a chart" in Everything without stored history once every drawable chart is already on', async () => {
    setViewport(phone)
    const api = chartFirstApi({
      chartChoice: [
        'engagedViews',
        'watchTime',
        'revenue',
        'views',
        'subscribersGained',
        'averageViewDuration',
        'subscribers',
      ],
    })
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
    api.summaryDays = api.summaryDays.map((day, index) => ({
      ...day,
      estimatedRevenue: index === 0 ? 3 : 2.48,
      estimatedAdRevenue: index === 0 ? 1.5 : 1.24,
      estimatedRedPartnerRevenue: 0,
    }))
    rendered = await renderApp()

    expect(
      rendered.container.querySelector(
        '.summary-grid:not(.placeholders .summary-grid) .summary-add-chart',
      ),
    ).toBeNull()
  })
})
