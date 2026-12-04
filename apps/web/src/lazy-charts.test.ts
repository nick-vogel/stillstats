// @vitest-environment happy-dom
// Limits: this test suspends MetricCharts in happy-dom to verify the Suspense placeholder fallback
// and swap-in while summary cards stay visible; Nick checks live chunk loading in Chrome.
import { CSPProvider } from '@base-ui/react/csp-provider'
import type { ChannelSummaryAnswer, ListedChannel } from '@creator-analytics/api-types'
import { act, createElement, StrictMode, use } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ChannelSummaryFigures } from './ChannelSummaryFigures.tsx'
import { CanUpgradeContext } from './can-upgrade.ts'
import { PreferencesContext } from './preferences.ts'
import { routeOf } from './route.ts'

const chartGate = vi.hoisted(() => {
  let pending = true
  let release!: () => void
  let blocker = new Promise<void>((resolve) => {
    release = () => {
      pending = false
      resolve()
    }
  })
  return {
    reset() {
      pending = true
      blocker = new Promise<void>((resolve) => {
        release = () => {
          pending = false
          resolve()
        }
      })
    },
    isPending: () => pending,
    promise: () => blocker,
    release: () => release(),
  }
})

vi.mock('./MetricCharts.tsx', () => ({
  MetricCharts: () => {
    if (chartGate.isPending()) use(chartGate.promise())
    return createElement('div', { 'data-testid': 'metric-charts-loaded' }, 'Loaded charts')
  },
}))

const channel: ListedChannel = {
  id: 'ch-lazy',
  youtubeChannelId: 'UC-lazy',
  title: 'Lazy Channel',
  handle: '@lazy',
  revenueConsentedAt: null,
}

const summaryAnswer: ChannelSummaryAnswer = {
  window: 'last28',
  format: 'all',
  engagedViews: 220,
  views: 440,
  estimatedMinutesWatched: 660,
  subscribersGained: 12,
  averageViewDuration: 90,
  revenue: { refusal: 'consent_missing' },
  daily: [
    { day: '2026-10-01', engagedViews: 100, views: 200, estimatedMinutesWatched: 300 },
    { day: '2026-10-02', engagedViews: 120, views: 240, estimatedMinutesWatched: 360 },
  ],
  uploads: [],
  lastProcessedDay: '2026-10-02',
  creationDay: '2020-01-01',
  fetchedAt: '2026-10-03T00:00:00.000Z',
  fromCache: false,
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  chartGate.reset()
  document.body.innerHTML = ''
})

afterEach(() => {
  chartGate.release()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('lazy chart Suspense boundary', () => {
  test('renders summary cards and the chart placeholder while MetricCharts suspends, then swaps in the charts once resolved', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify(summaryAnswer), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )

    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const route = routeOf('/app/', '')

    try {
      await act(async () => {
        root.render(
          createElement(
            StrictMode,
            null,
            createElement(
              CSPProvider,
              { disableStyleElements: true },
              createElement(
                CanUpgradeContext.Provider,
                { value: false },
                createElement(
                  PreferencesContext.Provider,
                  {
                    value: {
                      saved: {},
                      save: () => {},
                      settled: () => Promise.resolve(),
                    },
                  },
                  createElement(ChannelSummaryFigures, {
                    channel,
                    route,
                    navigate: () => {},
                    onGiveRevenueConsent: () => {},
                    list: { kind: 'none' },
                    markedVideoId: null,
                    markedBy: null,
                    onMark: () => {},
                  }),
                ),
              ),
            ),
          ),
        )
      })

      expect(container.textContent).toContain('440')
      expect(container.querySelector('.metric-charts .placeholder-chart')).not.toBeNull()
      expect(container.querySelector('[data-testid="metric-charts-loaded"]')).toBeNull()

      await act(async () => {
        chartGate.release()
      })

      expect(container.querySelector('.metric-charts .placeholder-chart')).toBeNull()
      expect(container.querySelector('[data-testid="metric-charts-loaded"]')).not.toBeNull()
    } finally {
      act(() => root.unmount())
      container.remove()
    }
  })
})
