// @vitest-environment happy-dom
// stillstats#295 adversarial pass, finding 1. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-295/repro/vitest.config.ts --root . placeholder-day-only-chart
// The summary's read is held, the placeholder's chart places and heading toggle places are counted,
// the read is let go, and the landed charts and heading toggles are counted, as
// `apps/web/src/chart-toggles.test.ts` counts them ("the summary placeholder holds the places the
// landed charts take"). The saved choice holds the average view duration chart, which draws under
// the Day grouping alone. happy-dom lays nothing out, so this counts places and measures no height.

import type { Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, settle } from '../../../../apps/web/src/fake-api.ts'
import { headingsIn, render, state, timedApi } from './harness.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

afterEach(() => {
  state.rendered?.unmount()
  state.rendered = null
  localStorage.clear()
})

/** The chart places and the average view duration toggle's place held while the summary is read, then the landed. */
async function heldThenLanded(api: FakeApi, address = '') {
  const route = 'GET /api/channels/c-1/summary'
  const reads = [api.hold(route), api.hold(route)]
  const container = await render(address)
  const placeholders = container.querySelector('.placeholders')
  const held = {
    charts: placeholders?.querySelectorAll('.metric-chart').length,
    timedToggle: [...(placeholders?.querySelectorAll('.placeholder-chart-toggle') ?? [])].some(
      ({ textContent }) => textContent === timed,
    ),
  }
  await act(async () => {
    for (const read of reads) read.release()
  })
  await settle()
  expect(container.querySelector('.placeholders')).toBeNull()
  const landed = {
    charts: container.querySelectorAll('.metric-charts .metric-chart').length,
    timedToggle: [...container.querySelectorAll('.metric-charts .chart-toggles button')].some(
      ({ textContent }) => textContent === timed,
    ),
  }
  console.log(JSON.stringify({ address, held, landed, headings: headingsIn(container) }))
  return { held, landed }
}

const timed = 'Average view duration'

describe('the summary placeholder with a saved choice of engaged views and average view duration, over 28 days', () => {
  const chartChoice: Preferences['chartChoice'] = ['engagedViews', 'averageViewDuration']

  test('control, under the Day grouping: it holds the two chart places and the toggle place that land', async () => {
    const { held, landed } = await heldThenLanded(timedApi({ chartChoice }))

    expect(landed).toEqual({ charts: 2, timedToggle: true })
    expect(held).toEqual(landed)
  })

  test('under a saved Week grouping: it holds the chart places and the toggle place that land', async () => {
    const { held, landed } = await heldThenLanded(timedApi({ chartChoice, chartGrouping: 'week' }))

    expect.soft(held.charts, 'chart places held, against charts landed').toBe(landed.charts)
    expect
      .soft(held.timedToggle, "the average view duration toggle's place held, against landed")
      .toBe(landed.timedToggle)
  })

  test('under a Week grouping in the address: it holds the chart places and the toggle place that land', async () => {
    const { held, landed } = await heldThenLanded(timedApi({ chartChoice }), '?group=week')

    expect.soft(held.charts, 'chart places held, against charts landed').toBe(landed.charts)
    expect
      .soft(held.timedToggle, "the average view duration toggle's place held, against landed")
      .toBe(landed.timedToggle)
  })
})
