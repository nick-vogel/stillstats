// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), open a video's
// detail screen, and read the charts shown through their headings, the cards' toggles through their buttons' names and
// `aria-pressed`, the saved choice through the last preferences save, the address, and the events
// `track` sends. happy-dom lays nothing out and TanStack Charts draws nothing here, so no test shows
// a chart's height or the placeholder holding the charts' places when the numbers land: the browser
// walk (`pnpm test:browser`) measures the detail's charts landing in their places in Chrome at
// 1440x900 and 375px.

import type { ChannelDay, Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  type FakeApi,
  fakeVideo,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { revenueOnlySaved } from './layout-seeds.ts'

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

const amounts = (estimatedRevenue: number) => ({
  estimatedRevenue,
  estimatedAdRevenue: estimatedRevenue / 2,
  estimatedRedPartnerRevenue: 0,
})

/**
 * The fake API with the preferences `saved`: a paid channel with
 * revenue consent, whose video earned in dollars on both its days and has the stored history, so
 * the detail screen draws its four charts and shows its impressions and CTR cards. The summary's
 * days carry revenue and the history too, so all six of the summary's charts draw.
 */
function paidDetailApi(saved: Preferences = {}): FakeApi {
  const api = installFakeApi(saved)
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.days = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      ...amounts(3),
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      ...amounts(2.48),
    },
  ]
  api.detailRevenue = { ...amounts(5.48), currency: 'USD' }
  api.trafficSources = [
    { type: 'YT_SEARCH', engagedViews: 1000, views: 1200, impressions: 3000, ctr: 0.021 },
  ]
  api.detailHistory = {
    impressions: 3000,
    ctr: 0.021,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
  }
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
    ...amounts(estimatedRevenue),
    impressions: 100,
    ctr: 0.1,
  })
  api.summaryDays = [
    earned({ day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 }, 3),
    earned(
      { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
      2.48,
    ),
  ]
  api.summaryHistory = {
    impressions: 200,
    ctr: 0.1,
    firstDay: '2026-10-03',
    newestDay: '2026-10-04',
  }
  return api
}

const videoAddress = 'videos/video-1'

async function render(address = videoAddress): Promise<HTMLElement> {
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

/** The detail's headline cards, which sit first in its sections. */
function detailCardsIn(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('.video-detail-sections > .cards > div')]
}

/** The summary's or the detail's card toggle named `name`: a card's label, or the RPM line. */
function toggleNamed(container: HTMLElement, name: string): HTMLButtonElement | null {
  return (
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        '.summary-grid button.card-choose, .summary-grid button.card-choose-detail, .video-detail-sections > .cards button.card-choose, .video-detail-sections > .cards button.card-choose-detail',
      ),
    ].find(({ textContent }) => textContent === name || textContent?.startsWith(`${name}:`)) ?? null
  )
}

function pressedIn(container: HTMLElement, name: string): string | null | undefined {
  return toggleNamed(container, name)?.getAttribute('aria-pressed')
}

/** A card toggle's `aria-disabled`: "true" on the screen's fallback (stillstats#351), else none. */
function disabledIn(container: HTMLElement, name: string): string | null | undefined {
  return toggleNamed(container, name)?.getAttribute('aria-disabled')
}

async function press(container: HTMLElement, name: string): Promise<void> {
  const toggle = toggleNamed(container, name)
  if (!toggle) throw new Error(`No toggle named ${name}`)
  await click(toggle)
}

function lastSaveOf(api: FakeApi): unknown {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences')
    .at(-1)?.body
}

