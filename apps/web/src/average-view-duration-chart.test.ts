// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) with
// `release_chart_toggles` on in the client settings unless a test turns it off, and read the charts
// shown through their headings, the cards' toggles through their buttons' names and `aria-pressed`,
// a chart's points through its own plot's value text and live region after a key, the saved choice
// through the last preferences save, and the events `track` sends. happy-dom lays nothing out and
// TanStack Charts draws nothing here, so no test shows the line's shape, its scale labels' places
// or the chart's height: metric-charts.test.ts holds the line's scale and labels as pure rules, and
// the browser walk (`pnpm test:browser`) drives the toggled stack in Chrome.

import {
  addDays,
  type ChannelDay,
  type Layout,
  type Preferences,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'
import { daysOf, earlierApi, readingAt } from './summary-charts-fixture.ts'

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
    expect(headingsIn(container)).toEqual(['Engaged views and views'])

    await press(container, 'Average view duration')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Average view duration'])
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

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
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
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
  })

  test('with the average view duration card the only chart in the layout, the "Group by" control offers Week, and the chart draws by week', async () => {
    const cards: Layout['cards'] = [
      { type: 'averageViewDuration', width: 4 },
      { type: 'charts', width: 12 },
    ]
    const api = groupedApi({ layout: { version: 1, cards, audience: true, retention: true } })
    api.summaryDays = viewedDays('2026-09-02', 21)
    const container = await render('?window=lifetime&group=week')

    expect(groupingsOfferedIn(container)).toEqual(['Day', 'Week'])
    expect(headingsIn(container)).toEqual(['Average view duration'])
    expect((await pointOf(container, 'Average view duration', 'End')).title).toBe('Week of Sep 21')
  })
})

/**
 * `count` days from `from`, each with 2 views over its day of the month in minutes watched, and an
 * average view duration of YouTube's own that no period's minutes over its views give.
 */
function viewedDays(from: string, count: number): ChannelDay[] {
  return Array.from({ length: count }, (_, i) => {
    const day = addDays(from, i)
    return {
      day,
      engagedViews: 1,
      views: 2,
      estimatedMinutesWatched: Number(day.slice(8)),
      averageViewDuration: 999,
    }
  })
}

/** `timedApi` with `release_chart_grouping` on too. */
function groupedApi(saved: Preferences = {}): FakeApi {
  const api = timedApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_chart_grouping: true },
  }
  return api
}

// stillstats#391: with release_chart_grouping on, the chart draws under every grouping, each point
// the period's minutes watched over its views, as RPM and CTR are worked out from a period's sums.
describe('the average view duration chart under a grouping with release_chart_grouping on (stillstats#391)', () => {
  test("under Week, each point is the week's minutes watched over its views, a partial one saying how many of its days it holds", async () => {
    // Wednesday 2 September to Tuesday 22 September.
    const api = groupedApi({ chartChoice: ['averageViewDuration'] })
    api.summaryDays = viewedDays('2026-09-02', 21)
    const container = await render('?window=lifetime&group=week')

    expect(pressedIn(container, 'Average view duration')).toBe('true')
    expect(headingsIn(container)).toEqual(['Average view duration'])
    // 2 to 6 September: 20 minutes over 10 views.
    expect(await pointOf(container, 'Average view duration', 'Home')).toEqual({
      title: 'Week of Aug 31',
      values: 'Average view duration 2:00, 5 of 7 days',
    })
    // 7 to 13 September: 70 minutes over 14 views.
    expect(await pointOf(container, 'Average view duration', 'Home', 'ArrowRight')).toEqual({
      title: 'Week of Sep 7',
      values: 'Average view duration 5:00',
    })
    // 21 and 22 September: 43 minutes over 4 views.
    expect(await pointOf(container, 'Average view duration', 'End')).toEqual({
      title: 'Week of Sep 21',
      values: 'Average view duration 10:45, 2 of 7 days',
    })
  })

  test.each([
    // 1 to 29 June: 435 minutes over 58 views.
    ['month', 'Jun 2026', 'Average view duration 7:30, 29 of 30 days'],
    // 1 April to 29 June: 1,396 minutes over 180 views.
    ['quarter', 'Q2 2026', 'Average view duration 7:45, 90 of 91 days'],
  ] as const)(
    "under %s, its last point is the period's minutes watched over its views",
    async (grouping, title, values) => {
      // Thursday 1 January to Monday 29 June, 180 days.
      const api = groupedApi({ chartChoice: ['averageViewDuration'] })
      api.summaryDays = viewedDays('2026-01-01', 180)
      const container = await render(`?window=lifetime&group=${grouping}`)

      expect(await pointOf(container, 'Average view duration', 'End')).toEqual({ title, values })
    },
  )

  test("in Running total, its line stays each period's own and its heading names the grouping, while watch hours adds its periods up", async () => {
    const api = groupedApi({ chartChoice: ['watchTime', 'averageViewDuration'] })
    api.summaryDays = viewedDays('2026-09-02', 21)
    const container = await render('?window=lifetime&group=week&chart=aggregate')

    expect(headingsIn(container)).toEqual(['Watch hours', 'Average view duration by week'])
    expect((await pointOf(container, 'Average view duration by week', 'End')).values).toBe(
      'Average view duration 10:45, 2 of 7 days',
    )
    // Every day's minutes, 2 to 22, are 252, 4.2 hours.
    expect((await pointOf(container, 'Watch hours', 'End')).values).toBe(
      'Watch hours 4.2, 2 of 7 days',
    )
  })

  test("its earlier line under Week is the earlier range's minutes watched over its views in the same days", async () => {
    // 28 days from Wednesday 2 September, day k k minutes over 2 views, and the 28 before them
    // 2k minutes over 2 views.
    const timed = (scale: number) => (index: number) => ({
      views: 2,
      estimatedMinutesWatched: scale * (index + 1),
      averageViewDuration: 999,
    })
    earlierApi(daysOf('2026-09-02', 28, timed(1)), daysOf('2026-08-05', 28, timed(2)))
    const container = await render('?window=last28&group=week&card=averageViewDuration')

    // Days 6 to 12: 63 minutes over 14 views, and the earlier days 6 to 12, 126 minutes over 14.
    expect(await readingAt(container, 'Average view duration', 1)).toBe(
      'Average view duration 4:30, Previous 28 days 9:00',
    )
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
