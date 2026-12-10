// @vitest-environment happy-dom
// stillstats#333 adversarial pass, finding 2. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-333/repro/vitest.config.ts --root . detail-history-only-table
// A layout whose only metric cards are Impressions and CTR, with release_chart_toggles on, on a
// video's detail screen. A video's days carry no stored history (apps/web/src/video-detail.ts,
// `detailCharts`), so no chart and no numbers table column can draw there, and the landed charts
// section renders nothing. The placeholder must hold nothing there either.
// Limits: happy-dom lays nothing out, so this reads which places the placeholder holds, not their
// pixels. The fake API (apps/web/src/fake-api.ts) answers the detail as the API's types say; what a
// real video's days carry is Nick's check on the deployed product, signed in, on his own channel.

import { appliedCopyOf, type Layout } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { settle } from '../../../../apps/web/src/fake-api.ts'
import { consentedApi, render, state } from './harness.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

afterEach(() => {
  state.rendered?.unmount()
  state.rendered = null
  localStorage.clear()
})

test("a layout of impressions and CTR cards alone holds no numbers table place on a video's detail screen, as none lands", async () => {
  const layout: Layout = {
    ...appliedCopyOf('everything'),
    cards: [
      { type: 'impressions', width: 6 },
      { type: 'ctr', width: 6 },
    ],
  }
  const api = consentedApi({ layout })
  const route = 'GET /api/channels/c-1/videos/video-1'
  const detail = [api.hold(route), api.hold(route)]
  const container = await render('videos/video-1')
  // The detail's read is held, so the screen shows its placeholder.
  expect(container.querySelectorAll('.video-detail .placeholder').length).toBeGreaterThan(0)
  const held = {
    sections: container.querySelectorAll('.video-detail div.metric-charts').length,
    tables: container.querySelectorAll('.video-detail div.metric-charts .placeholder-table').length,
  }

  await act(async () => {
    for (const read of detail) read.release()
  })
  await settle()
  expect(container.querySelectorAll('.video-detail .placeholder').length).toBe(0)
  const landed = {
    sections: container.querySelectorAll('.video-detail section.metric-charts').length,
    tables: container.querySelectorAll('.video-detail section.metric-charts table').length,
  }

  expect(landed).toEqual({ sections: 0, tables: 0 })
  expect(held).toEqual(landed)
})
