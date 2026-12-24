// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) and read the
// channel summary's order from the grid's children, the cards' toggles through their names and
// `aria-pressed`, and the events `track` sends. happy-dom answers matchMedia from the viewport each
// test sets, but lays nothing out, evaluates no stylesheet and drops no focus when a node moves, so
// the charted card's place under the bar, the heading's look, and focus staying on a pressed card
// that moves are checked in the headless Chrome walk (`pnpm test:browser`), as is the chart's plot
// starting on the first screen at 375x812 (#572; #583 holds 360x640 and 320x568).
// VoiceOver on iOS is Nick's check on staging.

import { appliedCopyOf, type Layout, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  click,
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  requirePickerDialog,
  requirePickerField,
  settle,
} from './fake-api.ts'
import { revenueOnlySaved } from './layout-seeds.ts'
import { addChartHeading } from './summary-grid.ts'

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

const phone = { width: 375, height: 812 }
const desktop = { width: 1440, height: 900 }

/** The fake API with `saved` and `release_phone_controls` as `phoneControls` gives it. */
function chartFirstApi(phoneControls: boolean, saved: Preferences = {}): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: phoneControls },
  }
  api.summaryDays = [
    { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
    { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
  ]
  return api
}

/** `api` with revenue consent and days that carry revenue, so the revenue chart draws. */
function earning(api: FakeApi): FakeApi {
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
  api.summaryDays = api.summaryDays.map((day, index) => ({
    ...day,
    estimatedRevenue: index === 0 ? 3 : 2.48,
    estimatedAdRevenue: index === 0 ? 1.5 : 1.24,
    estimatedRedPartnerRevenue: 0,
  }))
  return api
}

/** A layout of the given card types, each the row's width, as a creator's own. */
function customLayout(types: Layout['cards'][number]['type'][]): Preferences {
  const { from: _, ...everything } = appliedCopyOf('everything')
  return { layout: { ...everything, cards: types.map((type) => ({ type, width: 12 })) } }
}

/**
 * The landed summary grid's children in order: each card by its type, and the "Add a chart"
 * heading as `+`, its text checked against the heading the grid is given.
 */
function orderIn(container: HTMLElement): string[] {
  const grid = container.querySelector('.summary-grid:not(.placeholders .summary-grid)')
  if (!grid) throw new Error('No landed summary grid')
  return [...grid.children].map((child) => {
    if (child.matches('h2.summary-add-chart')) {
      expect(child.textContent).toBe(addChartHeading)
      return '+'
    }
    return (child as HTMLElement).dataset.cardType ?? child.tagName
  })
}

function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement {
  const toggle = [
    ...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose'),
  ].find(({ textContent }) => textContent === name)
  if (!toggle) throw new Error(`No card toggle named ${name}`)
  return toggle
}

async function press(container: HTMLElement, name: string): Promise<void> {
  await act(async () => toggleNamed(container, name).click())
  await settle()
}

const everythingOrder = appliedCopyOf('everything').cards.map(({ type }) => type)

describe('the channel screen puts the charted figure first on a phone (stillstats#571)', () => {
  test('below 40rem with the flag on, Everything leads with engaged views and the charts, then "Add a chart" over the other metric cards, then the Subscribers total, "Get more views" and the numbers table', async () => {
    setViewport(phone)
    chartFirstApi(true)
    rendered = await renderApp()

    expect(orderIn(rendered.container)).toEqual([
      'engagedViews',
      'charts',
      '+',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'averageViewPercentage',
      'impressions',
      'ctr',
      'subscribers',
      'getMoreViews',
      'numbersTable',
    ])
  })

  test('a press under "Add a chart" adds that chart in the layout order and a second press removes it, each sending the chart_toggled it sends today and nothing else', async () => {
    setViewport(phone)
    chartFirstApi(true)
    rendered = await renderApp()
    const { container } = rendered
    vi.mocked(track).mockClear()

    await press(container, 'Views')

    expect(orderIn(container).slice(0, 4)).toEqual(['engagedViews', 'views', 'charts', '+'])
    expect(toggleNamed(container, 'Views').getAttribute('aria-pressed')).toBe('true')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'chart_toggled', metric: 'views', on: true }],
    ])

    await press(container, 'Watch hours')

    // These days draw no other chart, so with all three on no card under it can add one, and the
    // heading goes; the order stays.
    expect(orderIn(container).slice(0, 5)).toEqual([
      'engagedViews',
      'watchTime',
      'views',
      'charts',
      'revenue',
    ])
    expect(orderIn(container)).not.toContain('+')

    vi.mocked(track).mockClear()
    await press(container, 'Views')

    expect(orderIn(container).slice(0, 5)).toEqual([
      'engagedViews',
      'watchTime',
      'charts',
      '+',
      'revenue',
    ])
    expect(orderIn(container)).toContain('views')
    expect(toggleNamed(container, 'Views').getAttribute('aria-pressed')).toBe('false')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'chart_toggled', metric: 'views', on: false }],
    ])
  })

  test('on a phone a layout leads with its chart only while it holds the charts card and shows a chart: with no charts card, or every chart off, it keeps its saved order', async () => {
    setViewport(phone)
    chartFirstApi(true)
    rendered = await renderApp()

    expect(orderIn(rendered.container).slice(0, 3)).toEqual(['engagedViews', 'charts', '+'])
    rendered.unmount()
    rendered = null

    const noCharts = customLayout(['numbersTable', 'watchTime', 'engagedViews', 'getMoreViews'])
    chartFirstApi(true, noCharts)
    rendered = await renderApp()

    expect(orderIn(rendered.container)).toEqual([
      'numbersTable',
      'watchTime',
      'engagedViews',
      'getMoreViews',
    ])
    rendered.unmount()
    rendered = null

    chartFirstApi(true, { chartChoice: [] })
    rendered = await renderApp()

    expect(orderIn(rendered.container)).toEqual(everythingOrder)
  })

  test.each([
    ['Everything', {}, everythingOrder, ['engagedViews', 'charts', '+', 'watchTime']],
    [
      'Revenue only',
      revenueOnlySaved,
      ['revenue', 'getMoreViews', 'charts', 'numbersTable'],
      ['revenue', 'charts', 'getMoreViews', 'numbersTable'],
    ],
    [
      'a custom layout',
      customLayout(['getMoreViews', 'watchTime', 'charts', 'engagedViews']),
      ['getMoreViews', 'watchTime', 'charts', 'engagedViews'],
      ['watchTime', 'charts', '+', 'engagedViews', 'getMoreViews'],
    ],
  ] as const)(
    '%s takes the phone order only below 40rem with the flag on, and keeps its saved order from 40rem up and with the flag off',
    async (_, saved, savedOrder, phoneOrder) => {
      for (const [viewport, flag, order] of [
        [phone, true, phoneOrder],
        [desktop, true, savedOrder],
        [phone, false, savedOrder],
      ] as const) {
        setViewport(viewport)
        earning(chartFirstApi(flag, saved))
        rendered = await renderApp()

        expect(orderIn(rendered.container).slice(0, order.length)).toEqual(order)
        expect(orderIn(rendered.container)).toHaveLength(
          savedOrder.length + ((order as readonly string[]).includes('+') ? 1 : 0),
        )
        rendered.unmount()
        rendered = null
      }
    },
  )

  test('a custom layout on a phone leads with its charted figure and keeps the rest in saved order', async () => {
    setViewport(phone)
    chartFirstApi(true, {
      ...customLayout(['getMoreViews', 'numbersTable', 'watchTime', 'charts', 'engagedViews']),
      chartChoice: ['engagedViews'],
    })
    rendered = await renderApp()

    expect(orderIn(rendered.container)).toEqual([
      'engagedViews',
      'charts',
      '+',
      'watchTime',
      'getMoreViews',
      'numbersTable',
    ])
  })

  test("while the summary is read, the placeholder holds the phone's order, so the cards land where their places were", async () => {
    setViewport(phone)
    const api = chartFirstApi(true)
    const held = api.hold('GET /api/channels/c-1/summary')
    rendered = await renderApp()
    const placeholderTypes = [
      ...rendered.container.querySelectorAll('.placeholders .summary-grid > *'),
    ].map((child) =>
      child.classList.contains('summary-add-chart') ? '+' : (child as HTMLElement).dataset.cardType,
    )

    held.release()
    await settle()

    expect(placeholderTypes.slice(0, 3)).toEqual(['engagedViews', 'charts', '+'])
    expect(placeholderTypes).toEqual(orderIn(rendered.container))
  })

  test.each(['impressions', 'ctr'] as const)(
    'with the %s chart chosen, a year before the stored history lands its cards where the placeholder held them (stillstats#623)',
    async (chart) => {
      setViewport(phone)
      const api = chartFirstApi(true, { chartChoice: [chart] })
      api.entitlements = {
        ...api.entitlements,
        channels: api.entitlements.channels.map((channel) => ({ ...channel, tier: 'paid' })),
      }
      const days = api.summaryDays
      api.summaryDays = days.map((day) => ({ ...day, impressions: 100, ctr: 0.05 }))
      api.summaryHistory = {
        impressions: 200,
        ctr: 0.05,
        firstDay: '2026-10-03',
        newestDay: '2026-10-04',
      }
      rendered = await renderApp('?window=last28')
      // The history holds these days, so the chosen chart draws and its card leads.
      expect(orderIn(rendered.container).slice(0, 2)).toEqual([chart, 'charts'])

      // The history starts after 2025, so no day of the year carries impressions. The answer still
      // names the history's first day, as the API's does for a range before it.
      api.summaryDays = days.map((day) => ({ ...day, day: day.day.replace('2026', '2025') }))
      api.summaryHistory = { ...api.summaryHistory, impressions: 0, ctr: null }
      const held = api.hold('GET /api/channels/c-1/summary')
      await click(requirePickerField())
      const year = [...requirePickerDialog().querySelectorAll('button')].find(
        ({ textContent }) => textContent?.trim() === '2025',
      )
      if (!year) throw new Error('No 2025 in the date range picker')
      await click(year)
      const placeholderTypes = [
        ...rendered.container.querySelectorAll('.placeholders .summary-grid > *'),
      ].map((child) =>
        child.classList.contains('summary-add-chart')
          ? '+'
          : (child as HTMLElement).dataset.cardType,
      )

      held.release()
      await settle()

      expect(placeholderTypes).toContain('charts')
      expect(placeholderTypes).toEqual(orderIn(rendered.container))
    },
  )

  test('with no remaining metric card able to add a chart, as revenue before consent, neither the placeholder nor the landed summary shows "Add a chart"', async () => {
    setViewport(phone)
    const api = chartFirstApi(true, customLayout(['engagedViews', 'charts', 'revenue']))
    const held = api.hold('GET /api/channels/c-1/summary')
    rendered = await renderApp()
    const placeholderTypes = [
      ...rendered.container.querySelectorAll('.placeholders .summary-grid > *'),
    ].map((child) =>
      child.classList.contains('summary-add-chart') ? '+' : (child as HTMLElement).dataset.cardType,
    )

    held.release()
    await settle()

    expect(placeholderTypes).toEqual(['engagedViews', 'charts', 'revenue'])
    expect(orderIn(rendered.container)).toEqual(['engagedViews', 'charts', 'revenue'])
  })

  test('across a resize at 40rem the summary changes between the saved order and the phone order', async () => {
    setViewport(desktop)
    chartFirstApi(true)
    rendered = await renderApp()
    expect(orderIn(rendered.container)).toEqual(everythingOrder)

    // happy-dom's MediaQueryList starts each listener as not matching, so a wide resize first
    // brings it in step with the window before narrowing across 40rem (as phone-controls-bar.test.ts).
    await act(async () => setViewport({ width: 1441, height: 900 }))
    await act(async () => setViewport(phone))
    await settle()
    expect(orderIn(rendered.container).slice(0, 3)).toEqual(['engagedViews', 'charts', '+'])

    await act(async () => setViewport(desktop))
    await settle()
    expect(orderIn(rendered.container)).toEqual(everythingOrder)
  })
})
