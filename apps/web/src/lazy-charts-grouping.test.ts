// @vitest-environment happy-dom
// stillstats#357: while the charts chunk loads, the summary's Suspense fallback holds the places of
// the grouping in force, as the summary placeholder does, so the card neither grows when the
// numbers land nor shrinks when the chunk lands. Limits: this holds the chunk back with a mock that
// renders the real MetricCharts once released, in happy-dom, which lays nothing out, so it counts
// the places; the browser walk measures the toolbar's height in Chrome.
import type { Preferences } from '@creator-analytics/api-types'
import { addDays } from '@creator-analytics/api-types'
import { act, createElement, use } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fakeChannel, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

const chunk = vi.hoisted(() => {
  let pending = true
  let release = () => {}
  let blocker = Promise.resolve()
  return {
    isPending: () => pending,
    promise: () => blocker,
    reset() {
      pending = true
      blocker = new Promise<void>((resolve) => {
        release = resolve
      })
    },
    release() {
      pending = false
      release()
    },
  }
})

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

vi.mock('./MetricCharts.tsx', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./MetricCharts.tsx')>()
  return {
    ...actual,
    MetricCharts: (props: Parameters<typeof actual.MetricCharts>[0]) => {
      if (chunk.isPending()) use(chunk.promise())
      return createElement(actual.MetricCharts, props)
    },
  }
})

let rendered: RenderedApp | null = null

beforeEach(() => {
  chunk.reset()
})

afterEach(() => {
  chunk.release()
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

/**
 * The charts card's places the grouping and the choice decide: its charts, whether a heading toggle
 * names the average view duration chart, and its toolbar's parts, the modes landing only beside a
 * chart they change (stillstats#391). The other toggles are left out, as the answer decides which
 * of them land (stillstats#133).
 */
function placesIn(container: HTMLElement) {
  const charts = container.querySelector('.summary-grid .metric-charts')
  const toolbar = charts?.querySelector('.metric-charts-toolbar')
  return {
    charts: charts?.querySelectorAll('.metric-chart').length,
    averageViewDurationToggle: [...(charts?.querySelectorAll('.chart-toggles .button') ?? [])].some(
      ({ textContent }) => textContent === 'Average view duration',
    ),
    modes: charts?.querySelectorAll('.metric-charts-modes .button').length ?? 0,
    segments: toolbar ? toolbar.querySelectorAll('[data-slot="radio-group-item"]').length : null,
  }
}

describe('the charts fallback while the chunk loads, with release_chart_toggles and release_chart_grouping on (stillstats#357)', () => {
  test.each([
    [['engagedViews', 'averageViewDuration'], { charts: 2, modes: 2 }],
    [['averageViewDuration'], { charts: 1, modes: 0 }],
  ] as const)(
    'under a saved Week with %j chosen, it holds the places the charts land in, the average view duration toggle and the toolbar with Day and Week',
    async (chartChoice, places) => {
      const saved: Preferences = { chartChoice: [...chartChoice], chartGrouping: 'week' }
      const api = installFakeApi(saved)
      api.clientSettings = {
        ...api.clientSettings,
        flags: {
          ...api.clientSettings.flags,
          release_chart_toggles: true,
          release_chart_grouping: true,
        },
      }
      api.summaryDays = Array.from({ length: 28 }, (_, i) => ({
        day: addDays('2026-09-13', i),
        engagedViews: 10 + i,
        views: 20 + i,
        estimatedMinutesWatched: 60,
        averageViewDuration: 100 + i,
      }))

      rendered = await renderApp()
      const { container } = rendered
      expect(container.querySelector('.placeholders')).toBeNull()
      expect(
        container.querySelector('.summary-grid .metric-charts .placeholder-chart'),
      ).not.toBeNull()
      const held = placesIn(container)

      await act(async () => chunk.release())
      await settle()
      expect(container.querySelector('.summary-grid .metric-charts .placeholder-chart')).toBeNull()
      const landed = placesIn(container)

      expect(landed).toEqual({ ...places, averageViewDurationToggle: true, segments: 2 })
      expect(held).toEqual(landed)
    },
  )
})

// stillstats#336: the numbers table's fallback holds a row per period the summary's own window
// holds: the fake's ends on Sunday 4 October 2026, so the last 28 days are four whole weeks, the
// heading row, four weeks and the total, where an unknown last day holds five weeks.
// Limits: happy-dom lays nothing out, so this reads the rows the place is sized for. The browser walk
// holds the summary's read, not the chunk, so no step of it measures this fallback in Chrome; Nick's
// check at /app in staging, reloading under Week with the network throttled, covers that.
describe("the numbers table's fallback while the chunk loads, with release_chart_grouping on (stillstats#336)", () => {
  function installGroupedApi() {
    const api = installFakeApi({})
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_grouping: true },
    }
    api.summaryDays = Array.from({ length: 28 }, (_, i) => ({
      day: addDays('2026-09-07', i),
      engagedViews: 10 + i,
      views: 20 + i,
      estimatedMinutesWatched: 60,
    }))
    return api
  }

  function heldTableRowsIn(container: HTMLElement): string | undefined {
    return container
      .querySelector<HTMLElement>(
        '.summary-grid > [data-card-type="numbersTable"] .placeholder-table',
      )
      ?.style.getPropertyValue('--rows')
  }

  test("under Week, with the video list's answer still to come, it ends the window on the summary's last day", async () => {
    const api = installGroupedApi()
    const list = api.hold(`GET /api/channels/${fakeChannel.id}/videos`)
    rendered = await renderApp('?window=last28&group=week')
    const rows = heldTableRowsIn(rendered.container)
    await act(async () => list.release())

    expect(rows).toBe('6')
  })

  // stillstats#336 pre-PR review 1 finding 1: a channel created 10 May 2026 has 148 days, under the
  // 180 Quarter takes, so Last 365 days under a saved Quarter lands by month: six months.
  test('on a channel younger than Quarter allows, it holds the rows and the toolbar of the grouping the channel lands under', async () => {
    const api = installGroupedApi()
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: true },
    }
    api.creationDay = '2026-05-10'
    api.summaryDays = Array.from({ length: 148 }, (_, i) => ({
      day: addDays('2026-05-10', i),
      engagedViews: 10 + i,
      views: 20 + i,
      estimatedMinutesWatched: 60,
    }))
    rendered = await renderApp('?window=last365&group=quarter')
    const held = {
      rows: heldTableRowsIn(rendered.container),
      segments: placesIn(rendered.container).segments,
    }

    await act(async () => chunk.release())
    await settle()
    const bodyRows = rendered.container.querySelectorAll(
      '[data-card-type="numbersTable"] .numbers-table tbody tr',
    ).length

    expect({
      held,
      landed: {
        rows: String(1 + Math.min(bodyRows, 10) + 1),
        segments: placesIn(rendered.container).segments,
      },
    }).toEqual({ held: { rows: '8', segments: 3 }, landed: { rows: '8', segments: 3 } })
  })
})
