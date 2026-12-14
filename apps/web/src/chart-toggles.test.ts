// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) with
// `release_chart_toggles` on in the client settings, and read the charts
// shown through their headings, the cards' toggles through their buttons' names and `aria-pressed`,
// the saved choice through the last preferences save, the address, and the events `track` sends.
// happy-dom lays nothing out and TanStack Charts draws nothing here, so no test shows a chart's
// height, the stacked charts sharing one left edge, or the placeholder holding the charts' places
// when the numbers land: web.test.ts holds the heights in the stylesheet, and the browser walk
// (`pnpm test:browser`) measures all three in Chrome at 1440x900 and 375px. With the flag off, the
// summary's chart choice is app.test.ts's, whose tests this ticket leaves unchanged. The charts and
// the heading's toggles follow the layout's cards (stillstats#394), so a test in Everything, whose
// cards run in the fixed chart order, reads them in that order.

import {
  addDays,
  appliedCopyOf,
  type ChannelDay,
  type Layout,
  type Preferences,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
  withSummaryRhythm,
} from './fake-api.ts'
import { layoutItemText } from './layout-dialog.ts'
import { editBarLabel, editDoneText } from './layout-edit.ts'
import { revenueOnlySaved } from './layout-seeds.ts'
import { sidebarLabel } from './sidebar.ts'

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

/** The fake API with `release_chart_toggles` on, and the preferences `saved`. */
function togglesApi(saved: Preferences = {}): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_chart_toggles: true },
  }
  api.summaryDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  return api
}

/**
 * A paid channel with revenue consent, whose days carry revenue in dollars and the stored history,
 * so all seven charts draw: engaged views, watch hours, revenue, RPM, views, impressions and CTR.
 */
function paidApi(saved: Preferences = {}): FakeApi {
  const api = togglesApi(saved)
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 2.74,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  const earned = (day: ChannelDay, estimatedRevenue: number): ChannelDay => ({
    ...day,
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue / 2,
    estimatedRedPartnerRevenue: 0,
    impressions: 100,
    ctr: 0.1,
  })
  api.summaryDays = api.summaryDays.map((day, index) => earned(day, index === 0 ? 3 : 2.48))
  api.summaryHistory = {
    impressions: 200,
    ctr: 0.1,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
  }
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

/** The card toggle named `name`: a card's label, or the RPM line, whose text starts "RPM". */
function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        '.summary-grid button.card-choose, .summary-grid button.card-choose-detail',
      ),
    ].find(({ textContent }) => textContent === name || textContent?.startsWith(`${name}:`)) ?? null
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

/** The charts card heading's toggle named `name`, which never changes with its state. */
function headingToggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button')].find(
      ({ textContent }) => textContent === name,
    ) ?? null
  )
}

/** The charts card heading's toggles, by name and `aria-pressed`, in order. */
function headingTogglesIn(container: HTMLElement): [string | null, string | null][] {
  return [
    ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
  ].map((button) => [button.textContent, button.getAttribute('aria-pressed')])
}

async function pressHeading(container: HTMLElement, name: string): Promise<void> {
  const toggle = headingToggleNamed(container, name)
  if (!toggle) throw new Error(`No heading toggle named ${name}`)
  await click(toggle)
}

function lastSaveOf(api: FakeApi): unknown {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences')
    .at(-1)?.body
}

describe('the cards toggle a stack of charts with release_chart_toggles on (stillstats#290)', () => {
  test('a press on the watch hours label shows its chart under engaged views, pressed, and a second press hides it', async () => {
    paidApi()
    const container = await render()
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Watch hours')).toBe('false')

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(pressedIn(container, 'Watch hours')).toBe('true')
    expect(pressedIn(container, 'Engaged views')).toBe('true')

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Watch hours')).toBe('false')
  })

  test('pressing CTR, then watch hours, then revenue shows them in the fixed chart order', async () => {
    paidApi()
    const container = await render()

    await press(container, 'Impressions click-through rate')
    await press(container, 'Watch hours')
    await press(container, 'Estimated revenue')

    expect(headingsIn(container)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'Impressions click-through rate',
    ])
  })

  test("on a channel without revenue the revenue card's label is no toggle, and on a free channel neither the impressions nor the CTR label is", async () => {
    togglesApi()
    const container = await render()

    expect(toggleNamed(container, 'Engaged views')).not.toBeNull()
    expect(toggleNamed(container, 'Watch hours')).not.toBeNull()
    expect(toggleNamed(container, 'Estimated revenue')).toBeNull()
    expect(toggleNamed(container, 'Impressions')).toBeNull()
    expect(toggleNamed(container, 'Impressions click-through rate')).toBeNull()
    expect(container.querySelector('button.card-choose-detail')).toBeNull()
  })

  test('a saved layout without the charts card has no label or RPM line that toggles, at 375px too', async () => {
    setViewport({ width: 375, height: 812 })
    const cards: Layout['cards'] = [
      { type: 'engagedViews', width: 4 },
      { type: 'watchTime', width: 4 },
      { type: 'revenue', width: 4 },
      { type: 'numbersTable', width: 12 },
    ]
    paidApi({ layout: { version: 1, cards, audience: true, retention: true } })
    const container = await render()

    expect(container.querySelector('.summary-grid .card')).not.toBeNull()
    expect(container.querySelector('button.card-choose, button.card-choose-detail')).toBeNull()
  })

  test('a saved choice of revenue and RPM on a channel without revenue shows engaged views alone', async () => {
    togglesApi({ chartChoice: ['revenue', 'rpm'], chartCard: 'revenue' })
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')
  })

  // stillstats#351: the default shown in place of a choice this channel cannot draw is pressed and
  // unavailable, and a press on it changes nothing.
  test('a saved choice of revenue and RPM on a channel without revenue shows engaged views as a pressed, disabled toggle, which a press leaves as it is', async () => {
    const api = togglesApi({ chartChoice: ['revenue', 'rpm'], chartCard: 'revenue' })
    const container = await render()
    const heading = headingToggleNamed(container, 'Engaged views and views')

    expect(pressedIn(container, 'Engaged views')).toBe('true')
    expect(toggleNamed(container, 'Engaged views')?.getAttribute('aria-disabled')).toBe('true')
    expect(heading?.getAttribute('aria-pressed')).toBe('true')
    expect(heading?.getAttribute('aria-disabled')).toBe('true')
    expect(toggleNamed(container, 'Watch hours')?.getAttribute('aria-disabled')).toBeNull()
    expect(headingToggleNamed(container, 'Watch hours')?.getAttribute('aria-disabled')).toBeNull()

    await press(container, 'Engaged views')
    await pressHeading(container, 'Engaged views and views')

    expect(lastSaveOf(api)).toBeUndefined()
    expect(rendered?.address()).toBe('')
    expect(vi.mocked(track)).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'chart_toggled' }),
    )
    expect(pressedIn(container, 'Engaged views')).toBe('true')
  })

  // stillstats#342: a press changes only its own chart, so a chosen chart this channel cannot draw
  // stays chosen.
  test('a press on the only chart shown, and one that turns a chart on, keep a chosen chart the summary cannot draw', async () => {
    const api = togglesApi({ chartChoice: ['engagedViews', 'revenue'] })
    const container = await render()
    expect(headingsIn(container)).toEqual(['Engaged views and views'])

    await press(container, 'Engaged views')

    expect(lastSaveOf(api)).toEqual({ chartChoice: ['revenue'], chartCard: 'revenue' })
    expect(rendered?.address()).toBe('?card=revenue')
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')
    expect(container.querySelector('.metric-charts .charts-empty')).toBeNull()

    await press(container, 'Watch hours')

    expect(lastSaveOf(api)).toMatchObject({ chartChoice: ['watchTime', 'revenue'] })
    expect(rendered?.address()).toBe('?card=watchTime,revenue')
    expect(pressedIn(container, 'Engaged views')).toBe('false')
  })

  test('Revenue only with nothing saved shows the revenue chart, its label pressed', async () => {
    paidApi(revenueOnlySaved)
    const container = await render()

    expect(headingsIn(container)).toEqual(['Estimated revenue'])
    expect(pressedIn(container, 'Estimated revenue')).toBe('true')
  })

  test('a press saves the set, writes the address and sends chart_toggled on, and a second press sends it off', async () => {
    const api = paidApi()
    const container = await render()

    await press(container, 'Watch hours')

    expect(lastSaveOf(api)).toEqual({
      chartChoice: ['engagedViews', 'watchTime'],
      chartCard: 'engagedViews',
    })
    expect(rendered?.address()).toBe('?card=engagedViews,watchTime')
    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'watchTime',
      on: true,
    })

    await press(container, 'Watch hours')

    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'watchTime',
      on: false,
    })
  })

  test('at a 375px viewport a press shows two charts, as the stacked-charts breakpoint does not apply', async () => {
    setViewport({ width: 375, height: 812 })
    paidApi()
    const container = await render()

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(vi.mocked(track)).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'chart_metric_changed' }),
    )
  })

  test("the revenue card's RPM line toggles the RPM chart beside revenue", async () => {
    paidApi()
    const container = await render()

    await press(container, 'RPM')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'RPM'])
    expect(pressedIn(container, 'RPM')).toBe('true')
    expect(pressedIn(container, 'Estimated revenue')).toBe('false')

    await press(container, 'Estimated revenue')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Estimated revenue', 'RPM'])
  })

  test("the charts' section is marked toggled, so each chart below the first plots at 6rem at every size", async () => {
    paidApi()
    const container = await render()

    expect(container.querySelector('.metric-charts.metric-charts-toggled')).not.toBeNull()
  })
})

