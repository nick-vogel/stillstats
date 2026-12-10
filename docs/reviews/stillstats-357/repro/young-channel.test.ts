// @vitest-environment happy-dom
// stillstats#357 adversarial pass: with release_chart_toggles and release_chart_grouping on, the
// summary placeholder holds the places the charts card lands in on a channel that answers fewer
// days than its window, as the API does for a channel younger than the window (calendar-range.ts,
// `lastDaysOf(..., creationDay)`) and for Lifetime on any channel.
// Limits: happy-dom lays nothing out, so this counts the places. In headless Chrome, on the walk's
// sample channel, the adversarial pass measured the toolbar with its "Group by" control at 68.36px
// from 600px up and 113.36px at 414px and under, against 33px for the mode buttons alone, and a
// chart below the first at 126.89px with its heading (pre-pr-review-1.md, attacks 7 to 9).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-357/repro/vitest.config.ts --root . young-channel
import type { Preferences } from '@creator-analytics/api-types'
import { addDays } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

/** The charts card's places the grouping decides, in the placeholder or landed. */
function placesIn(charts: Element | null) {
  const toolbar = charts?.querySelector('.metric-charts-toolbar')
  return {
    charts: charts?.querySelectorAll('.metric-chart').length,
    averageViewDurationToggle: [...(charts?.querySelectorAll('.chart-toggles .button') ?? [])].some(
      ({ textContent }) => textContent === 'Average view duration',
    ),
    segments: toolbar ? toolbar.querySelectorAll('[data-slot="radio-group-item"]').length : null,
  }
}

/** The places held while the summary is read, then the places the charts land in. */
async function heldThenLanded(saved: Preferences, days: number, address: string) {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: {
      ...api.clientSettings.flags,
      release_chart_toggles: true,
      release_chart_grouping: true,
    },
  }
  api.summaryDays = Array.from({ length: days }, (_, i) => ({
    day: addDays('2026-09-13', i),
    engagedViews: 10 + i,
    views: 20 + i,
    estimatedMinutesWatched: 60,
    averageViewDuration: 100 + i,
  }))
  const reads = [
    api.hold('GET /api/channels/c-1/summary'),
    api.hold('GET /api/channels/c-1/summary'),
  ]
  rendered = await renderApp(address)
  const { container } = rendered
  const place = container.querySelector('.placeholders .metric-charts')
  expect(place).not.toBeNull()
  const held = placesIn(place)
  await act(async () => {
    for (const read of reads) read.release()
  })
  for (let attempt = 0; attempt < 20; attempt++) {
    await settle()
    if (container.querySelector('.summary-grid section.metric-charts .metric-chart h2')) break
  }
  expect(container.querySelector('.placeholders')).toBeNull()
  expect(container.querySelector('.summary-grid .placeholder-chart')).toBeNull()
  return { held, landed: placesIn(container.querySelector('.summary-grid section.metric-charts')) }
}

describe('the summary placeholder on a channel that answers fewer days than its window (stillstats#357)', () => {
  test('control: a channel that answers all 28 days of the last 28 lands in the places held', async () => {
    const { held, landed } = await heldThenLanded({}, 28, '?window=last28')
    expect(landed).toEqual({ charts: 1, averageViewDurationToggle: true, segments: 2 })
    expect(held).toEqual(landed)
  })

  test('a channel 10 days old, on the last 28 days with no saved grouping, lands the toolbar it held', async () => {
    const { held, landed } = await heldThenLanded({}, 10, '?window=last28')
    expect(held).toEqual(landed)
  })

  test('a channel 10 days old, with Week saved and average view duration chosen, lands the charts it held', async () => {
    const { held, landed } = await heldThenLanded(
      { chartGrouping: 'week', chartChoice: ['engagedViews', 'averageViewDuration'] },
      10,
      '?window=last28',
    )
    expect(held).toEqual(landed)
  })

  test('a channel 100 days old, on Lifetime with no saved grouping, lands the segments it held', async () => {
    const { held, landed } = await heldThenLanded({}, 100, '?window=lifetime')
    expect(held).toEqual(landed)
  })
})
