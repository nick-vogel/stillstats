// @vitest-environment happy-dom
// Limits: this test suspends MetricCharts in happy-dom to verify the Suspense placeholder fallback
// and resolution while summary cards stay visible; Nick checks live chunk loading in Chrome.
import { act, createElement, use } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { installFakeApi, renderApp, settle } from './fake-api.ts'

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

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./MetricCharts.tsx', () => ({
  MetricCharts: () => {
    if (chartGate.isPending()) use(chartGate.promise())
    return createElement('div', { 'data-testid': 'metric-charts-loaded' }, 'Loaded charts')
  },
}))

beforeEach(() => {
  chartGate.reset()
  document.body.innerHTML = ''
})

afterEach(() => {
  chartGate.release()
  vi.unstubAllGlobals()
})

describe('lazy chart Suspense boundary', () => {
  test('renders summary figures and the chart placeholder while MetricCharts suspends, then swaps in the charts once resolved', async () => {
    const api = installFakeApi()
    api.summaryDays = [
      { day: '2026-10-01', engagedViews: 100, views: 200, estimatedMinutesWatched: 300 },
      { day: '2026-10-02', engagedViews: 120, views: 240, estimatedMinutesWatched: 360 },
    ]
    const app = await renderApp()
    try {
      // Summary KPI cards are already visible while MetricCharts suspends on its chunk.
      await vi.waitFor(() => {
        expect(app.container.textContent).toContain('Views')
        expect(app.container.querySelector('.metric-charts .placeholder-chart')).not.toBeNull()
      })
      expect(app.container.querySelector('[data-testid="metric-charts-loaded"]')).toBeNull()

      await act(async () => {
        chartGate.release()
      })
      await settle()

      await vi.waitFor(() => {
        expect(app.container.querySelector('.metric-charts .placeholder-chart')).toBeNull()
        expect(app.container.querySelector('[data-testid="metric-charts-loaded"]')).not.toBeNull()
      })
    } finally {
      app.unmount()
    }
  })
})