/**
 * The hover card's text, as the plot's live region reads it, on the chart headed `heading` after
 * the `keys` pressed on its focused plot: ArrowRight once is the first day.
 */
async function hoverOf(container: HTMLElement, heading: string, keys: string[]): Promise<string> {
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
  return (
    chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent ?? 'no card'
  )
}

function legendIn(container: HTMLElement, heading: string): string[] | null {
  const chart = [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
    (one) => one.querySelector('h2')?.textContent === heading,
  )
  const legend = chart?.querySelector('.views-chart-legend')
  return legend
    ? [...legend.querySelectorAll('li')].map(({ textContent }) => textContent ?? '')
    : null
}

// stillstats#293: the views card toggles a views chart. The summary's engaged views chart keeps its
// views line beside it (stillstats#481).
describe('the views chart with release_chart_toggles on (stillstats#293)', () => {
  test("the views label toggles the views chart, whose hover card shows the day's views", async () => {
    togglesApi()
    const container = await render()
    expect(pressedIn(container, 'Views')).toBe('false')

    await press(container, 'Views')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Views'])
    expect(pressedIn(container, 'Views')).toBe('true')
    expect(await hoverOf(container, 'Views', ['ArrowRight'])).toBe('Views 700')

    await press(container, 'Views')

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Views')).toBe('false')
  })

  test('in Running total mode the views chart adds the days up', async () => {
    togglesApi({ chartChoice: ['views'] })
    const container = await render()
    const runningTotal = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      ({ textContent }) => textContent === 'Running total',
    )
    if (!runningTotal) throw new Error('No Running total button')

    await click(runningTotal)

    expect(headingsIn(container)).toEqual(['Views'])
    expect(await hoverOf(container, 'Views', ['ArrowRight', 'ArrowRight'])).toBe('Views 1,500')
  })

  // stillstats#481: the summary's engaged views chart keeps its views line, as a video's detail
  // screen's does, whether or not the views chart shows beside it.
  test("the summary's engaged views chart is headed Engaged views and views, with the views line, legend and views on its hover card, with the views chart off and on", async () => {
    togglesApi()
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(legendIn(container, 'Engaged views and views')).toEqual(['Engaged views', 'Views'])
    expect(await hoverOf(container, 'Engaged views and views', ['ArrowRight'])).toBe(
      'Engaged views 600, Views 700',
    )
    expect(headingToggleNamed(container, 'Engaged views and views')).not.toBeNull()

    await press(container, 'Views')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Views'])
    expect(legendIn(container, 'Engaged views and views')).toEqual(['Engaged views', 'Views'])
    // The shared cursor kept its day, so End then Home reads the first day again.
    expect(await hoverOf(container, 'Engaged views and views', ['End', 'Home'])).toBe(
      'Engaged views 600, Views 700',
    )
    expect(await hoverOf(container, 'Views', ['End', 'Home'])).toBe('Views 700')
  })

  test("in a layout without the views card, the summary's engaged views chart keeps its views line and heading, with no Views toggle", async () => {
    const everything = appliedCopyOf('everything')
    togglesApi({
      layout: { ...everything, cards: everything.cards.filter(({ type }) => type !== 'views') },
    })
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(legendIn(container, 'Engaged views and views')).toEqual(['Engaged views', 'Views'])
    expect(await hoverOf(container, 'Engaged views and views', ['ArrowRight'])).toBe(
      'Engaged views 600, Views 700',
    )
    expect(toggleNamed(container, 'Views')).toBeNull()
    expect(headingToggleNamed(container, 'Views')).toBeNull()
  })

  test("a video's detail screen keeps the views line on its engaged views chart, and its heading toggle the chart's name", async () => {
    togglesApi()
    const summary = await render()
    expect(headingsIn(summary)).toEqual(['Engaged views and views'])
    rendered?.unmount()

    const container = await render('videos/video-1')

    expect(headingsIn(container)[0]).toBe('Engaged views and views')
    expect(legendIn(container, 'Engaged views and views')).toEqual(['Engaged views', 'Views'])
    expect(await hoverOf(container, 'Engaged views and views', ['ArrowRight'])).toBe(
      'Engaged views 600, Views 700',
    )
    expect(headingTogglesIn(container).map(([name]) => name)).toEqual([
      'Engaged views and views',
      'Watch hours',
    ])
  })

  test('with the flag off, the engaged views chart keeps its views line and heading, and the views label is no toggle', async () => {
    togglesApi()
    const on = await render()
    expect(toggleNamed(on, 'Views')).not.toBeNull()
    rendered?.unmount()

    const api = togglesApi()
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(legendIn(container, 'Engaged views and views')).toEqual(['Engaged views', 'Views'])
    expect(await hoverOf(container, 'Engaged views and views', ['ArrowRight'])).toBe(
      'Engaged views 600, Views 700',
    )
    expect(toggleNamed(container, 'Views')).toBeNull()
  })
})

/**
 * The fake API with the toggles on, the Subscribers card showing a total, and days that gain 12 and
 * lose 2 subscribers on 2026-10-03, and gain 3 and lose 8 on 2026-10-04, the losing day.
 */