describe("a video's detail screen toggles its charts (stillstats#292)", () => {
  test('engaged views shows alone by default, and its cards and RPM line toggle the four charts in the fixed order', async () => {
    paidDetailApi()
    const container = await render()
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')
    expect(pressedIn(container, 'Watch hours')).toBe('false')

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(pressedIn(container, 'Watch hours')).toBe('true')

    await press(container, 'RPM')
    await press(container, 'Estimated revenue')

    expect(headingsIn(container)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
    ])

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Estimated revenue', 'RPM'])
    expect(pressedIn(container, 'Watch hours')).toBe('false')
  })

  test('its impressions and CTR cards are plain cards, beside cards that toggle', async () => {
    paidDetailApi()
    const container = await render()
    const cardOf = (label: string) =>
      detailCardsIn(container).find((card) => card.querySelector('dt')?.textContent === label)

    expect(toggleNamed(container, 'Engaged views')).not.toBeNull()
    for (const label of ['Impressions', 'Impressions click-through rate']) {
      const card = cardOf(label)
      expect(card?.className).toBe('card')
      expect(card?.querySelector('button.card-choose, button.card-choose-detail')).toBeNull()
    }
  })

  test('a choice made on the summary shows on the detail screen, skipping what it cannot draw, and a press there keeps it', async () => {
    const api = paidDetailApi()
    const container = await render('')

    await press(container, 'Impressions click-through rate')
    await press(container, 'Watch hours')
    const link = [...container.querySelectorAll('a')].find(
      ({ textContent }) => textContent === fakeVideo.title,
    )
    if (!link) throw new Error('No link to the video')
    await click(link)

    expect(rendered?.address()).toMatch(/^videos\/video-1\b/)
    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])

    await press(container, 'Estimated revenue')

    expect(lastSaveOf(api)).toMatchObject({
      chartChoice: ['engagedViews', 'watchTime', 'revenue', 'ctr'],
    })
  })

  test('a press saves the set, writes the address and sends chart_toggled on, and a second press sends it off', async () => {
    const api = paidDetailApi()
    const container = await render()

    await press(container, 'Watch hours')

    expect(lastSaveOf(api)).toEqual({
      chartChoice: ['engagedViews', 'watchTime'],
    })
    expect(rendered?.address()).toBe('videos/video-1?card=engagedViews,watchTime')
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

  // The views line itself is the detail's today, and the channel summary's again since
  // stillstats#481 undid its summary-only drop (stillstats#293). This stays as the guard that the
  // detail screen, which has no views card, keeps the line and the heading.
  test('the engaged views chart keeps its views line and heading, alone and stacked over watch hours', async () => {
    paidDetailApi()
    const container = await render()
    const legendOf = () =>
      [...container.querySelectorAll('.metric-chart .views-chart-legend')].map(
        ({ textContent }) => textContent,
      )

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(legendOf()).toHaveLength(1)
    expect(legendOf()[0]).toMatch(/Engaged views.*Views/)

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(legendOf()).toHaveLength(1)
    expect(legendOf()[0]).toMatch(/Engaged views.*Views/)
  })

  test('a saved choice of impressions and CTR, which the screen never draws shows engaged views alone', async () => {
    paidDetailApi({ chartChoice: ['impressions', 'ctr'] })
    const container = await render()

    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')
  })

  test('at a 375px viewport a press shows two charts', async () => {
    setViewport({ width: 375, height: 812 })
    paidDetailApi()
    const container = await render()

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
  })

  test('Revenue only shows the revenue chart alone, its label a pressed toggle', async () => {
    paidDetailApi(revenueOnlySaved)
    const container = await render()

    expect(headingsIn(container)).toEqual(['Estimated revenue'])
    expect(pressedIn(container, 'Estimated revenue')).toBe('true')
  })
})

/** The charts card heading's toggles, by name and `aria-pressed`, in order. */
function headingTogglesIn(container: HTMLElement): [string | null, string | null][] {
  return [
    ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
  ].map((button) => [button.textContent, button.getAttribute('aria-pressed')])
}

/** The charts card heading's toggle named `name`. */
function headingToggleNamed(container: HTMLElement, name: string): HTMLButtonElement {
  const toggle = [
    ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
  ].find(({ textContent }) => textContent === name)
  if (!toggle) throw new Error(`No heading toggle named ${name}`)
  return toggle
}

/** The charts card heading's toggles, by name and `aria-disabled`, in order. */
function headingTogglesDisabledIn(container: HTMLElement): [string | null, string | null][] {
  return [
    ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
  ].map((button) => [button.textContent, button.getAttribute('aria-disabled')])
}

function preferenceSavesOf(api: FakeApi): number {
  return api.requests.filter(
    ({ method, path }) => `${method} ${path}` === 'PUT /api/me/preferences',
  ).length
}

