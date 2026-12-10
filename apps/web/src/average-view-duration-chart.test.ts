// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) with
// `release_chart_toggles` on in the client settings unless a test turns it off, and read the charts
// shown through their headings, the cards' toggles through their buttons' names and `aria-pressed`,
// a chart's points through its own plot's value text and live region after a key, the saved choice
// through the last preferences save, and the events `track` sends. happy-dom lays nothing out and
// TanStack Charts draws nothing here, so no test shows the line's shape, its scale labels' places
// or the chart's height: metric-charts.test.ts holds the line's scale and labels as pure rules, and
// the browser walk (`pnpm test:browser`) drives the toggled stack in Chrome.

import { addDays, type Layout, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.mocked(track).mockClear()
  localStorage.clear()
})

function setViewport(viewport: { width: number; height: number }): void {
  ;(
    window as unknown as { happyDOM: { setViewport(size: typeof viewport): void } }
  ).happyDOM.setViewport(viewport)
}

/**
 * The fake API with `release_chart_toggles` on unless `toggles` is false, and three days whose
 * average view duration is 131 seconds, then 0, then 95, as Google returned each, and whose watch
 * time adds up to 3 hours, then 5, then 6.
 */
function timedApi(saved: Preferences = {}, toggles = true): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_chart_toggles: toggles },
  }
  api.summaryDays = [
    { day: '2026-10-02', engagedViews: 600, views: 700, estimatedMinutesWatched: 180 },
    { day: '2026-10-03', engagedViews: 0, views: 0, estimatedMinutesWatched: 120 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 60 },
  ].map((day, index) => ({ ...day, averageViewDuration: [131, 0, 95][index] as number }))
  return api
}

async function render(address = ''): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

function headingsIn(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.metric-chart h2')].map(({ textContent }) => textContent)
}

function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose')].find(
      ({ textContent }) => textContent === name,
    ) ?? null
  )
}

function pressedIn(container: HTMLElement, name: string): string | null | undefined {
  return toggleNamed(container, name)?.getAttribute('aria-pressed')
}

async function press(container: HTMLElement, name: string): Promise<void> {
  const toggle = toggleNamed(container, name)
  if (!toggle) throw new Error(`No toggle named ${name}`)
  await click(toggle)
}

function buttonNamed(container: HTMLElement, name: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    ({ textContent }) => textContent === name,
  )
  if (!button) throw new Error(`No button named ${name}`)
  return button
}

/** The groupings the "Group by" control offers, by their names, or null with no control. */
function groupingsOfferedIn(container: HTMLElement): string[] | null {
  const group = [...container.querySelectorAll<HTMLElement>('[role="radiogroup"]')].find(
    (each) =>
      document.getElementById(each.getAttribute('aria-labelledby') ?? '')?.textContent ===
      'Group by',
  )
  return group
    ? [...group.querySelectorAll('[role="radio"]')].map(({ textContent }) => textContent ?? '')
    : null
}

function lastSaveOf(api: FakeApi): unknown {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences')
    .at(-1)?.body
}

/**
 * The point of the chart headed `heading` after `keys` on its focused plot, Home the first and End
 * the last: the plot's value text, and its hover card as the live region reads it.
 */
async function pointOf(container: HTMLElement, heading: string, ...keys: string[]) {
  const chart = [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
    (one) => one.querySelector('h2')?.textContent === heading,
  )
  const plot = chart?.querySelector<HTMLElement>('.chart-plot')
  if (!chart || !plot) throw new Error(`No chart headed ${heading}`)
  await act(async () => plot.focus())
  for (const key of keys) {
    await act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    })
  }
  return {
    title: plot.getAttribute('aria-valuetext'),
    values: chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent,
  }
}