function subscribersApi(saved: Preferences = {}): FakeApi {
  const api = togglesApi(saved)
  api.summarySubscriberTotal = 412
  const [first, losing] = api.summaryDays
  if (!first || !losing) throw new Error('togglesApi answers two days')
  api.summaryDays = [
    { ...first, subscribersGained: 12, subscribersLost: 2 },
    { ...losing, subscribersGained: 3, subscribersLost: 8 },
  ]
  return api
}

/**
 * stillstats#394: a layout whose cards run revenue, engaged views, Subscribers and watch time, then
 * the charts card and the numbers table, so its charts stack as revenue, RPM, engaged views, net
 * subscribers and watch hours.
 */
const reorderedLayout: Layout = {
  version: 1,
  cards: [
    { type: 'revenue', width: 4 },
    { type: 'engagedViews', width: 4 },
    { type: 'subscribers', width: 4 },
    { type: 'watchTime', width: 4 },
    { type: 'charts', width: 12 },
    { type: 'numbersTable', width: 12 },
  ],
  audience: true,
  retention: true,
}

/** The headings of `reorderedLayout`'s five charts, in the order of its cards. */
const reorderedHeadings = [
  'Estimated revenue',
  'RPM',
  'Engaged views and views',
  'Net subscribers',
  'Watch hours',
]

/**
 * The paid channel, whose days also gain and lose subscribers, with its Subscribers card's total,
 * so every chart of `reorderedLayout` draws.
 */
function orderedApi(saved: Preferences = {}): FakeApi {
  const api = paidApi(saved)
  api.summarySubscriberTotal = 412
  api.summaryDays = api.summaryDays.map((day, index) => ({
    ...day,
    subscribersGained: index === 0 ? 12 : 3,
    subscribersLost: index === 0 ? 2 : 8,
  }))
  return api
}

function chartHeaded(container: HTMLElement, heading: string): HTMLElement | null {
  return (
    [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
      (one) => one.querySelector('h2')?.textContent === heading,
    ) ?? null
  )
}

/** The chart's scale labels, top then bottom. */
function scaleLabelsIn(container: HTMLElement, heading: string): (string | null)[] {
  return [...(chartHeaded(container, heading)?.querySelectorAll('.chart-label') ?? [])].map(
    ({ textContent }) => textContent,
  )
}

/** The notes under the chart's heading. */
function chartNotesIn(container: HTMLElement, heading: string): (string | null)[] {
  return [...(chartHeaded(container, heading)?.querySelectorAll('p.note') ?? [])].map(
    ({ textContent }) => textContent,
  )
}

/** Where each chart's zero line sits, as its style's `top`, by the chart's heading. */
function zeroLinesIn(container: HTMLElement): [string | null, string][] {
  return [...container.querySelectorAll<HTMLElement>('.metric-chart')].flatMap((chart) =>
    [...chart.querySelectorAll<HTMLElement>('.zero-line')].map((line): [string | null, string] => [
      chart.querySelector('h2')?.textContent ?? null,
      line.style.top,
    ]),
  )
}

// stillstats#294: the subscribers gained card toggles its chart, and the Subscribers card a net
// subscribers chart, gained less lost by day, from the whole channel with a format chosen.
describe('the subscribers gained and net subscribers charts with release_chart_toggles on (stillstats#294)', () => {
  test("both labels toggle their charts, which show in the fixed order, the gained chart the day's figure and the net chart a losing day below its zero line", async () => {
    subscribersApi()
    const container = await render()
    expect([
      pressedIn(container, 'Subscribers gained'),
      pressedIn(container, 'Subscribers'),
    ]).toEqual(['false', 'false'])

    await press(container, 'Subscribers')
    await press(container, 'Subscribers gained')

    expect(headingsIn(container)).toEqual([
      'Engaged views and views',
      'Subscribers gained',
      'Net subscribers',
    ])
    expect([
      pressedIn(container, 'Subscribers gained'),
      pressedIn(container, 'Subscribers'),
    ]).toEqual(['true', 'true'])
    expect(await hoverOf(container, 'Subscribers gained', ['End'])).toBe('Subscribers gained 3')
    expect(await hoverOf(container, 'Net subscribers', ['Home'])).toBe('Net subscribers 10')
    expect(await hoverOf(container, 'Net subscribers', ['End'])).toBe('Net subscribers -5')
    expect(scaleLabelsIn(container, 'Net subscribers')).toEqual(['10', '-5'])
    // 10 over the plot's 15 from -5 to 10, so zero sits a third of the way up.
    const [line, ...others] = zeroLinesIn(container)
    expect(others).toEqual([])
    expect(line?.[0]).toBe('Net subscribers')
    expect(Number.parseFloat(line?.[1] ?? '')).toBeCloseTo(66.67, 1)
    expect(chartNotesIn(container, 'Net subscribers')).toEqual([])
  })

  test('in Running total mode the net subscribers chart shows the running sum', async () => {
    subscribersApi({ chartChoice: ['subscribersGained', 'subscribers'] })
    const container = await render()
    const runningTotal = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      ({ textContent }) => textContent === 'Running total',
    )
    if (!runningTotal) throw new Error('No Running total button')

    await click(runningTotal)

    expect(headingsIn(container)).toEqual(['Subscribers gained', 'Net subscribers'])
    expect(await hoverOf(container, 'Net subscribers', ['End'])).toBe('Net subscribers 5')
    expect(await hoverOf(container, 'Subscribers gained', ['End'])).toBe('Subscribers gained 15')
  })

  test("with a format chosen, the net chart reads the whole channel's days and notes it counts every format, while the gained chart follows the format", async () => {
    // Pinned off: the note is a line under the heading with the flag off alone (stillstats#482).
    const api = withSummaryRhythm(
      subscribersApi({ chartChoice: ['subscribersGained', 'subscribers'] }),
      false,
    )
    // Every format gains 5 and loses 9 on 2026-10-03, and gains 7 and loses 1 on 2026-10-04.
    api.summaryEveryFormatSubscribers = [
      { day: '2026-10-03', subscribersGained: 5, subscribersLost: 9 },
      { day: '2026-10-04', subscribersGained: 7, subscribersLost: 1 },
    ]
    const container = await render('?format=short')

    expect(headingsIn(container)).toEqual(['Subscribers gained', 'Net subscribers'])
    expect(await hoverOf(container, 'Net subscribers', ['ArrowRight'])).toBe('Net subscribers -4')
    expect(await hoverOf(container, 'Net subscribers', ['End'])).toBe('Net subscribers 6')
    expect(await hoverOf(container, 'Subscribers gained', ['End'])).toBe('Subscribers gained 3')
    expect(chartNotesIn(container, 'Net subscribers')).toEqual([
      'These numbers count every format.',
    ])
    expect(chartNotesIn(container, 'Subscribers gained')).toEqual([])
  })

  test("a format's summary answered without the whole channel's days draws no net chart, and the Subscribers label is no toggle", async () => {
    const api = subscribersApi({ chartChoice: ['subscribersGained', 'subscribers'] })
    api.summaryEveryFormatSubscribers = null
    const container = await render('?format=short')

    expect(headingsIn(container)).toEqual(['Subscribers gained'])
    expect(toggleNamed(container, 'Subscribers')).toBeNull()
    expect(pressedIn(container, 'Subscribers gained')).toBe('true')
  })

  test('with the flag off, neither label is a toggle and neither chart shows, where with it on both are', async () => {
    subscribersApi({ chartChoice: ['subscribersGained', 'subscribers'] })
    const on = await render()
    expect([toggleNamed(on, 'Subscribers gained'), toggleNamed(on, 'Subscribers')]).not.toContain(
      null,
    )
    expect(zeroLinesIn(on)).toHaveLength(1)
    rendered?.unmount()

    const api = subscribersApi({ chartChoice: ['subscribersGained', 'subscribers'] })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(toggleNamed(container, 'Subscribers gained')).toBeNull()
    expect(toggleNamed(container, 'Subscribers')).toBeNull()
    expect(zeroLinesIn(container)).toEqual([])
  })
})

