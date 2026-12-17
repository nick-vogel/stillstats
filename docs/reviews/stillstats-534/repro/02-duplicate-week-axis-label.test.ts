// @vitest-environment happy-dom
// Proof for Finding 2: calendar-matched months grouped by week where the earlier month ends on a
// Monday (e.g., Dec 2026 vs Nov 2026, Sep 2026 vs Aug 2026) render the exact same date label at
// both ends of `.metric-charts-axis` ("Nov 30" ... "Nov 30", "Aug 31" ... "Aug 31").
//
// Run from repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-534/repro/vitest.config.ts --root . docs/reviews/stillstats-534/repro/02-duplicate-week-axis-label.test.ts
import type { ChannelDay, EarlierMatch } from '@creator-analytics/api-types'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type RenderedApp, renderApp } from '../../../../apps/web/src/fake-api.ts'
import { chartFlags, daysOf, earlierApi } from '../../../../apps/web/src/summary-charts-fixture.ts'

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

describe('Finding 2: duplicate start and end week axis labels on calendar-matched months', () => {
  test.each([
    ['Dec 2026 vs Nov 2026', '2026-12-01', 31, '2026-11-01', 30, '2026-12-31'],
    ['Sep 2026 vs Aug 2026', '2026-09-01', 30, '2026-08-01', 31, '2026-09-30'],
  ])(
    '%s grouped by week renders distinct start and end x-axis tick labels',
    async (_name, selFrom, selCount, earFrom, earCount, selTo) => {
      matchedApi(daysOf(selFrom, selCount), daysOf(earFrom, earCount), { by: 'month' })
      rendered = await renderApp(
        `?window=custom&from=${selFrom}&to=${selTo}&group=week&chart=daily`,
      )

      const labels = [
        ...rendered.container.querySelectorAll('.metric-charts-axis .chart-tick span'),
      ]
        .map((span) => span.textContent?.trim())
        .filter((label): label is string => Boolean(label))

      expect(labels.length).toBeGreaterThanOrEqual(2)
      expect(labels[0]).not.toBe(labels.at(-1))
    },
  )
})