// stillstats#291: the detail screen's charts card repeats its cards' toggles in its heading, and
// shows the empty state for every chart turned off, as the summary's does.
describe("a video's detail screen's heading toggles and empty state (stillstats#291)", () => {
  test('the heading holds a toggle for each of its four charts, in the same state as its cards', async () => {
    paidDetailApi()
    const container = await render()

    expect(headingTogglesIn(container)).toEqual([
      ['Engaged views and views', 'true'],
      ['Watch hours', 'false'],
      ['Estimated revenue', 'false'],
      ['RPM', 'false'],
    ])

    const heading = [
      ...container.querySelectorAll<HTMLButtonElement>('.metric-charts .chart-toggles button'),
    ].find(({ textContent }) => textContent === 'Watch hours')
    if (!heading) throw new Error('No heading toggle named Watch hours')
    await click(heading)

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(pressedIn(container, 'Watch hours')).toBe('true')
  })

  test('the saved empty set shows the empty state, not engaged views', async () => {
    paidDetailApi({ chartChoice: [] })
    const container = await render()

    expect(headingsIn(container)).toEqual([])
    expect(container.querySelector('.metric-charts .charts-empty')?.textContent).toBe(
      'Choose a card to show its chart',
    )
    expect(container.querySelector('.metric-charts-axis')).toBeNull()
    expect(pressedIn(container, 'Engaged views')).toBe('false')
  })

  // stillstats#342: a press changes only its own chart in the choice the summary shares.
  test('a press on the only chart shown, and one that turns a chart on, keep the charts only the summary draws, and the summary then shows them', async () => {
    const api = paidDetailApi({ chartChoice: ['engagedViews', 'impressions', 'ctr'] })
    const container = await render()
    expect(headingsIn(container)).toEqual(['Engaged views and views'])

    await press(container, 'Engaged views')

    expect(lastSaveOf(api)).toEqual({
      chartChoice: ['impressions', 'ctr'],
    })
    expect(rendered?.address()).toBe('videos/video-1?card=impressions,ctr')
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(container.querySelector('.metric-charts .charts-empty')).toBeNull()

    await press(container, 'Watch hours')

    expect(lastSaveOf(api)).toMatchObject({ chartChoice: ['watchTime', 'impressions', 'ctr'] })
    expect(rendered?.address()).toBe('videos/video-1?card=watchTime,impressions,ctr')
    expect(pressedIn(container, 'Engaged views')).toBe('false')
    await press(container, 'Watch hours')
    await press(container, 'Engaged views')

    const back = [...container.querySelectorAll('a')].find(
      ({ textContent }) => textContent === 'Back to videos',
    )
    if (!back) throw new Error('No link back to the videos')
    await click(back)

    expect(headingsIn(container)).toEqual(['Impressions', 'Impressions click-through rate'])
  })

  // stillstats#351: the default shown in place of a choice this screen cannot draw is pressed and
  // unavailable, and a press on it changes nothing.
  test('with only impressions and CTR saved, the engaged views label and heading toggle are pressed and disabled, and a press on either changes nothing', async () => {
    const api = paidDetailApi({ chartChoice: ['impressions', 'ctr'] })
    const container = await render()

    expect(pressedIn(container, 'Engaged views')).toBe('true')
    expect(disabledIn(container, 'Engaged views')).toBe('true')
    expect(headingTogglesIn(container)).toEqual([
      ['Engaged views and views', 'true'],
      ['Watch hours', 'false'],
      ['Estimated revenue', 'false'],
      ['RPM', 'false'],
    ])
    expect(headingTogglesDisabledIn(container)).toEqual([
      ['Engaged views and views', 'true'],
      ['Watch hours', null],
      ['Estimated revenue', null],
      ['RPM', null],
    ])
    expect(disabledIn(container, 'Watch hours')).toBeNull()
    expect(disabledIn(container, 'Estimated revenue')).toBeNull()
    expect(disabledIn(container, 'RPM')).toBeNull()

    await press(container, 'Engaged views')
    await click(headingToggleNamed(container, 'Engaged views and views'))

    expect(preferenceSavesOf(api)).toBe(0)
    expect(rendered?.address()).toBe('videos/video-1')
    expect(vi.mocked(track)).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'chart_toggled' }),
    )
    expect(headingsIn(container)).toEqual(['Engaged views and views'])
    expect(pressedIn(container, 'Engaged views')).toBe('true')
  })

  test('with only impressions and CTR saved, a press on watch hours shows it alone, saves it beside them, and engaged views toggles again', async () => {
    const api = paidDetailApi({ chartChoice: ['impressions', 'ctr'] })
    const container = await render()
    expect(disabledIn(container, 'Engaged views')).toBe('true')

    await press(container, 'Watch hours')

    expect(headingsIn(container)).toEqual(['Watch hours'])
    expect(lastSaveOf(api)).toEqual({
      chartChoice: ['watchTime', 'impressions', 'ctr'],
    })
    expect(rendered?.address()).toBe('videos/video-1?card=watchTime,impressions,ctr')
    expect(pressedIn(container, 'Engaged views')).toBe('false')
    expect(disabledIn(container, 'Engaged views')).toBeNull()
    expect(
      headingToggleNamed(container, 'Engaged views and views').getAttribute('aria-pressed'),
    ).toBe('false')
    expect(
      headingToggleNamed(container, 'Engaged views and views').getAttribute('aria-disabled'),
    ).toBeNull()

    await press(container, 'Engaged views')

    expect(headingsIn(container)).toEqual(['Engaged views and views', 'Watch hours'])
    expect(vi.mocked(track)).toHaveBeenLastCalledWith({
      name: 'chart_toggled',
      metric: 'engagedViews',
      on: true,
    })
  })
})