// stillstats#291: the charts card's heading repeats the cards' toggles, in the same state.
describe("the charts card's heading toggles with release_chart_toggles on (stillstats#291)", () => {
  test('a press on a card label or on a heading toggle shows the same state in both, and each sends chart_toggled', async () => {
    paidApi()
    const container = await render()

    await press(container, 'Watch hours')

    expect(headingToggleNamed(container, 'Watch hours')?.getAttribute('aria-pressed')).toBe('true')

    await pressHeading(container, 'Impressions click-through rate')

    expect(headingsIn(container)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Impressions click-through rate',
    ])
    expect(pressedIn(container, 'Impressions click-through rate')).toBe('true')
    expect(
      headingToggleNamed(container, 'Impressions click-through rate')?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'ctr',
      on: true,
    })

    await pressHeading(container, 'Impressions click-through rate')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(pressedIn(container, 'Impressions click-through rate')).toBe('false')
    expect(
      headingToggleNamed(container, 'Impressions click-through rate')?.getAttribute('aria-pressed'),
    ).toBe('false')
    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'ctr',
      on: false,
    })
  })

  test('on the paid channel the heading holds one toggle per chart, each named for its chart, in the fixed chart order', async () => {
    paidApi()
    const container = await render()

    expect(headingTogglesIn(container)).toEqual([
      ['Engaged views and views', 'true'],
      ['Watch hours', 'false'],
      ['Estimated revenue', 'false'],
      ['RPM', 'false'],
      ['Views', 'false'],
      ['Impressions', 'false'],
      ['Impressions click-through rate', 'false'],
    ])
  })

  test('a chart left out of the layout, or one that cannot draw, has no heading toggle', async () => {
    const cards: Layout['cards'] = [
      { type: 'engagedViews', width: 4 },
      { type: 'revenue', width: 4 },
      { type: 'impressions', width: 4 },
      { type: 'charts', width: 12 },
    ]
    paidApi({ layout: { version: 1, cards, audience: true, retention: true } })
    const withoutWatchHours = await render()

    expect(headingToggleNamed(withoutWatchHours, 'Engaged views and views')).not.toBeNull()
    expect(headingToggleNamed(withoutWatchHours, 'Watch hours')).toBeNull()
    rendered?.unmount()

    togglesApi()
    const free = await render()

    expect(headingTogglesIn(free).map(([name]) => name)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Views',
    ])
  })

  test('the charts card holds its heading toggles with the flag on alone', async () => {
    const api = paidApi()
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }
    const off = await render()

    expect(off.querySelector('.metric-charts')).not.toBeNull()
    expect(off.querySelector('.chart-toggles')).toBeNull()
    rendered?.unmount()

    paidApi()
    const on = await render()

    expect(on.querySelector('.metric-charts .chart-toggles')).not.toBeNull()
  })
})

// stillstats#291: every chart turned off is a choice of its own, which the charts card shows as its
// heading, its toggles and modes, and one line, with no plot, axis or upload markers.
describe("the charts card's empty state with release_chart_toggles on (stillstats#291)", () => {
  /** The charts card's parts in the empty state, or out of it. */
  function chartsPartsIn(container: HTMLElement) {
    const charts = container.querySelector('.metric-charts')
    return {
      charts: charts?.querySelectorAll('.metric-chart').length,
      axis: charts?.querySelectorAll('.metric-charts-axis').length,
      markerRows: charts?.querySelectorAll('.upload-markers-track').length,
      modes: charts?.querySelectorAll('fieldset[aria-label="Show numbers as"]').length,
      line: charts?.querySelector('.charts-empty')?.textContent ?? null,
    }
  }

  function withUpload(api: FakeApi): FakeApi {
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]
    return api
  }

  test('a press on the only chart shown saves the empty set and shows the toggles, the modes and the line, with no plot, axis or upload markers', async () => {
    const api = withUpload(paidApi())
    // With release_chart_grouping on, the modes hide over no chart (stillstats#391,
    // chart-modes-shown.test.ts), so the flip run sets it off here.
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_grouping: false },
    }
    const container = await render()
    expect(chartsPartsIn(container)).toEqual({
      charts: 1,
      axis: 1,
      markerRows: 1,
      modes: 1,
      line: null,
    })

    await press(container, 'Engaged views')

    expect(lastSaveOf(api)).toEqual({ chartChoice: [] })
    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'engagedViews',
      on: false,
    })
    expect(chartsPartsIn(container)).toEqual({
      charts: 0,
      axis: 0,
      markerRows: 0,
      modes: 1,
      line: 'Choose a card to show its chart',
    })
    expect(headingTogglesIn(container)).toEqual([
      ['Engaged views and views', 'false'],
      ['Watch hours', 'false'],
      ['Estimated revenue', 'false'],
      ['RPM', 'false'],
      ['Views', 'false'],
      ['Impressions', 'false'],
      ['Impressions click-through rate', 'false'],
    ])
    expect(pressedIn(container, 'Engaged views')).toBe('false')
  })

  test('the saved empty set shows the empty state on the next load, not the default', async () => {
    const api = withUpload(paidApi())
    const first = await render()
    await press(first, 'Engaged views')
    rendered?.unmount()
    expect(api.preferences.chartChoice).toEqual([])

    const container = await render()

    expect(rendered?.address()).toBe('')
    expect(headingsIn(container)).toEqual([])
    expect(chartsPartsIn(container).line).toBe('Choose a card to show its chart')
    expect(pressedIn(container, 'Engaged views')).toBe('false')
  })

  test('a press on a heading toggle in the empty state shows that chart alone', async () => {
    const api = paidApi({ chartChoice: [] })
    const container = await render()
    expect(headingsIn(container)).toEqual([])

    await pressHeading(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Watch hours'])
    expect(chartsPartsIn(container).line).toBeNull()
    expect(lastSaveOf(api)).toEqual({ chartChoice: ['watchTime'], chartCard: 'watchTime' })
  })
})

