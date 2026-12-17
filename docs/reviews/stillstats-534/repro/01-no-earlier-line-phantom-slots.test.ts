// @vitest-environment happy-dom
// Proof for Finding 1: charts that draw no earlier line (`earlierName === null`) still inherit
// earlier-only axis slots, splitting the chosen line at leap day when solo and leaking the
// undrawn earlier period's partial count when stacked.
//
// Run from repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-534/repro/vitest.config.ts --root .
import type { ChannelDay, EarlierMatch } from '@creator-analytics/api-types'
import { createChartCursor } from '@tanstack/charts/cursor'
import { createChartScene } from '@tanstack/charts/scene'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import {
  earlierPeriodsOf,
  pairedHoverOf,
  pairedPointsOf,
  pairedSlotsOf,
} from '../../../../apps/web/src/chart-pairing.ts'
import { type RenderedApp, renderApp, settle } from '../../../../apps/web/src/fake-api.ts'
import { metricChartsOf } from '../../../../apps/web/src/metric-charts.ts'
import { metricPlotDefinitionOf, stackedSeries } from '../../../../apps/web/src/metric-plot.ts'
import {
  chartFlags,
  chartIn,
  daysOf,
  earlierApi,
  readingAt,
} from '../../../../apps/web/src/summary-charts-fixture.ts'
import { viewsCardOf } from '../../../../apps/web/src/views-chart.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
  vi.restoreAllMocks()
})

function matchedApi(days: ChannelDay[], earlier: ChannelDay[], match: EarlierMatch) {
  const api = earlierApi(days, earlier)
  api.flags = { ...chartFlags, release_date_range_picker: true }
  const first = earlier[0]?.day ?? ''
  const last = earlier.at(-1)?.day ?? ''
  const baseEarlier = api.summaryEarlier
  if (!baseEarlier) throw new Error('Expected earlier summary fixture')
  api.summaryEarlier = {
    ...baseEarlier,
    from: first,
    to: last,
    match,
    daily: earlier,
  }
  return api
}

async function chooseCard(container: HTMLElement, name: string) {
  const toggle = [
    ...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose'),
  ].find(({ textContent }) => textContent === name)
  if (!toggle) throw new Error(`No ${name} toggle`)
  await act(async () => toggle.click())
  await settle()
}

type Polyline = { kind: 'polyline'; points: [number, number][]; style?: { stroke?: string } }

function polylinesOf(nodes: readonly unknown[]): Polyline[] {
  return nodes.flatMap((node) => {
    const { kind, children } = node as { kind: string; children?: unknown[] }
    if (kind === 'polyline') return [node as Polyline]
    return children ? polylinesOf(children) : []
  })
}