/** The numbers table's columns, left to right, the revenue sources' heading read as theirs. */
function tableColumnsIn(container: HTMLElement): string[] {
  const nameOf = (heading: Element) =>
    ((heading.querySelector('button.sortable-heading') ?? heading).textContent ?? '').replace(
      /[↑↓]/g,
      '',
    )
  const [first, second] = container.querySelectorAll('.numbers-table thead tr')
  const sources = [...(second?.querySelectorAll('th') ?? [])].map(nameOf)
  return [...(first?.querySelectorAll('th') ?? [])].flatMap((heading) =>
    heading.getAttribute('scope') === 'colgroup' ? sources : [nameOf(heading)],
  )
}

// stillstats#397: the detail screen's numbers table follows its own cards, whose engaged views
// card carries the views, so views sits right after engaged views.
describe("a video's detail screen's numbers table follows its cards (stillstats#397)", () => {
  test('the columns run the date, engaged views, views, watch hours, revenue and RPM, the revenue sources right after RPM', async () => {
    // The last heading reads "Other" and holds its note in a toggletip (stillstats#383,
    // stillstats#413), which heading-notes.test.ts tests.
    paidDetailApi({ revenueSources: true })

    expect(tableColumnsIn(await render())).toEqual([
      'Date',
      'Engaged views',
      'Views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
      'Ads',
      'YouTube Premium',
      'Other',
    ])
  })
})

// stillstats#366: a card or a note that lands above the charts with no place held moves them down.
// happy-dom lays nothing out, so this counts what sits above the charts, not its height.
describe("a video's detail placeholder holds the place of all that lands above the charts (stillstats#366)", () => {
  /** The cards, and the rows from the first card to the charts: the cards, a note, the figures. */
  function aboveChartsIn(sections: Element | null) {
    const rows = [...(sections?.children ?? [])]
    const cards = rows.findIndex((row) => row.classList.contains('cards'))
    const charts = rows.findIndex((row) => row.classList.contains('metric-charts'))
    if (cards === -1 || charts === -1) throw new Error('No cards or no charts in the sections')
    return { cards: rows[cards]?.childElementCount, rows: charts - cards }
  }

  test('on a paid channel with revenue, it holds the cards and the rows that land over the charts, the currency note among them', async () => {
    const api = paidDetailApi()
    api.entitlements = {
      ...api.entitlements,
      channels: api.entitlements.channels.map((channel) => ({ ...channel, tier: 'paid' })),
    }
    const reads = [
      api.hold('GET /api/channels/c-1/videos/video-1'),
      api.hold('GET /api/channels/c-1/videos/video-1'),
    ]
    const container = await render()
    const held = aboveChartsIn(container.querySelector('.placeholders'))

    await act(async () => {
      for (const read of reads) read.release()
    })
    await settle()

    expect(held).toEqual(aboveChartsIn(container.querySelector('.video-detail-sections')))
  })
})
