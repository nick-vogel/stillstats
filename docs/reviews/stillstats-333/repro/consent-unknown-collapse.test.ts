// @vitest-environment happy-dom
// stillstats#333 adversarial pass, finding 1. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-333/repro/vitest.config.ts --root . consent-unknown-collapse
// A creator on Revenue only whose channel HAS revenue consent, with release_chart_toggles on.
// The preferences have landed and GET /api/channels is still in flight, so the screen knows the
// layout and not yet the channel. Each test reads the placeholder then, and again once the channel
// list has landed with the screen's own read still held. The places held must not change between
// the two: no number has landed yet. A part that holds a place after the channel list lands held
// one before it, and the numbers table's place is the same. The charts card's own shapes may
// differ: before this branch it held the toolbar, the axis and the note there, and the chart's
// place joined them once the channel was known (vitest.base.config.ts runs these on that code).
// Limits: happy-dom lays nothing out, so these read which places the placeholder holds, not their
// pixels. An empty cell of the summary grid takes no box (app.css, ".summary-grid > :empty").

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { settle } from '../../../../apps/web/src/fake-api.ts'
import { revenueOnlySaved } from '../../../../apps/web/src/layout-seeds.ts'
import { consentedApi, emptyHeldCellsIn, heldShapesIn, render, state } from './harness.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

afterEach(() => {
  state.rendered?.unmount()
  state.rendered = null
  localStorage.clear()
})

describe('Revenue only, a channel with revenue consent, the channel list still in flight', () => {
  test('the summary placeholder holds the charts card and the numbers table before the channel list lands, as it does after', async () => {
    const api = consentedApi(revenueOnlySaved)
    const channels = api.hold('GET /api/channels')
    const summary = [
      api.hold('GET /api/channels/c-1/summary'),
      api.hold('GET /api/channels/c-1/summary'),
    ]
    const container = await render()
    const before = { empty: emptyHeldCellsIn(container), shapes: heldShapesIn(container) }

    await act(async () => channels.release())
    await settle()
    const after = { empty: emptyHeldCellsIn(container), shapes: heldShapesIn(container) }

    // The channel is known now and the summary is still read: these are the places that land.
    expect(after.empty).toEqual([])
    expect(after.shapes?.numbersTable).toContain('table')
    expect(before.empty).toEqual(after.empty)
    expect(before.shapes?.numbersTable).toEqual(after.shapes?.numbersTable)

    await act(async () => {
      for (const read of summary) read.release()
    })
    await settle()
  })

  test("a video's detail placeholder holds the charts section before the channel list lands, as it does after", async () => {
    const api = consentedApi(revenueOnlySaved)
    const channels = api.hold('GET /api/channels')
    const detail = [
      api.hold('GET /api/channels/c-1/videos/video-1'),
      api.hold('GET /api/channels/c-1/videos/video-1'),
    ]
    const container = await render('videos/video-1')
    const sectionsIn = () => container.querySelectorAll('.video-detail div.metric-charts').length
    const tablesIn = () => container.querySelectorAll('.video-detail .placeholder-table').length
    const before = { sections: sectionsIn(), tables: tablesIn() }

    await act(async () => channels.release())
    await settle()
    const after = { sections: sectionsIn(), tables: tablesIn() }

    expect(after).toEqual({ sections: 1, tables: 1 })
    expect(before).toEqual(after)

    await act(async () => {
      for (const read of detail) read.release()
    })
    await settle()
  })
})