describe('the upload markers sit under the first chart shown, with release_chart_toggles on (stillstats#334)', () => {
  /**
   * The charts card's parts in order, by the charts' headings, the mirror row, the axis and the
   * marker row, and the charts' headings whose plots draw an upload day line.
   */
  function markersIn(container: HTMLElement) {
    const charts = container.querySelector('.metric-charts')
    const parts = [...(charts?.children ?? [])].flatMap((part) => {
      if (part.matches('.metric-chart')) return [part.querySelector('h2')?.textContent ?? '']
      if (part.matches('.upload-markers-mirror')) return ['mirror row']
      if (part.matches('fieldset.upload-markers')) return ['marker row']
      if (part.matches('.metric-charts-axis')) return ['axis']
      return []
    })
    const lined = [...(charts?.querySelectorAll('.metric-chart') ?? [])]
      .filter((chart) => chart.querySelector('.upload-day-line') !== null)
      .map((chart) => chart.querySelector('h2')?.textContent ?? '')
    return { parts, lined }
  }

  function withUpload(api: FakeApi): FakeApi {
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]
    return api
  }

  test('in Revenue only, the marker row sits under the axis below the revenue chart, which draws the upload day line', async () => {
    withUpload(paidApi(revenueOnlySaved))
    const container = await render()

    expect(markersIn(container)).toEqual({
      parts: ['Estimated revenue', 'axis', 'marker row'],
      lined: ['Estimated revenue'],
    })
  })

  test('a saved choice of revenue and RPM holds the mirror row under revenue, the marker row under the axis, and the line on both charts', async () => {
    withUpload(paidApi({ chartChoice: ['revenue', 'rpm'], chartCard: 'revenue' }))
    const container = await render()

    expect(markersIn(container)).toEqual({
      parts: ['Estimated revenue', 'mirror row', 'RPM', 'axis', 'marker row'],
      lined: ['Estimated revenue', 'RPM'],
    })
  })

  test('in Everything with watch hours alone chosen, the marker row sits under the axis below watch hours', async () => {
    withUpload(paidApi({ chartChoice: ['watchTime'], chartCard: 'watchTime' }))
    const container = await render()

    expect(markersIn(container)).toEqual({
      parts: ['Watch hours', 'axis', 'marker row'],
      lined: ['Watch hours'],
    })
  })
})

// The placeholder holds what the landed charts take, so nothing moves when the numbers land: the
// chart places, with no engaged views legend, as the summary's engaged views chart lands without
// one (stillstats#293), and the upload marker rows (stillstats#290 review pass 1). happy-dom lays nothing out, so these count the places, and the browser walk measures them.
describe('the summary placeholder holds the places the landed charts take, with release_chart_toggles on', () => {
  /** The charts' places held while the summary is read, then the landed charts', by their parts. */
  async function heldThenLanded(api: FakeApi, address = '') {
    const reads = [
      api.hold('GET /api/channels/c-1/summary'),
      api.hold('GET /api/channels/c-1/summary'),
    ]
    const container = await render(address)
    const held = container.querySelector('.placeholders')
    // The notes under a chart's heading, as the net subscribers chart's (stillstats#294), each in
    // the one-line place the landed note takes (stillstats#350).
    const heldChartNotes = held?.querySelectorAll(
      '.metric-chart .placeholder-net-every-format-note',
    ).length
    const placesIn = (charts: Element | null, legend: string, markers: string, empty: string) => ({
      charts: charts?.querySelectorAll('.metric-chart').length,
      legends: charts?.querySelectorAll(legend).length,
      markerRows: charts?.querySelectorAll(markers).length,
      toggleRows: charts?.querySelectorAll('.chart-toggles').length,
      emptyLines: charts?.querySelectorAll(empty).length,
    })
    /** The charts card's and the numbers table's grid cells that hold nothing, so take no box. */
    const emptyCellsIn = (grid: Element | null) =>
      ['charts', 'numbersTable'].filter(
        (type) => grid?.querySelector(`[data-card-type="${type}"]`)?.innerHTML === '',
      )
    /**
     * The heading toggles by name, and the toolbar's parts: the modes, and the "Group by" control
     * with its segment count, or none (stillstats#357).
     */
    const controlsIn = (charts: Element | null) => {
      const toolbar = charts?.querySelector('.metric-charts-toolbar')
      return {
        toggles: [...(charts?.querySelectorAll('.chart-toggles .button') ?? [])].map(
          ({ textContent }) => textContent,
        ),
        modes: charts?.querySelectorAll('.metric-charts-modes .button').length ?? 0,
        segments: toolbar
          ? toolbar.querySelectorAll('[data-slot="radio-group-item"]').length
          : null,
      }
    }
    const before = placesIn(
      held,
      '.placeholder-legend',
      '.placeholder-upload-markers',
      '.placeholder-charts-empty',
    )
    const heldControls = controlsIn(held?.querySelector('.metric-charts') ?? null)
    const heldEmpty = emptyCellsIn(held?.querySelector('.summary-grid') ?? null)
    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()
    expect(container.querySelector('.placeholders')).toBeNull()
    return {
      chartNotes: {
        held: heldChartNotes,
        landed: container.querySelectorAll('.metric-charts .metric-chart p.note').length,
      },
      emptyCells: {
        held: heldEmpty,
        landed: emptyCellsIn(container.querySelector('.summary-grid')),
      },
      controls: {
        held: heldControls,
        landed: controlsIn(container.querySelector('.metric-charts')),
      },
      held: before,
      landed: placesIn(
        container.querySelector('.metric-charts'),
        '.views-chart-legend',
        '.upload-markers-track',
        '.charts-empty',
      ),
    }
  }

  test('under a saved Week grouping, with release_chart_grouping on, it holds both upload marker rows, as both land at the week points (stillstats#280)', async () => {
    const api = togglesApi({ chartChoice: ['engagedViews', 'watchTime'], chartGrouping: 'week' })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_grouping: true },
    }
    api.summaryDays = Array.from({ length: 28 }, (_, i) => ({
      day: addDays('2026-09-13', i),
      engagedViews: 1,
      views: 2,
      estimatedMinutesWatched: 60,
    }))
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-09-20', format: 'video' },
    ]

    const { held, landed } = await heldThenLanded(api)

    expect(landed).toEqual({ charts: 2, legends: 1, markerRows: 2, toggleRows: 1, emptyLines: 0 })
    expect(held).toEqual(landed)
  })

  // stillstats#357: with release_chart_grouping on too, the placeholder knows the grouping in force
  // and holds the toolbar with its "Group by" control. The average view duration chart draws under
  // every grouping (stillstats#391), and "Show numbers as" lands only beside a chart it changes, so
  // the placeholder holds its place from the saved choice.
  describe('under the grouping in force, with release_chart_grouping on (stillstats#357)', () => {
    /** 28 days, each carrying an average view duration, and an upload, with both flags on. */
    function timedApi(saved: Preferences = {}): FakeApi {
      const api = togglesApi(saved)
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
      // An upload in the window, so the marker rows the placeholder holds land too.
      api.summaryUploads = [
        { id: 'video-1', title: 'A video', publishDay: '2026-09-20', format: 'video' },
      ]
      return api
    }
    const both: Preferences['chartChoice'] = ['engagedViews', 'averageViewDuration']
    const averageViewDuration = 'Average view duration'

    test.each([
      ['a saved Week', { chartChoice: both, chartGrouping: 'week' } as Preferences, ''],
      ['Week in the address', { chartChoice: both } as Preferences, '?group=week'],
    ])(
      'under %s, a choice of engaged views and average view duration holds both charts and their toggles, as they land, and the toolbar with the modes, Day and Week',
      async (_, saved, address) => {
        const { held, landed, controls } = await heldThenLanded(timedApi(saved), address)

        expect(landed.charts).toBe(2)
        expect(held).toEqual(landed)
        expect(controls.landed.toggles).toContain(averageViewDuration)
        expect(controls.held.toggles).toContain(averageViewDuration)
        expect(controls.landed).toMatchObject({ modes: 2, segments: 2 })
        expect(controls.held).toMatchObject({ modes: 2, segments: 2 })
      },
    )

    test('under a saved Week, the average view duration chart alone holds the toolbar with Day and Week and no modes, as it lands (stillstats#391)', async () => {
      const { held, landed, controls } = await heldThenLanded(
        timedApi({ chartChoice: ['averageViewDuration'], chartGrouping: 'week' }),
      )

      expect(landed.charts).toBe(1)
      expect(held).toEqual(landed)
      expect(controls.landed).toMatchObject({ modes: 0, segments: 2 })
      expect(controls.held).toMatchObject({ modes: 0, segments: 2 })
    })
  })

  test('a saved choice of revenue and RPM on a channel without revenue consent holds engaged views alone, as it lands', async () => {
    const api = togglesApi({ chartChoice: ['revenue', 'rpm'], chartCard: 'revenue' })
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]

    const { held, landed } = await heldThenLanded(api)

    expect(landed).toEqual({ charts: 1, legends: 1, markerRows: 1, toggleRows: 1, emptyLines: 0 })
    expect(held).toEqual(landed)
  })

  // stillstats#481: the engaged views chart lands with its legend, so its place holds the legend's,
  // in a layout without the views card too.
  test('nothing saved holds engaged views with its legend, as it lands, in Everything and in a layout without the views card', async () => {
    const withUpload = (saved: Preferences) => {
      const api = togglesApi(saved)
      api.summaryUploads = [
        { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
      ]
      return api
    }
    const everything = appliedCopyOf('everything')
    const withoutViews = {
      ...everything,
      cards: everything.cards.filter(({ type }) => type !== 'views'),
    }

    const nothingSaved = await heldThenLanded(withUpload({}))
    rendered?.unmount()
    rendered = null
    const noViewsCard = await heldThenLanded(withUpload({ layout: withoutViews }))

    for (const { held, landed } of [nothingSaved, noViewsCard]) {
      expect(landed).toEqual({ charts: 1, legends: 1, markerRows: 1, toggleRows: 1, emptyLines: 0 })
      expect(held).toEqual(landed)
    }
  })

  test('a saved choice of engaged views and views holds both charts, as they land (stillstats#293)', async () => {
    const api = togglesApi({ chartChoice: ['engagedViews', 'views'] })
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]

    const { held, landed } = await heldThenLanded(api)

    expect(landed).toEqual({ charts: 2, legends: 1, markerRows: 2, toggleRows: 1, emptyLines: 0 })
    expect(held).toEqual(landed)
  })

  test('a saved choice of subscribers gained and net subscribers holds both charts, as they land, and with a format chosen the net chart’s note on every format (stillstats#294)', async () => {
    const subscribersApiWithUpload = () => {
      // Pinned off: the note and its place sit under the heading with the flag off alone
      // (stillstats#482).
      const api = withSummaryRhythm(
        subscribersApi({ chartChoice: ['subscribersGained', 'subscribers'] }),
        false,
      )
      api.summaryUploads = [
        { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'short' },
      ]
      return api
    }
    const all = await heldThenLanded(subscribersApiWithUpload())

    expect(all.landed).toEqual({
      charts: 2,
      legends: 0,
      markerRows: 2,
      toggleRows: 1,
      emptyLines: 0,
    })
    expect(all.held).toEqual(all.landed)
    expect(all.chartNotes).toEqual({ held: 0, landed: 0 })

    rendered?.unmount()
    rendered = null
    const api = subscribersApiWithUpload()
    api.summaryEveryFormatSubscribers = [
      { day: '2026-10-03', subscribersGained: 5, subscribersLost: 9 },
      { day: '2026-10-04', subscribersGained: 7, subscribersLost: 1 },
    ]
    const short = await heldThenLanded(api, '?format=short')

    expect(short.landed.charts).toBe(2)
    expect(short.held).toEqual(short.landed)
    expect(short.chartNotes).toEqual({ held: 1, landed: 1 })
  })

  test('Revenue only holds no charts card or numbers table without revenue consent, as neither lands, and the revenue chart and its marker row with it (stillstats#333, stillstats#334)', async () => {
    const unconsented = await heldThenLanded(togglesApi(revenueOnlySaved))

    expect(unconsented.emptyCells.landed).toEqual(['charts', 'numbersTable'])
    expect(unconsented.emptyCells.held).toEqual(unconsented.emptyCells.landed)

    rendered?.unmount()
    rendered = null
    const api = paidApi(revenueOnlySaved)
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]
    const consented = await heldThenLanded(api)

    expect(consented.emptyCells.landed).toEqual([])
    expect(consented.emptyCells.held).toEqual([])
    // The marker row sits under the revenue chart, held and landed (stillstats#334).
    expect(consented.landed).toEqual({
      charts: 1,
      legends: 0,
      markerRows: 1,
      toggleRows: 1,
      emptyLines: 0,
    })
    expect(consented.held).toEqual(consented.landed)
  })

  // stillstats#394: the placeholder reads the same layout, so the toggles' and the charts' places
  // are in the order of its cards, as they land.
  test("in a reordered layout, the toggle row's places are in the order of the cards, as the toggles land, and the charts' places as many as land (stillstats#394)", async () => {
    const api = orderedApi({
      layout: reorderedLayout,
      chartChoice: ['engagedViews', 'watchTime', 'revenue'],
    })
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]

    const { held, landed, controls } = await heldThenLanded(api)

    expect(controls.landed.toggles).toEqual(reorderedHeadings)
    expect(controls.held.toggles).toEqual(controls.landed.toggles)
    expect(landed).toEqual({ charts: 3, legends: 1, markerRows: 2, toggleRows: 1, emptyLines: 0 })
    expect(held).toEqual(landed)
  })

  test('the saved empty set holds the toggle row and the empty line, as it lands (stillstats#291)', async () => {
    const api = paidApi({ chartChoice: [] })
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-10-03', format: 'video' },
    ]

    const { held, landed } = await heldThenLanded(api)

    expect(landed).toEqual({ charts: 0, legends: 0, markerRows: 0, toggleRows: 1, emptyLines: 1 })
    expect(held).toEqual(landed)
  })
})