describe('Finding 1: charts drawing no earlier line inherit phantom earlier-only slots', () => {
  test('solo Impressions chart on 2025 vs 2024 with no 2024 stored history keeps 365 points and no Feb 29, 2024 gap', async () => {
    const y2025 = daysOf('2025-01-01', 365, (i) => ({
      engagedViews: 10 + i,
      impressions: 100 + i,
      ctr: 0.05,
    }))
    const y2024 = daysOf('2024-01-01', 366, (i) => ({ engagedViews: 100 + i }))
    const api = matchedApi(y2025, y2024, { by: 'year' })
    api.summaryHistory = {
      impressions: 50000,
      ctr: 0.05,
      firstDay: '2025-01-01',
      newestDay: '2025-12-31',
    }

    rendered = await renderApp('?window=custom&from=2025-01-01&to=2025-12-31&chart=daily')
    await chooseCard(rendered.container, 'Impressions')
    await chooseCard(rendered.container, 'Engaged views')

    const plot = chartIn(rendered.container, 'Impressions').querySelector<HTMLElement>(
      '.chart-plot',
    )
    expect(plot?.getAttribute('aria-valuemax')).toBe('365')
  })

  test('solo Estimated revenue chart on Nov 2025 vs Oct 2025 with refused earlier revenue keeps 30 points and ends on Nov 30', async () => {
    const nov = daysOf('2025-11-01', 30, (i) => ({
      engagedViews: 10 + i,
      estimatedRevenue: 5 + i,
      estimatedAdRevenue: 5 + i,
      estimatedRedPartnerRevenue: 0,
    }))
    const oct = daysOf('2025-10-01', 31, (i) => ({ engagedViews: 100 + i }))
    const api = matchedApi(nov, oct, { by: 'month' })
    api.channels = api.channels.map((c) => ({
      ...c,
      revenueConsentedAt: '2024-01-01T00:00:00.000Z',
    }))
    api.summaryRevenue = {
      estimatedRevenue: 500,
      estimatedAdRevenue: 500,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0,
      everyFormatRevenue: 500,
    }

    rendered = await renderApp('?window=custom&from=2025-11-01&to=2025-11-30&chart=daily')
    await chooseCard(rendered.container, 'Estimated revenue')
    await chooseCard(rendered.container, 'Engaged views')

    const reading = await readingAt(rendered.container, 'Estimated revenue', -1)
    const plot = chartIn(rendered.container, 'Estimated revenue').querySelector<HTMLElement>(
      '.chart-plot',
    )
    expect(plot?.getAttribute('aria-valuemax')).toBe('30')
    expect(plot?.getAttribute('aria-valuetext')).toContain('Nov 30')
    expect(reading).not.toContain('No matching day')
  })

  test('pairedHoverOf on a chart with name=null at an unmatched partial earlier week omits the undrawn earlier partial count', () => {
    const dec = daysOf('2026-12-01', 31)
    const nov = daysOf('2026-11-01', 30)
    const match: EarlierMatch = { by: 'month' }
    const periods = periodsOf(dec, 'week')
    const earlierPeriods = earlierPeriodsOf(nov, dec, 'week', match)
    const slots = pairedSlotsOf(periods, earlierPeriods, match)
    const own = metricChartsOf(
      periods.map(({ point }) => point),
      'daily',
    )
    const before = metricChartsOf(
      earlierPeriods.map(({ point }) => point),
      'daily',
    )
    if (!own || !before) throw new Error('Expected charts')
    const points = pairedPointsOf(slots, periods, own.points, earlierPeriods, before.points)
    const unmatchedEarlierSlot = points.at(-1)
    if (!unmatchedEarlierSlot) throw new Error('Expected unmatched slot')

    const card = pairedHoverOf(unmatchedEarlierSlot, viewsCardOf, null, match, false)
    expect(card.values.map(({ label }) => label)).not.toContain('1 of 7 days')

    // Also confirm the scene splits a chosen line when passed a leap-day slot with earlier=undefined.
    const y25 = daysOf('2025-01-01', 365)
    const y24 = daysOf('2024-01-01', 366)
    const pS = periodsOf(y25, 'day')
    const pE = earlierPeriodsOf(y24, y25, 'day', { by: 'year' })
    const sY = pairedSlotsOf(pS, pE, { by: 'year' })
    const oY = metricChartsOf(
      pS.map(({ point }) => point),
      'daily',
    )
    const bY = metricChartsOf(
      pE.map(({ point }) => point),
      'daily',
    )
    if (!oY || !bY) throw new Error('Expected year charts')
    const ptsY = pairedPointsOf(sY, pS, oY.points, pE, bY.points)
    const scene = createChartScene(
      metricPlotDefinitionOf({
        points: ptsY,
        series: stackedSeries.views,
        earlier: undefined,
        domain: [0, 10],
        cursor: createChartCursor<number, number>(),
      }),
      { width: 400, height: 160 },
    )
    const accentSegments = polylinesOf(scene.nodes).filter(
      (l) => l.style?.stroke === 'var(--accent)',
    )
    expect(accentSegments.map((s) => s.points.length)).toEqual([59, 306])
  })
})
