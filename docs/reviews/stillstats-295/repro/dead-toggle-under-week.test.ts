// @vitest-environment happy-dom
// stillstats#295 adversarial pass, finding 2. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-295/repro/vitest.config.ts --root . dead-toggle-under-week
// The saved choice is the average view duration chart alone, which draws under the Day grouping
// alone. Under Week the summary shows its default, engaged views, in its place. A press on that
// default must either change what the screen shows, or send no `chart_toggled` and write nothing,
// the rule `docs/reviews/stillstats-342/repro/dead-default-toggle.test.ts` states for the paths
// that were on `main` before this branch.

import type { Preferences } from '@creator-analytics/api-types'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from '../../../../apps/web/src/analytics.ts'
import { headingsIn, press, pressedIn, render, savesOf, state, timedApi } from './harness.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

afterEach(() => {
  state.rendered?.unmount()
  state.rendered = null
  vi.mocked(track).mockClear()
  localStorage.clear()
})

/** What a press on the engaged views card did: the screen before and after, the saves, the events. */
async function pressEngagedViews(saved: Preferences) {
  const api = timedApi(saved)
  const container = await render('')
  const screen = () => ({
    headings: headingsIn(container),
    pressed: pressedIn(container, 'Engaged views'),
  })
  const before = screen()
  const savesBefore = savesOf(api).length
  vi.mocked(track).mockClear()
  await press(container, 'Engaged views')
  const seen = {
    before,
    after: screen(),
    saves: savesOf(api).slice(savesBefore),
    events: vi.mocked(track).mock.calls.map(([event]) => event),
  }
  console.log(JSON.stringify(seen))
  return { ...seen, unchanged: JSON.stringify(seen.after) === JSON.stringify(seen.before) }
}

describe('a press on the engaged views card, with the average view duration chart alone chosen, over 28 days', () => {
  test('control, under the Day grouping: the press turns engaged views on beside the chosen chart', async () => {
    const seen = await pressEngagedViews({ chartChoice: ['averageViewDuration'] })

    expect(seen.before.headings).toEqual(['Average view duration'])
    expect(seen.after.headings).toEqual(['Engaged views', 'Average view duration'])
    expect(seen.events).toEqual([{ name: 'chart_toggled', metric: 'engagedViews', on: true }])
  })

  test('under a saved Week grouping: the press changes the screen, or sends and writes nothing', async () => {
    const seen = await pressEngagedViews({
      chartChoice: ['averageViewDuration'],
      chartGrouping: 'week',
    })

    expect(seen.before).toEqual({ headings: ['Engaged views'], pressed: 'true' })
    expect
      .soft(seen.unchanged && seen.events.length > 0, 'an event for a press that changed nothing')
      .toBe(false)
    expect
      .soft(seen.unchanged && seen.saves.length > 0, 'a save for a press that changed nothing')
      .toBe(false)
  })
})