/** Starts edit mode as a creator does: the sidebar's "Layout" item, then "Edit layout". */
async function startEditMode(container: HTMLElement): Promise<void> {
  const named = (buttons: Iterable<HTMLButtonElement>, name: string) => {
    const button = [...buttons].find(({ textContent }) => textContent?.trim() === name)
    if (!button) throw new Error(`No button named ${name}`)
    return button
  }
  await click(
    named(
      container.querySelectorAll<HTMLButtonElement>(`nav[aria-label="${sidebarLabel}"] button`),
      layoutItemText,
    ),
  )
  await click(named(document.querySelectorAll('[role="dialog"] button'), 'Edit layout'))
}

/** Unmounts the app on view, so the test renders it again. */
function unmountApp(): void {
  rendered?.unmount()
  rendered = null
}

/** Sends `key` to the focused element, as a keyboard does. */
async function pressKey(key: string): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await settle()
}

// stillstats#394: with the toggles on, the charts and the heading's toggles take their order from
// the layout's cards, while the saved choice and the address keep the fixed chart order.
describe("the charts follow the layout's card order, with release_chart_toggles on (stillstats#394)", () => {
  const allFive: Preferences['chartChoice'] = [
    'engagedViews',
    'watchTime',
    'revenue',
    'rpm',
    'subscribers',
  ]

  test('with all their charts chosen, the charts stack and the heading lists its toggles in the order of the cards, RPM right after revenue', async () => {
    orderedApi({ layout: reorderedLayout, chartChoice: allFive })
    const container = await render()

    expect(headingsIn(container)).toEqual(reorderedHeadings)
    expect(headingTogglesIn(container)).toEqual(reorderedHeadings.map((name) => [name, 'true']))
  })

  test('with the chart grouping and the card comparison on too, as in staging, the charts and the toggles keep the order of the cards', async () => {
    const api = orderedApi({ layout: reorderedLayout, chartChoice: allFive })
    api.clientSettings = {
      ...api.clientSettings,
      flags: {
        ...api.clientSettings.flags,
        release_chart_grouping: true,
        release_card_comparison: true,
        release_summary_rhythm: true,
      },
    }
    const container = await render()

    expect(headingsIn(container)).toEqual(reorderedHeadings)
    expect(headingTogglesIn(container).map(([name]) => name)).toEqual(reorderedHeadings)
  })

  test('moving a card in edit mode moves its chart and its toggle to match, while edit mode lasts', async () => {
    orderedApi({ layout: reorderedLayout, chartChoice: allFive })
    const container = await render()
    await startEditMode(container)
    const revenueCard = container.querySelector<HTMLElement>(
      '.summary-grid > [data-card-type="revenue"][tabindex="0"]',
    )
    if (!revenueCard) throw new Error('No focusable revenue card')
    await act(async () => revenueCard.focus())

    await pressKey('ArrowRight')

    const moved = [
      'Engaged views and views',
      'Estimated revenue',
      'RPM',
      'Net subscribers',
      'Watch hours',
    ]
    expect(headingsIn(container)).toEqual(moved)
    expect(headingTogglesIn(container).map(([name]) => name)).toEqual(moved)
  })

  test('with nothing saved, the layout opens on its first card with a chart: revenue here, engaged views in Everything, revenue in Revenue only', async () => {
    orderedApi({ layout: reorderedLayout })
    const reordered = await render()
    expect(headingsIn(reordered)).toEqual(['Estimated revenue'])
    expect(pressedIn(reordered, 'Estimated revenue')).toBe('true')
    unmountApp()

    paidApi()
    expect(headingsIn(await render())).toEqual(['Engaged views and views'])
    unmountApp()

    paidApi(revenueOnlySaved)
    expect(headingsIn(await render())).toEqual(['Estimated revenue'])
  })

  test("a saved choice the screen can't draw falls back to the layout's first drawable chart, pressed and disabled, and a press on it saves nothing", async () => {
    const api = togglesApi({
      layout: {
        ...reorderedLayout,
        cards: [
          { type: 'watchTime', width: 4 },
          { type: 'engagedViews', width: 4 },
          { type: 'revenue', width: 4 },
          { type: 'charts', width: 12 },
        ],
      },
      chartChoice: ['revenue'],
      chartCard: 'revenue',
    })
    const container = await render()
    const heading = headingToggleNamed(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Watch hours'])
    expect(pressedIn(container, 'Watch hours')).toBe('true')
    expect(toggleNamed(container, 'Watch hours')?.getAttribute('aria-disabled')).toBe('true')
    expect(heading?.getAttribute('aria-pressed')).toBe('true')
    expect(heading?.getAttribute('aria-disabled')).toBe('true')
    expect(toggleNamed(container, 'Engaged views')?.getAttribute('aria-disabled')).toBeNull()

    await press(container, 'Watch hours')
    await pressHeading(container, 'Watch hours')

    expect(lastSaveOf(api)).toBeUndefined()
    expect(rendered?.address()).toBe('')
    expect(headingsIn(container)).toEqual(['Watch hours'])
  })

  test('the saved choice and the address after a press are listed in the fixed chart order, while the charts stack in the order of the cards', async () => {
    const api = orderedApi({ layout: reorderedLayout })
    const container = await render()

    await press(container, 'Engaged views')
    await press(container, 'Watch hours')

    expect(lastSaveOf(api)).toEqual({
      chartChoice: ['engagedViews', 'watchTime', 'revenue'],
      chartCard: 'engagedViews',
    })
    expect(rendered?.address()).toBe('?card=engagedViews,watchTime,revenue')
    expect(headingsIn(container)).toEqual([
      'Estimated revenue',
      'Engaged views and views',
      'Watch hours',
    ])
  })

  test("with the flag off, the same layout stacks its charts in the fixed chart order, and a small screen shows engaged views, where with it on the order is the cards'", async () => {
    const flagOff = (saved: Preferences) => {
      const api = orderedApi(saved)
      api.clientSettings = {
        ...api.clientSettings,
        flags: { ...api.clientSettings.flags, release_chart_toggles: false },
      }
      return api
    }
    setViewport({ width: 1440, height: 900 })
    orderedApi({ layout: reorderedLayout, chartChoice: allFive })
    expect(headingsIn(await render())).toEqual(reorderedHeadings)
    unmountApp()

    flagOff({ layout: reorderedLayout, chartChoice: allFive })
    expect(headingsIn(await render())).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
    ])
    unmountApp()

    setViewport({ width: 375, height: 812 })
    flagOff({ layout: reorderedLayout })
    expect(headingsIn(await render())).toEqual(['Engaged views and views'])
  })
})

