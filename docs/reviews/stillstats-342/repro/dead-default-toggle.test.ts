// @vitest-environment happy-dom
// stillstats#342 adversarial pass, finding 1. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-342/repro/vitest.config.ts --root . dead-default-toggle
// Each test presses the toggle of the default chart a screen shows in place of a saved choice it
// cannot draw. The press must either change what the screen shows, or send no `chart_toggled` and
// write nothing.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from '../../../../apps/web/src/analytics.ts'
import { type FakeApi, settle } from '../../../../apps/web/src/fake-api.ts'
import { revenueOnlySaved } from '../../../../apps/web/src/layout-seeds.ts'
import {
  headingsIn,
  paidApi,
  press,
  pressedIn,
  render,
  savesOf,
  setViewport,
  state,
  togglesApi,
} from './harness.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

afterEach(() => {
  state.rendered?.unmount()
  state.rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.mocked(track).mockClear()
  localStorage.clear()
})

/** What one press on `name` did: the screen before and after, the saves and the events it sent. */
async function pressAndObserve(api: FakeApi, container: HTMLElement, name: string) {
  const before = { headings: headingsIn(container), pressed: pressedIn(container, name) }
  const savesBefore = savesOf(api).length
  const addressBefore = state.rendered?.address()
  vi.mocked(track).mockClear()
  await press(container, name)
  const observed = {
    before,
    after: { headings: headingsIn(container), pressed: pressedIn(container, name) },
    saves: savesOf(api).slice(savesBefore),
    serverHolds: api.preferences.chartChoice,
    address: [addressBefore, state.rendered?.address()],
    events: vi.mocked(track).mock.calls.map(([event]) => event),
  }
  console.log(JSON.stringify(observed))
  return observed
}

describe('a press on the default chart shown in place of a choice the screen cannot draw', () => {
  test("a video's detail screen, with impressions and CTR saved: the press changes the screen, or sends and writes nothing", async () => {
    const api = paidApi({ chartChoice: ['impressions', 'ctr'] })
    const container = await render('videos/video-1')
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')

    const seen = await pressAndObserve(api, container, 'Engaged views')

    const unchanged = JSON.stringify(seen.after) === JSON.stringify(seen.before)
    expect
      .soft(unchanged && seen.events.length > 0, 'an event for a press that changed nothing')
      .toBe(false)
    expect
      .soft(unchanged && seen.saves.length > 0, 'a save for a press that changed nothing')
      .toBe(false)
  })

  test('the summary in Revenue only, with engaged views and watch hours saved: the press changes the screen, or sends and writes nothing', async () => {
    const api = paidApi({ ...revenueOnlySaved, chartChoice: ['engagedViews', 'watchTime'] })
    const container = await render('')
    expect(headingsIn(container)).toEqual(['Estimated revenue'])
    expect(pressedIn(container, 'Estimated revenue')).toBe('true')

    const seen = await pressAndObserve(api, container, 'Estimated revenue')

    const unchanged = JSON.stringify(seen.after) === JSON.stringify(seen.before)
    expect
      .soft(unchanged && seen.events.length > 0, 'an event for a press that changed nothing')
      .toBe(false)
    expect
      .soft(unchanged && seen.saves.length > 0, 'a save for a press that changed nothing')
      .toBe(false)
  })

  test('the summary of a channel with no stored history, with engaged views and impressions saved: the second press changes the screen, or sends and writes nothing', async () => {
    const api = togglesApi({ chartChoice: ['engagedViews', 'impressions'] })
    const container = await render('')
    expect(headingsIn(container)).toEqual(['Engaged views'])

    await pressAndObserve(api, container, 'Engaged views')
    const seen = await pressAndObserve(api, container, 'Engaged views')

    const unchanged = JSON.stringify(seen.after) === JSON.stringify(seen.before)
    expect
      .soft(unchanged && seen.events.length > 0, 'an event for a press that changed nothing')
      .toBe(false)
    expect
      .soft(unchanged && seen.saves.length > 0, 'a save for a press that changed nothing')
      .toBe(false)
  })

  test("the charts card's heading toggle of that default, on a video's detail screen: the press changes the screen, or sends and writes nothing", async () => {
    const api = paidApi({ chartChoice: ['impressions', 'ctr'] })
    const container = await render('videos/video-1')
    const toggle = [
      ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
    ].find(({ textContent }) => textContent === 'Engaged views and views')
    if (!toggle) throw new Error('No heading toggle for the default chart')
    const before = [headingsIn(container), toggle.getAttribute('aria-pressed')]
    const savesBefore = savesOf(api).length
    vi.mocked(track).mockClear()

    await act(async () => toggle.click())
    await settle()

    const after = [headingsIn(container), toggle.getAttribute('aria-pressed')]
    const events = vi.mocked(track).mock.calls.map(([event]) => event)
    const saves = savesOf(api).slice(savesBefore)
    console.log(JSON.stringify({ before, after, saves, events }))
    const unchanged = JSON.stringify(after) === JSON.stringify(before)
    expect
      .soft(unchanged && events.length > 0, 'an event for a press that changed nothing')
      .toBe(false)
    expect
      .soft(unchanged && saves.length > 0, 'a save for a press that changed nothing')
      .toBe(false)
  })
})