// stillstats#295: the average view duration card toggles a chart of each day's figure as Google
// returned it, in minutes and seconds.
describe('the average view duration chart with release_chart_toggles on (stillstats#295)', () => {
  test("the label toggles the chart, whose points are each day's figure in minutes and seconds, and a second press hides it", async () => {
    timedApi()
    const container = await render()
    expect(pressedIn(container, 'Average view duration')).toBe('false')
    expect(headingsIn(container)).toEqual(['Engaged views'])

    await press(container, 'Average view duration')

    expect(headingsIn(container)).toEqual(['Engaged views', 'Average view duration'])
    expect(pressedIn(container, 'Average view duration')).toBe('true')
    expect(await pointOf(container, 'Average view duration', 'Home')).toEqual({
      title: 'Oct 2, 2026',
      values: 'Average view duration 2:11',
    })
    expect(await pointOf(container, 'Average view duration', 'End')).toEqual({
      title: 'Oct 4, 2026',
      values: 'Average view duration 1:35',
    })

    await press(container, 'Average view duration')

    expect(headingsIn(container)).toEqual(['Engaged views'])
    expect(pressedIn(container, 'Average view duration')).toBe('false')
  })

  test('a press saves the set, with engaged views as the old chart card, and sends chart_toggled on', async () => {
    const api = timedApi()
    const container = await render()

    await press(container, 'Average view duration')

    expect(lastSaveOf(api)).toEqual({
      chartChoice: ['engagedViews', 'averageViewDuration'],
      chartCard: 'engagedViews',
    })
    expect(rendered?.address()).toBe('?card=engagedViews,averageViewDuration')
    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'averageViewDuration',
      on: true,
    })
  })

  test('it sits after subscribers gained and before impressions in the fixed chart order', async () => {
    const api = timedApi({ chartChoice: ['averageViewDuration', 'subscribersGained', 'watchTime'] })
    api.summaryDays = api.summaryDays.map((day) => ({
      ...day,
      subscribersGained: 1,
      subscribersLost: 0,
    }))
    const container = await render()

    expect(headingsIn(container)).toEqual([
      'Watch hours',
      'Subscribers gained',
      'Average view duration',
    ])
  })

  test("in Running total mode its line stays each day's own and its heading says by day, while watch hours adds its days up", async () => {
    timedApi({ chartChoice: ['watchTime', 'averageViewDuration'] })
    const container = await render('?chart=aggregate')

    expect(headingsIn(container)).toEqual(['Watch hours', 'Average view duration by day'])
    expect(await pointOf(container, 'Average view duration by day', 'End')).toEqual({
      title: 'Oct 4, 2026',
      values: 'Average view duration 1:35',
    })
    expect((await pointOf(container, 'Watch hours', 'End')).values).toBe('Watch hours 6.0')
    // The heading toggle keeps the chart's own name in both modes.
    expect(
      [...container.querySelectorAll('.metric-charts .chart-toggles button')].map(
        ({ textContent }) => textContent,
      ),
    ).toContain('Average view duration')

    await click(buttonNamed(container, 'Daily'))

    expect(headingsIn(container)).toEqual(['Watch hours', 'Average view duration'])
    expect((await pointOf(container, 'Watch hours', 'Home', 'ArrowRight')).values).toBe(
      'Watch hours 2.0',
    )
    expect(await pointOf(container, 'Average view duration', 'End')).toEqual({
      title: 'Oct 4, 2026',
      values: 'Average view duration 1:35',
    })
  })

  test('a saved choice of it shows the chart on days that carry the figure, and on days of an answer from before it the label is no toggle and the default shows', async () => {
    timedApi({ chartChoice: ['averageViewDuration'] })
    const timed = await render()
    expect(pressedIn(timed, 'Average view duration')).toBe('true')
    expect(headingsIn(timed)).toEqual(['Average view duration'])
    rendered?.unmount()

    const api = timedApi({ chartChoice: ['averageViewDuration'] })
    api.summaryDays = api.summaryDays.map(({ averageViewDuration: _, ...day }) => day)
    const container = await render()

    expect(toggleNamed(container, 'Average view duration')).toBeNull()
    expect(headingsIn(container)).toEqual(['Engaged views'])
  })

  test('grouped by week, the label is no toggle and a saved choice of it shows the default, as a week has no average view duration of its own', async () => {
    const api = timedApi({ chartChoice: ['averageViewDuration'] })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_grouping: true },
    }
    api.summaryDays = Array.from({ length: 21 }, (_, i) => ({
      day: addDays('2026-09-02', i),
      engagedViews: 1,
      views: 2,
      estimatedMinutesWatched: 60,
      averageViewDuration: 100,
    }))
    const grouped = await render('?window=lifetime&group=week')

    expect(toggleNamed(grouped, 'Average view duration')).toBeNull()
    expect(headingsIn(grouped)).toEqual(['Engaged views'])
    rendered?.unmount()

    const byDay = await render('?window=lifetime&group=day')

    expect(pressedIn(byDay, 'Average view duration')).toBe('true')
    expect(headingsIn(byDay)).toEqual(['Average view duration'])
  })

  // stillstats#351, the #295 review's F2.1: under Week the default shown in place of the chosen
  // average view duration chart is the screen's fallback, pressed and unavailable.
  test('grouped by week with the average view duration chart alone chosen, the engaged views label and heading toggle are pressed and disabled, and a press on either changes nothing', async () => {
    const api = timedApi({ chartChoice: ['averageViewDuration'], chartGrouping: 'week' })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_grouping: true },
    }
    api.summaryDays = Array.from({ length: 28 }, (_, i) => ({
      day: addDays('2026-09-13', i),
      engagedViews: 10 + i,
      views: 20 + i,
      estimatedMinutesWatched: 60,
      averageViewDuration: 100 + i,
    }))
    const container = await render()
    const heading = [
      ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
    ].find(({ textContent }) => textContent === 'Engaged views')
    if (!heading) throw new Error('No heading toggle named Engaged views')

    expect(headingsIn(container)).toEqual(['Engaged views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')
    expect(toggleNamed(container, 'Engaged views')?.getAttribute('aria-disabled')).toBe('true')
    expect(heading.getAttribute('aria-pressed')).toBe('true')
    expect(heading.getAttribute('aria-disabled')).toBe('true')

    await press(container, 'Engaged views')
    await click(heading)

    expect(lastSaveOf(api)).toBeUndefined()
    expect(vi.mocked(track)).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'chart_toggled' }),
    )
    expect(headingsIn(container)).toEqual(['Engaged views'])
  })

  test('with the average view duration card the only chart in the layout, the "Group by" control offers no Week, so the charts card never loses its chart and its control, and a Week in the address draws by day', async () => {
    const cards: Layout['cards'] = [
      { type: 'averageViewDuration', width: 4 },
      { type: 'charts', width: 12 },
    ]
    const api = timedApi({ layout: { version: 1, cards, audience: true, retention: true } })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_grouping: true },
    }
    api.summaryDays = Array.from({ length: 21 }, (_, i) => ({
      day: addDays('2026-09-02', i),
      engagedViews: 1,
      views: 2,
      estimatedMinutesWatched: 60,
      averageViewDuration: 100,
    }))
    const byDay = await render('?window=lifetime')

    expect(headingsIn(byDay)).toEqual(['Average view duration'])
    expect(groupingsOfferedIn(byDay)).toBeNull()
    rendered?.unmount()

    const container = await render('?window=lifetime&group=week')

    expect(headingsIn(container)).toEqual(['Average view duration'])
    expect(pressedIn(container, 'Average view duration')).toBe('true')
    expect(groupingsOfferedIn(container)).toBeNull()
  })
})

describe('the average view duration card with release_chart_toggles off (stillstats#295)', () => {
  test('the label is no toggle and no chart of it shows in the stack, where with the flag on it is a toggle', async () => {
    timedApi({ chartChoice: ['averageViewDuration'] })
    const on = await render()
    expect(toggleNamed(on, 'Average view duration')).not.toBeNull()
    rendered?.unmount()

    timedApi({ chartChoice: ['averageViewDuration'] }, false)
    const container = await render()

    expect(toggleNamed(container, 'Average view duration')).toBeNull()
    expect(container.querySelector('.summary-grid .card')).not.toBeNull()
    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
  })

  test('at 375px a saved choice of it alone shows the engaged views chart, where with the flag on it shows its own', async () => {
    setViewport({ width: 375, height: 812 })
    timedApi({ chartChoice: ['averageViewDuration'] })
    const on = await render()
    expect(headingsIn(on)).toEqual(['Average view duration'])
    rendered?.unmount()

    timedApi({ chartChoice: ['averageViewDuration'] }, false)
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(toggleNamed(container, 'Average view duration')).toBeNull()
  })
})