/** The landed numbers table, outside the placeholder. */
function landedTableIn(container: HTMLElement): HTMLElement {
  const table = [...container.querySelectorAll<HTMLElement>('.numbers-table')].find(
    (each) => !each.closest('.placeholders'),
  )
  if (!table) throw new Error('No landed numbers table')
  return table
}

/** A heading's name: its sort button's text, the direction mark left out, or its own text. */
function headingNameOf(heading: Element): string {
  const named = heading.querySelector('button.sortable-heading') ?? heading
  return (named.textContent ?? '').replace(/[↑↓]/g, '')
}

/**
 * The landed numbers table's columns, left to right: its first heading row, with the revenue
 * sources' heading read as the source headings under it.
 */
function tableColumnsIn(container: HTMLElement): string[] {
  const [first, second] = landedTableIn(container).querySelectorAll('thead tr')
  const sources = [...(second?.querySelectorAll('th') ?? [])].map(headingNameOf)
  return [...(first?.querySelectorAll('th') ?? [])].flatMap((heading) =>
    heading.getAttribute('scope') === 'colgroup' ? sources : [headingNameOf(heading)],
  )
}

/** The numbers table's first body row, its date then its cells, left to right. */
function firstRowIn(container: HTMLElement): (string | null)[] {
  const row = landedTableIn(container).querySelector('tbody tr')
  return [...(row?.children ?? [])].map(({ textContent }) => textContent)
}

// stillstats#397: with the toggles on, the numbers table's value columns take the order of the
// layout's cards, as the charts do, the date first and RPM and the revenue sources after revenue.
describe("the numbers table's columns follow the layout's card order, with release_chart_toggles on (stillstats#397)", () => {
  const reorderedColumns = ['Date', 'Estimated revenue', 'RPM', 'Engaged views', 'Watch hours']

  test('in a layout whose cards run revenue, engaged views, watch time, the columns run the date, revenue, RPM, engaged views, watch hours', async () => {
    orderedApi({ layout: reorderedLayout })
    expect(tableColumnsIn(await render())).toEqual(reorderedColumns)
  })

  // The last heading reads "Other sources" only with release_summary_rhythm off (stillstats#383).
  test('with the revenue sources shown, they sit right after RPM, under their heading', async () => {
    withSummaryRhythm(orderedApi({ layout: reorderedLayout, revenueSources: true }), false)
    const container = await render()

    expect(tableColumnsIn(container)).toEqual([
      'Date',
      'Estimated revenue',
      'RPM',
      'Ads',
      'YouTube Premium',
      'Other sources',
      'Engaged views',
      'Watch hours',
    ])
    const firstRow = landedTableIn(container).querySelectorAll('thead tr:first-child th')
    expect(firstRow[3]?.textContent).toBe('Revenue sources')
  })

  test('with the chart grouping, the card comparison and the summary rhythm on too, as in staging, the columns keep the order of the cards', async () => {
    const api = orderedApi({ layout: reorderedLayout })
    api.clientSettings = {
      ...api.clientSettings,
      flags: {
        ...api.clientSettings.flags,
        release_chart_grouping: true,
        release_card_comparison: true,
        release_summary_rhythm: true,
      },
    }

    expect(tableColumnsIn(await render())).toEqual(reorderedColumns)
  })

  test('moving a card in edit mode moves its column to match', async () => {
    orderedApi({ layout: reorderedLayout })
    const container = await render()
    await startEditMode(container)
    const revenueCard = container.querySelector<HTMLElement>(
      '.summary-grid > [data-card-type="revenue"][tabindex="0"]',
    )
    if (!revenueCard) throw new Error('No focusable revenue card')
    await act(async () => revenueCard.focus())

    await pressKey('ArrowRight')

    expect(tableColumnsIn(container)).toEqual([
      'Date',
      'Engaged views',
      'Estimated revenue',
      'RPM',
      'Watch hours',
    ])
  })

  test("Everything's columns follow its cards, views, impressions and CTR after RPM, and Revenue only's are the date and the revenue", async () => {
    paidApi()
    expect(tableColumnsIn(await render())).toEqual([
      'Date',
      'Engaged views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
      'Views',
      'Impressions',
      'CTR',
    ])
    unmountApp()

    paidApi(revenueOnlySaved)
    expect(tableColumnsIn(await render())).toEqual(['Date', 'Estimated revenue'])
  })

  test('sorting by a moved column still sorts by it and announces it as before, its row read in the order of the cards', async () => {
    orderedApi({ layout: reorderedLayout })
    const container = await render()
    const revenueHeading = [
      ...landedTableIn(container).querySelectorAll<HTMLButtonElement>('button.sortable-heading'),
    ].find((button) => headingNameOf(button) === 'Estimated revenue')
    if (!revenueHeading) throw new Error('No Estimated revenue heading')

    await click(revenueHeading)

    // Oct 3 earned $3.00 over 600 engaged views and 300 minutes, Oct 4 $2.48.
    expect(firstRowIn(container)).toEqual(['Oct 3, 2026', '$3.00', '$5.00', '600', '5.0'])
    expect(revenueHeading.closest('th')?.getAttribute('aria-sort')).toBe('descending')
    expect(landedTableIn(container).previousElementSibling?.textContent).toBe(
      'Estimated revenue, highest first',
    )
  })

  test('with the flag off, the same layout keeps the fixed column order, where with it on the order is the cards', async () => {
    orderedApi({ layout: reorderedLayout })
    expect(tableColumnsIn(await render())).toEqual(reorderedColumns)
    unmountApp()

    const api = orderedApi({ layout: reorderedLayout })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }

    expect(tableColumnsIn(await render())).toEqual([
      'Date',
      'Engaged views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
    ])
  })
})

/** The edit mode bar's "Done", which saves the edits and ends edit mode. */
function doneIn(container: HTMLElement): HTMLButtonElement {
  const done = [
    ...container.querySelectorAll<HTMLButtonElement>(
      `section[aria-label="${editBarLabel}"] button`,
    ),
  ].find(({ textContent }) => textContent?.trim() === editDoneText)
  if (!done) throw new Error('No Done button in the edit mode bar')
  return done
}

/** The number of preferences saves the fake API has had. */
function savesOf(api: FakeApi): number {
  return api.requests.filter(
    ({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences',
  ).length
}

/**
 * A click where a creator's lands on the card of `type` in edit mode. happy-dom does no hit
 * testing, so this clicks what a press at the card's centre reaches in Chrome: its label's
 * `button.card-choose` when there is one, since its `::after` covers the whole card (app.css),
 * and otherwise the card's body, the `dl`.
 */
async function clickCardInEditMode(container: HTMLElement, type: string): Promise<void> {
  const card = container.querySelector<HTMLElement>(
    `.summary-grid-editing[data-card-type="${type}"]`,
  )
  const target =
    card?.querySelector<HTMLElement>('button.card-choose') ?? card?.querySelector<HTMLElement>('dl')
  if (!target) throw new Error(`No ${type} card in edit mode`)
  await click(target)
}

// stillstats#411: in edit mode a click on a card focuses it for moving and resizing, and nothing
// saves until "Done", so no metric card and not the Subscribers card is a chart toggle there, with
// the flag on or off. The charts card's heading keeps its toggles, which follow the draft's order.
describe("in edit mode the cards are no chart toggles, and the charts card's heading still is (stillstats#411)", () => {
  test('with the flag on at 1440x900, no card, Subscribers or RPM line is a toggle, a click on a card saves nothing, and the heading keeps its toggles', async () => {
    const api = orderedApi({ layout: appliedCopyOf('everything') })
    setViewport({ width: 1440, height: 900 })
    const container = await render()
    expect(toggleNamed(container, 'Watch hours')).not.toBeNull()
    expect(toggleNamed(container, 'Subscribers')).not.toBeNull()
    expect(toggleNamed(container, 'RPM')).not.toBeNull()

    await startEditMode(container)
    vi.mocked(track).mockClear()
    const saves = savesOf(api)
    const address = rendered?.address()

    expect(
      container.querySelectorAll(
        '.summary-grid button.card-choose, .summary-grid button.card-choose-detail',
      ),
    ).toHaveLength(0)

    await clickCardInEditMode(container, 'watchTime')
    await clickCardInEditMode(container, 'subscribers')

    expect(savesOf(api)).toBe(saves)
    expect(rendered?.address()).toBe(address)
    expect(vi.mocked(track)).not.toHaveBeenCalled()
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(headingTogglesIn(container)[0]).toEqual(['Engaged views and views', 'true'])
    expect(headingToggleNamed(container, 'Watch hours')?.getAttribute('aria-pressed')).toBe('false')
  })

  test('with the flag on, after "Done" the cards are toggles again, and a press on watch hours shows its chart', async () => {
    paidApi({ layout: appliedCopyOf('everything') })
    setViewport({ width: 1440, height: 900 })
    const container = await render()
    await startEditMode(container)
    expect(toggleNamed(container, 'Watch hours')).toBeNull()

    await click(doneIn(container))

    expect(pressedIn(container, 'Watch hours')).toBe('false')
    await press(container, 'Watch hours')
    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(pressedIn(container, 'Watch hours')).toBe('true')
  })

  test('with the flag off, at 1000x710, where the cards choose the chart outside edit mode, in it none does and a click on a card saves nothing', async () => {
    const api = togglesApi({ layout: appliedCopyOf('everything') })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }
    setViewport({ width: 1000, height: 710 })
    const container = await render()
    expect(toggleNamed(container, 'Watch hours')).not.toBeNull()

    await startEditMode(container)
    vi.mocked(track).mockClear()
    const saves = savesOf(api)
    const address = rendered?.address()

    expect(
      container.querySelectorAll(
        '.summary-grid button.card-choose, .summary-grid button.card-choose-detail',
      ),
    ).toHaveLength(0)

    await clickCardInEditMode(container, 'watchTime')

    expect(savesOf(api)).toBe(saves)
    expect(rendered?.address()).toBe(address)
    expect(vi.mocked(track)).not.toHaveBeenCalled()
  })
})
