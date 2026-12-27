// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API and drive it by its controls. What
// happy-dom cannot show, and what checks it instead, is at the top of `app-test-kit.ts`.

import { appliedCopyOf, type Preferences, type VideoListAnswer } from '@creator-analytics/api-types'
import { act } from 'react'
import { describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  accessibleNameOf,
  alertOf,
  applyLayout,
  avatarIn,
  buttonLabelled,
  buttonNamed,
  buttonsNamed,
  cardPlace,
  chartLabels,
  choose,
  click,
  clickLeftToTheBrowser,
  comboboxesNamed,
  defaultNumbersTo,
  entitlementsOf,
  getMoreViewsLabel,
  groupNamed,
  headingNamed,
  holdBoth,
  inDocumentOrder,
  linkNamed,
  menuItemNamed,
  notifications,
  openMenuFrom,
  pointer,
  press,
  render,
  rowOf,
  savePreferences,
  selectNamed,
  setAppHooks,
  subscribedToOneBlock,
  summaryUploadLinkIn,
  switchNamed,
  toastText,
} from './app-test-kit.ts'
import { sliderTextOf } from './chart-slider.ts'
import { formatLabel } from './controls-bar.ts'
import {
  dateRangeTriggerIn,
  type FakeApi,
  fakeChannel,
  fakeVideo,
  installFakeApi,
  settle,
} from './fake-api.ts'
import { launchChartText } from './launch-chart.ts'
import { everythingSaved, layoutSavedOf, revenueOnlySaved } from './layout-seeds.ts'
import { failedSaveNotice, toastCloseLabel } from './preferences.ts'
import { revenueText } from './revenue.ts'
import { currencySavedNotice, preferencesResetNotice } from './settings.ts'
import { toastSeconds } from './toast.ts'
import { trafficSourceLabel } from './traffic-sources.ts'
import { minImpressionsLabel } from './video-list.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
// A video's screen with a retention curve loads the video player as it opens, so the fake player
// stands in for the one module that talks to YouTube, and no test here asks YouTube for anything.
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

setAppHooks()

/** The toast's close button, found by its name. */
function toastClose(): HTMLButtonElement {
  const region = notifications()
  if (!region) throw new Error('No notifications on view')
  return buttonLabelled(region, toastCloseLabel)
}

function toastCount(): number {
  return notifications()?.querySelectorAll('[role="status"]').length ?? 0
}

/** Renders the list and fails a switch of its Views column there, which shows the notice. */
async function failedOnTheList() {
  const api = installFakeApi()
  const shown = await render()
  api.failNext(savePreferences)
  await click(switchNamed(shown.container, 'Views'))
  expect(toastText()).toBe(failedSaveNotice)
  return { api, ...shown }
}

/** Renders Settings and fails a change of the currency there, which shows the notice. */
async function failedOnSettings() {
  const api = installFakeApi()
  const shown = await render('settings')
  api.failNext(savePreferences)
  await choose(shown.container, 'Currency', 'EUR')
  expect(toastText()).toBe(failedSaveNotice)
  return { api, ...shown }
}

describe('the channel screen', () => {
  test('names the channel in a visually hidden h1', async () => {
    installFakeApi()
    const { container } = await render()

    expect(container.querySelector('h1.visually-hidden')?.textContent).toBe('Nick Vogel')
  })

  test('shows the list, read with the default preferences, when the first preferences read fails', async () => {
    const api = installFakeApi({ pageSize: 50 })
    api.failNext('GET /api/me/preferences')
    const { container } = await render()

    expect(linkNamed(container, 'A video')).toBeTruthy()
    const listReads = api.requests.filter(({ path }) => path.endsWith('/videos'))
    expect(listReads.at(-1)?.query.get('pageSize')).toBe('10')
  })

  test("writes the launch chart's zero in the browser language's digits, as its top", async () => {
    defaultNumbersTo('ar-EG')
    const api = installFakeApi()
    api.videos = [{ ...fakeVideo, engagedViewsByDay: [800, 120, 40] }]
    const { container } = await render('?window=first7')

    const [top, bottom, ...rest] = chartLabels(container, '.launch-chart')
    expect(rest).toEqual([])
    expect(top).not.toMatch(/[0-9]/)
    expect(bottom).toBe('٠')
  })

  test('"Get more views" is its own card after the main cards, with nothing of it inside a card, and a click sends studio_link_opened from the summary card, with no id, and leaves the click to the browser (stillstats#100, stillstats#123)', async () => {
    installFakeApi()
    const { container } = await render()
    const cards = [...container.querySelectorAll('.summary-grid .card')]
    const link = summaryUploadLinkIn(container)
    vi.mocked(track).mockClear()

    expect(cards.map((card) => card.querySelector('dt')?.textContent)).toEqual([
      'Engaged views',
      'Watch hours',
      'Estimated revenue',
      'Views',
      'Subscribers gained',
      'Average view duration',
      'Average viewed',
      'Impressions',
      'Impressions click-through rate',
      'Subscribers',
    ])
    expect(cards.filter((card) => card.contains(link))).toEqual([])
    expect(inDocumentOrder([...cards, link])).toBe(true)
    expect({
      text: link.textContent,
      href: link.getAttribute('href'),
      target: link.getAttribute('target'),
      name: accessibleNameOf(link, true),
    }).toEqual({
      text: 'Get more views',
      href: 'https://www.youtube.com/upload',
      target: '_blank',
      name: getMoreViewsLabel,
    })

    const leftToTheBrowser = await clickLeftToTheBrowser(link)

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'studio_link_opened', target: 'upload', place: 'summary_card', view: 'everything' }],
    ])
    expect(leftToTheBrowser).toBe(true)
  })
})

describe('the summary placeholder holds the place of "Get more views" (stillstats#123)', () => {
  test.for([
    ['everything', 10],
    ['revenue', 1],
  ] as const)(
    'in the view %s, while the summary is read, it holds %i card places and then one short card place, which the landed summary fills in the same order',
    async ([view, count]) => {
      const api = installFakeApi(layoutSavedOf(view))
      api.summaryDays = api.days
      const summary = holdBoth(api, 'GET /api/channels/c-1/summary')
      const { container } = await render()
      const placeholders = container.querySelector('.placeholders')
      const cardPlaces = [...(placeholders?.querySelectorAll(cardPlace) ?? [])]
      const shortCardPlaces = [...(placeholders?.querySelectorAll('.placeholder-short-card') ?? [])]

      expect([cardPlaces.length, shortCardPlaces.length]).toEqual([count, 1])
      expect(inDocumentOrder([...cardPlaces, ...shortCardPlaces])).toBe(true)

      await act(async () => summary.release())
      await settle()
      expect(container.querySelectorAll('.summary-grid .card')).toHaveLength(count)
      expect(
        inDocumentOrder([
          ...container.querySelectorAll('.summary-grid .card'),
          summaryUploadLinkIn(container),
        ]),
      ).toBe(true)
    },
  )
})

/**
 * The heading of the launch chart's card on view, or null with none: the card is the library
 * tooltip's body, and a hidden tooltip is no card.
 */
function launchCardDay(container: HTMLElement): string | null {
  return (
    container.querySelector('.launch-chart .ts-chart-tooltip:not([hidden]) .chart-hover-title')
      ?.textContent ?? null
  )
}

/** The text of the launch chart's own live region: the library's tooltip carries one too. */
function launchLiveRegion(container: HTMLElement): string {
  return (
    container.querySelector('.launch-chart p.visually-hidden[aria-live="polite"]')?.textContent ??
    ''
  )
}

/** The titles of the marked list rows. */
function markedTitles(container: HTMLElement): string[] {
  return [...container.querySelectorAll('tr.video-list-row-marked')].map(
    (row) => row.querySelector('a')?.textContent ?? '',
  )
}

// The line colours are launch-plot.test.ts's; one test here reads the library's svg for which line
// takes the accent, and the rest read the list's marked rows and the plot's value text at each step.
// happy-dom lays nothing out, so the library resolves no point under a pointer; the browser walk
// shows a pointer selecting the nearest line and day in Chrome, and emptying a key step's live
// region (creator-analytics#343).
describe('the launch chart and its legend, the list', () => {
  const videoA = { ...fakeVideo, id: 'video-a', title: 'Video A', engagedViewsByDay: [10, 20, 30] }
  const videoB = { ...fakeVideo, id: 'video-b', title: 'Video B', engagedViewsByDay: [90, 5, 60] }

  test('name one video at every step from a key selection to a row hover and the pointer leaving the row', async () => {
    const api = installFakeApi()
    api.videos = [videoA, videoB]
    const { container } = await render('?window=first7')
    const plot = container.querySelector<HTMLElement>('.launch-chart [role="slider"]')
    if (!plot) throw new Error('No launch chart plot')
    const shown = () => ({
      marked: markedTitles(container),
      valueText: plot.getAttribute('aria-valuetext'),
      day: launchCardDay(container),
    })

    // ArrowDown with no selection selects line A, which marks row A.
    await act(async () => plot.focus())
    await act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(shown()).toEqual({ marked: ['Video A'], valueText: 'Video A', day: 'Day 1' })

    // A hover on row B replaces the chart's selection: row B is marked, with no card.
    await pointer(rowOf(container, 'Video B'), 'pointerover')
    expect(shown()).toEqual({ marked: ['Video B'], valueText: sliderTextOf(null), day: null })

    // Leaving row B clears the mark.
    await pointer(rowOf(container, 'Video B'), 'pointerout', document.body)
    expect(shown()).toEqual({ marked: [], valueText: sliderTextOf(null), day: null })
  })

  /**
   * Renders videos A and B under the first 7 days and returns the launch chart's plot, with what a
   * creator sees of the mark: the marked rows, the plot's value text and the card's heading. The
   * start address defaults to the first 7 days.
   */
  async function renderLaunchChart(start = '?window=first7') {
    const api = installFakeApi()
    api.videos = [videoA, videoB]
    const { container } = await render(start)
    const plot = container.querySelector<HTMLElement>('.launch-chart [role="slider"]')
    if (!plot) throw new Error('No launch chart plot')
    const press = async (key: string) => {
      await act(async () => {
        plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
    }
    const shown = () => ({
      marked: markedTitles(container),
      valueText: plot.getAttribute('aria-valuetext'),
      day: launchCardDay(container),
    })
    return { container, plot, press, shown }
  }

  test('keep a key selection made while the pointer rests on a row when the pointer leaves that row', async () => {
    const { container, plot, press, shown } = await renderLaunchChart()

    await pointer(rowOf(container, 'Video B'), 'pointerover')
    await act(async () => plot.focus())
    await press('ArrowDown')
    await press('ArrowRight')
    const selected = { marked: ['Video A'], valueText: 'Video A', day: 'Day 2' }
    expect(shown()).toEqual(selected)

    await pointer(rowOf(container, 'Video B'), 'pointerout', document.body)
    expect(shown()).toEqual(selected)
  })

  test('clear the mark of a key selection a mode change by Back drops, once the pointer leaves the row it rests on', async () => {
    const { container, plot, press, shown } = await renderLaunchChart('?window=first7&chart=daily')
    await click(buttonNamed(container, 'Running total'))

    await pointer(rowOf(container, 'Video B'), 'pointerover')
    await act(async () => plot.focus())
    await press('ArrowDown')
    expect(shown()).toEqual({ marked: ['Video A'], valueText: 'Video A', day: 'Day 1' })

    await act(async () => window.history.back())
    await settle()
    expect(container.querySelector('.launch-chart button[aria-pressed="true"]')?.textContent).toBe(
      'Daily',
    )
    expect(document.activeElement).toBe(plot)
    const halfState = shown()

    await pointer(rowOf(container, 'Video B'), 'pointerout', document.body)
    await press('Escape')
    expect({ halfState, after: shown() }).toEqual({
      halfState,
      after: { marked: [], valueText: sliderTextOf(null), day: null },
    })
  })

  test("keep a hovered row's mark when focus leaves the plot", async () => {
    const { container, plot, shown } = await renderLaunchChart()

    await pointer(rowOf(container, 'Video B'), 'pointerover')
    await act(async () => plot.focus())
    const hovered = { marked: ['Video B'], valueText: sliderTextOf(null), day: null }
    expect(shown()).toEqual(hovered)

    await act(async () => plot.blur())
    expect(shown()).toEqual(hovered)
  })

  type LaunchChart = Awaited<ReturnType<typeof renderLaunchChart>>
  test.for([
    ['Escape', ({ press }: LaunchChart) => press('Escape')],
    [
      'the pointer leaving the plot',
      // The browser's own pointerleave, which a browser sends the plot itself.
      ({ plot }: LaunchChart) => pointer(plot, 'pointerleave'),
    ],
  ] as const)('clear a selection the chart made on %s', async ([, end]) => {
    const chart = await renderLaunchChart()
    const { plot, press, shown } = chart

    await act(async () => plot.focus())
    await press('ArrowDown')
    expect(shown()).toEqual({ marked: ['Video A'], valueText: 'Video A', day: 'Day 1' })

    await end(chart)
    expect(shown()).toEqual({ marked: [], valueText: sliderTextOf(null), day: null })
  })

  test("empty the live region when a row hover replaces the chart's key selection", async () => {
    const { container, plot, press } = await renderLaunchChart()
    const liveRegion = () => launchLiveRegion(container)

    await act(async () => plot.focus())
    await press('ArrowDown')
    expect(liveRegion()).toBe('Day 1, Engaged views 10')

    await pointer(rowOf(container, 'Video B'), 'pointerover')
    expect(liveRegion()).toBe('')

    await pointer(rowOf(container, 'Video B'), 'pointerout', document.body)
    expect(liveRegion()).toBe('')

    // A key step from no selection selects line A at day 1 again, and announces it.
    await press('ArrowDown')
    expect(liveRegion()).toBe('Day 1, Engaged views 10')
  })

  const unprocessed = { ...fakeVideo, id: 'video-u', title: 'Video U', engagedViewsByDay: [] }

  /** The color position of the swatch in the list row titled `title`, or null with no swatch. */
  const swatchOf = (container: HTMLElement, title: string) =>
    rowOf(container, title)
      .querySelector('svg.launch-swatch')
      ?.getAttribute('data-launch-position') ?? null

  /**
   * Each launch chart line that takes the accent, as the library draws it: its stroke and whether
   * it draws last, over the others.
   */
  const accentedLines = (container: HTMLElement) => {
    const paths = [...container.querySelectorAll('.launch-chart .ts-chart__line path')]
    return paths
      .filter((path) => path.getAttribute('stroke-width') === '2.5')
      .map((path) => ({ stroke: path.getAttribute('stroke'), last: path === paths.at(-1) }))
  }

  test("accent the line of a hovered row, then of the chart's selection, in the row's swatch colour, heavier and over the others", async () => {
    const { container, plot, press } = await renderLaunchChart()
    const accentOf = (title: string) => [
      { stroke: `var(--launch-line-${swatchOf(container, title)})`, last: true },
    ]

    await pointer(rowOf(container, 'Video B'), 'pointerover')
    expect(accentedLines(container)).toEqual(accentOf('Video B'))

    await pointer(rowOf(container, 'Video B'), 'pointerout', document.body)
    expect(accentedLines(container)).toEqual([])

    await act(async () => plot.focus())
    await press('ArrowDown')
    expect(accentedLines(container)).toEqual(accentOf('Video A'))
  })

  test("give each drawn row a swatch in its line's color, and none to a row with no processed day", async () => {
    const api = installFakeApi()
    api.videos = [videoA, unprocessed, videoB]
    const { container } = await render('?window=first28')

    expect(swatchOf(container, 'Video A')).toBe('1')
    expect(swatchOf(container, 'Video U')).toBeNull()
    expect(swatchOf(container, 'Video B')).toBe('2')
  })

  test('with 25 rows and only row 11 processed, draw its one line in color position 1, give its row the only swatch, and show no empty sentence', async () => {
    const api = installFakeApi()
    const titleOf = (index: number) => `Video ${index + 1}`
    api.videos = Array.from({ length: 25 }, (_, index) => ({
      ...fakeVideo,
      id: `video-${index + 1}`,
      title: titleOf(index),
      ...(index === 10 ? { engagedViewsByDay: [12, 30, 8] } : {}),
    }))
    const { container } = await render('?window=first28')

    const lines = [...container.querySelectorAll('.launch-chart .ts-chart__line path')]
    expect(lines.map((path) => path.getAttribute('stroke'))).toEqual(['var(--launch-line-1)'])
    expect(api.videos.map((_, index) => swatchOf(container, titleOf(index)))).toEqual(
      api.videos.map((_, index) => (index === 10 ? '1' : null)),
    )
    expect(container.querySelector('.launch-chart')?.textContent).not.toContain(
      launchChartText.empty,
    )
  })

  const videoC = {
    ...fakeVideo,
    id: 'video-c',
    title: 'Video C',
    engagedViewsByDay: [40],
    partial: { days: 1, of: 7 },
  }

  // happy-dom evaluates no stylesheet, so the selected row's bold is seen here as its class; Nick's
  // browser walk sees the weight, and the card's size at 375 pixels wide.
  test("list every drawn video in the card at the selected day, most first, each with its row's swatch and the selected row bold, while the value text and the live region read the selected video only", async () => {
    const api = installFakeApi()
    api.videos = [videoA, videoB, videoC]
    const { container } = await render('?window=first7')
    const plot = container.querySelector<HTMLElement>('.launch-chart [role="slider"]')
    if (!plot) throw new Error('No launch chart plot')
    const press = async (key: string) => {
      await act(async () => {
        plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
    }
    const cardRows = () =>
      [
        ...container.querySelectorAll(
          '.launch-chart .ts-chart-tooltip:not([hidden]) .chart-hover-card li',
        ),
      ].map((item) => ({
        title: item.querySelector('.launch-card-title')?.textContent,
        value: item.querySelector('.chart-hover-value')?.textContent,
        swatch: item.querySelector('svg.launch-swatch')?.getAttribute('data-launch-position'),
        selected: item.classList.contains('launch-card-row-selected'),
      }))
    const liveRegion = () => launchLiveRegion(container)

    await act(async () => plot.focus())
    await press('ArrowDown')
    await press('ArrowRight')

    expect(launchCardDay(container)).toBe('Day 2')
    expect(cardRows()).toEqual([
      { title: 'Video A', value: '20', swatch: swatchOf(container, 'Video A'), selected: true },
      { title: 'Video B', value: '5', swatch: swatchOf(container, 'Video B'), selected: false },
      {
        title: 'Video C',
        value: 'No data',
        swatch: swatchOf(container, 'Video C'),
        selected: false,
      },
    ])
    expect(cardRows().map(({ swatch }) => swatch)).toEqual(['1', '2', '3'])
    expect(plot.getAttribute('aria-valuetext')).toBe('Video A')
    expect(liveRegion()).toBe('Day 2, Engaged views 20')

    await press('ArrowDown')

    expect(cardRows().map(({ title, selected }) => [title, selected])).toEqual([
      ['Video A', false],
      ['Video B', true],
      ['Video C', false],
    ])
    expect(plot.getAttribute('aria-valuetext')).toBe('Video B')
    expect(liveRegion()).toBe('Day 2, Engaged views 5')
  })

  test.for(['last28', 'lifetime', 'first1'])(
    'give no row a swatch under %s, where no launch chart draws',
    async (window) => {
      const api = installFakeApi()
      api.videos = [videoA, videoB]
      const { container } = await render(`?window=${window}`)

      expect(rowOf(container, 'Video A')).toBeTruthy()
      expect(container.querySelector('.video-list svg.launch-swatch')).toBeNull()
    },
  )
})

describe("the list's revenue, as its answer says it, with the Revenue column on", () => {
  const notesOf = (container: HTMLElement) =>
    [...container.querySelectorAll('p.note')].map(({ textContent }) => textContent)
  const sourcesButtonOf = (container: HTMLElement) =>
    container.querySelector('.revenue-sources-button')
  /** The fake API, for a channel with revenue consent, whose list answers `revenue`. */
  function consentedApi(revenue: VideoListAnswer['revenue']) {
    const api = installFakeApi()
    api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
    api.listRevenue = revenue
    return api
  }
  /** The text of the first row's cell under the Revenue heading. */
  function revenueCellOf(container: HTMLElement): string | null | undefined {
    const headings = [...container.querySelectorAll('thead th')]
    const column = headings.findIndex(({ textContent }) => textContent?.startsWith('Revenue'))
    if (column === -1) throw new Error('No Revenue heading')
    return container.querySelector('tbody tr')?.children[column]?.textContent
  }

  test('for a channel outside the YouTube Partner Program, says so and offers no revenue sources', async () => {
    consentedApi({ refusal: 'not_monetized' })
    const { container } = await render()

    expect(notesOf(container)).toContain(revenueText.notMonetized)
    expect(sourcesButtonOf(container)).toBeNull()
  })

  test('for a channel Google answered no revenue row for, says YouTube reports no revenue and leaves the Revenue cells empty', async () => {
    const api = consentedApi({ currency: 'USD', reported: false })
    api.videos = [{ ...fakeVideo, estimatedRevenue: 0 }]
    const { container } = await render()

    expect(notesOf(container)).toContain(revenueText.noRevenue)
    expect(revenueCellOf(container)).toBe('')
  })

  test("for a channel Google answered revenue for, shows each row's revenue in the list's currency and no revenue note", async () => {
    const api = consentedApi({ currency: 'USD', reported: true })
    api.videos = [{ ...fakeVideo, estimatedRevenue: 12.5 }]
    const { container } = await render()

    expect(revenueCellOf(container)).toBe('$12.50')
    expect(notesOf(container)).not.toContain(revenueText.notMonetized)
    expect(notesOf(container)).not.toContain(revenueText.noRevenue)
    expect(sourcesButtonOf(container)).not.toBeNull()
  })
})

describe('the RPM column of the video list', () => {
  /** The fake API for a channel with revenue consent, its Revenue column off, earning $6. */
  function earningApi() {
    const api = installFakeApi({ revenueColumn: false })
    api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
    api.listRevenue = { currency: 'USD', reported: true }
    api.videos = [{ ...fakeVideo, engagedViews: 1200, estimatedRevenue: 6 }]
    return api
  }
  /** The list's headings, without their sort marks. */
  const headingsOf = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-list thead th')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    )
  /** The text of the first row's cell under the RPM heading. */
  function rpmCellOf(container: HTMLElement): string | null | undefined {
    const column = headingsOf(container).indexOf('RPM')
    if (column === -1) throw new Error('No RPM heading')
    return container.querySelector('.video-list tbody tr')?.children[column]?.textContent
  }
  const lastListSort = (api: FakeApi) =>
    api.requests
      .filter(({ path }) => path.endsWith('/videos'))
      .at(-1)
      ?.query.get('sort')

  test('turning Revenue on shows RPM after it, with each row its RPM, and turning it off hides both', async () => {
    earningApi()
    const { container } = await render()
    expect(headingsOf(container)).not.toContain('RPM')

    await click(switchNamed(container, 'Revenue'))

    const headings = headingsOf(container)
    expect(headings.indexOf('RPM')).toBe(headings.indexOf('Revenue') + 1)
    expect(rpmCellOf(container)).toBe('$5.00')

    await click(switchNamed(container, 'Revenue'))

    expect(headingsOf(container)).not.toContain('Revenue')
    expect(headingsOf(container)).not.toContain('RPM')
  })

  test('the RPM heading sorts the list by RPM, highest first and then lowest first, and says so', async () => {
    const api = earningApi()
    const { container, address } = await render()
    await click(switchNamed(container, 'Revenue'))

    await click(headingNamed(container, 'RPM'))

    expect(address()).toBe('?sort=-rpm')
    expect(lastListSort(api)).toBe('-rpm')
    expect(headingNamed(container, 'RPM').closest('th')?.getAttribute('aria-sort')).toBe(
      'descending',
    )

    await click(headingNamed(container, 'RPM'))

    expect(address()).toBe('?sort=rpm')
    expect(lastListSort(api)).toBe('rpm')
    expect(headingNamed(container, 'RPM').closest('th')?.getAttribute('aria-sort')).toBe(
      'ascending',
    )
  })

  test('turning Revenue off while the list is sorted by RPM sorts it newest first from the first page', async () => {
    const api = earningApi()
    const { container, address } = await render()
    await click(switchNamed(container, 'Revenue'))
    await click(headingNamed(container, 'RPM'))
    expect(address()).toBe('?sort=-rpm')

    await click(switchNamed(container, 'Revenue'))

    expect(address()).toBe('')
    expect(lastListSort(api)).toBe('-publishedAt')
  })
})

/** The names of the switches in the video list's "Columns" group. */
function columnSwitchesIn(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('.column-switches label')].map((each) => each.textContent)
}

describe('the column switches in a layout with two of their cards and no engaged views card (stillstats#157)', () => {
  const { from: _from, ...revenueOnly } = appliedCopyOf('revenue_only')
  const viewsAndWatchHours: Preferences = {
    layout: {
      ...revenueOnly,
      cards: [
        { type: 'views', width: 6 },
        { type: 'watchTime', width: 6 },
      ],
    },
  }
  const wideOnly = ':not(.video-list-narrow-only)'
  /** The headings a wide screen shows, without their sort marks. */
  const wideHeadingsIn = (container: HTMLElement) =>
    [...container.querySelectorAll(`.video-list thead th${wideOnly}`)].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    )

  test('each is on until it is pressed, and a press saves it and takes its column away, down to Video and Published', async () => {
    const api = installFakeApi(viewsAndWatchHours)
    const { container } = await render()

    expect(columnSwitchesIn(container)).toEqual(['Views', 'Watch hours'])
    expect(wideHeadingsIn(container)).toEqual(['Video', 'Published', 'Views', 'Watch hours'])

    await click(switchNamed(container, 'Watch hours'))
    expect(wideHeadingsIn(container)).toEqual(['Video', 'Published', 'Views'])

    await click(switchNamed(container, 'Views'))
    expect(wideHeadingsIn(container)).toEqual(['Video', 'Published'])
    expect(columnSwitchesIn(container)).toEqual(['Views', 'Watch hours'])
    expect(api.preferences).toMatchObject({ viewsColumn: false, watchTimeColumn: false })
  })

  test('with both off, the row of a video awaiting processing has as many cells as the headings at either width, its text under the views a narrow screen shows', async () => {
    const api = installFakeApi({
      ...viewsAndWatchHours,
      viewsColumn: false,
      watchTimeColumn: false,
    })
    api.videos = [{ ...fakeVideo, awaitingProcessing: true }]
    const { container } = await render()
    const cells = [...container.querySelectorAll('.video-list-rows tbody tr > *')]

    expect(cells.filter((cell) => cell.matches(wideOnly))).toHaveLength(2)
    expect(cells).toHaveLength(3)
    expect(cells[2]?.textContent).toContain('YouTube has not processed this video yet')
  })
})

describe('the video list in Revenue only (stillstats#103)', () => {
  /**
   * The fake API for a paid channel with revenue consent, its list answering $6 of revenue and the
   * history, with the preferences `saved` over the view Revenue only.
   */
  function revenueOnlyListApi(saved: Preferences = {}): FakeApi {
    const api = installFakeApi({ ...revenueOnlySaved, ...saved })
    api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
    api.entitlements = entitlementsOf(subscribedToOneBlock, {
      channelId: fakeChannel.id,
      tier: 'paid',
      canManage: true,
    })
    api.listRevenue = { currency: 'USD', reported: true }
    api.listHistory = { firstDay: '2026-10-03', newestDay: '2026-10-04' }
    api.videos = [
      {
        ...fakeVideo,
        engagedViews: 1200,
        impressions: 5000,
        ctr: 0.04,
        estimatedRevenue: 6,
        estimatedAdRevenue: 4,
        estimatedRedPartnerRevenue: 1,
      },
    ]
    return api
  }
  /** The list's headings, without their sort marks. */
  const headingsOf = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-list thead th')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    )
  const listRequestsOf = (api: FakeApi) =>
    api.requests.filter(({ path }) => path.endsWith('/videos')).map(({ query }) => query)
  const notesOf = (container: HTMLElement) =>
    [...container.querySelectorAll('.video-list p.note')].map(({ textContent }) => textContent)

  test('the list shows Video, Published and Revenue, and the sources once shown, with no Columns group, traffic source or minimum impressions, and the other controls stay', async () => {
    revenueOnlyListApi()
    const { container } = await render()

    expect(headingsOf(container)).toEqual(['Video', 'Published', 'Revenue'])
    expect(container.querySelector('.column-switches')).toBeNull()
    expect(comboboxesNamed(container, trafficSourceLabel)).toEqual([])
    expect(container.textContent).not.toContain(minImpressionsLabel)
    expect(selectNamed(container, 'Videos per page')).not.toBeNull()
    expect(switchNamed(container, 'Show unlisted and private')).not.toBeNull()
    expect(dateRangeTriggerIn(container)).not.toBeNull()
    expect(groupNamed(container, 'radiogroup', formatLabel)).not.toBeNull()

    await click(buttonNamed(container, 'Show revenue sources'))

    // The last heading, on other sources, reads "Other" and holds its note in a toggletip
    // (stillstats#383), which heading-notes.test.ts holds.
    const headings = headingsOf(container)
    expect(headings.slice(0, -1)).toEqual([
      'Video',
      'Published',
      'Revenue',
      'Revenue sources',
      'Ads',
      'YouTube Premium',
    ])
    expect(headings).toHaveLength(7)
  })

  test('opened at an address with a traffic source, a minimum and a views sort, every list request leaves both filters out and sorts newest first', async () => {
    const api = revenueOnlyListApi()
    const { address } = await render('?trafficSource=YT_SEARCH&minImpressions=500&sort=-views')

    const requests = listRequestsOf(api)
    expect(requests.length).toBeGreaterThan(0)
    for (const query of requests) {
      expect(query.has('trafficSource')).toBe(false)
      expect(query.has('minImpressions')).toBe(false)
      expect(query.get('sort')).toBe('-publishedAt')
    }
    expect(address()).toBe('')
  })

  test('the saved column switches stay as they are, and Everything applied from the layout dialog shows them again', async () => {
    const columns = { viewsColumn: true, watchTimeColumn: true, revenueColumn: false } as const
    const api = revenueOnlyListApi(columns)
    const { container } = await render()
    expect(headingsOf(container)).toEqual(['Video', 'Published', 'Revenue'])

    await applyLayout(container, 'Everything')

    const headings = headingsOf(container)
    expect(headings).toContain('Views')
    expect(headings).toContain('Watch hours')
    expect(headings).not.toContain('Revenue')
    expect(api.preferences).toEqual({ ...columns, ...everythingSaved, view: 'everything' })
  })

  test('without revenue consent, the list shows Video and Published, and no revenue note', async () => {
    const api = revenueOnlyListApi()
    api.channels = [fakeChannel]
    api.listRevenue = { refusal: 'consent_missing' }
    const { container } = await render()

    expect(headingsOf(container)).toEqual(['Video', 'Published'])
    expect(notesOf(container)).not.toContain(revenueText.notMonetized)
    expect(notesOf(container)).not.toContain(revenueText.noRevenue)
  })
})

describe("where a failed save's notice shows", () => {
  test('on the list, after a failed save made there', async () => {
    await failedOnTheList()

    expect(toastText()).toBe(failedSaveNotice)
  })

  test('on a video, after a failed save made there, which leaves the address without the change', async () => {
    const api = installFakeApi()
    const { container, address } = await render('videos/video-1')

    api.failNext(savePreferences)
    await click(buttonNamed(container, 'Running total'))

    expect(toastText()).toBe(failedSaveNotice)
    expect(address()).toBe('videos/video-1')
    expect(buttonNamed(container, 'Daily').getAttribute('aria-pressed')).toBe('true')
  })

  test('on Settings, after a failed save made there', async () => {
    await failedOnSettings()

    expect(toastText()).toBe(failedSaveNotice)
  })

  test('not over a consent screen, and again once it closes', async () => {
    const { container } = await failedOnSettings()

    await click(buttonNamed(container, 'Connect a channel'))
    expect(toastText()).toBeNull()

    await click(buttonNamed(container, 'Cancel'))
    expect(toastText()).toBe(failedSaveNotice)
  })

  test("in place of a success's toast, which a failure clears", async () => {
    const api = installFakeApi()
    const { container } = await render('settings')
    await choose(container, 'Currency', 'EUR')
    expect(toastText()).toBe(currencySavedNotice)

    api.failNext(savePreferences)
    await choose(container, 'Currency', 'GBP')

    expect(toastText()).toBe(failedSaveNotice)
    expect(toastCount()).toBe(1)

    await click(toastClose())
    expect(toastText()).toBeNull()
  })
})

describe("what clears a failed save's notice", () => {
  test('a route change from the address it shows on, for good, so a return to that address shows none', async () => {
    const { container, address } = await failedOnTheList()

    await click(linkNamed(container, 'A video'))
    expect(toastText()).toBeNull()

    await click(linkNamed(container, 'Back to videos'))
    expect(address()).toBe('')
    expect(toastText()).toBeNull()
  })

  test('its close button', async () => {
    await failedOnTheList()

    await click(toastClose())

    expect(toastText()).toBeNull()
  })

  test('its own wait, after the toast seconds', async () => {
    const api = installFakeApi()
    const { container } = await render()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.failNext(savePreferences)
    await click(switchNamed(container, 'Views'))

    await act(async () => vi.advanceTimersByTime(toastSeconds * 1000 - 1))
    expect(toastText()).toBe(failedSaveNotice)
    await act(async () => vi.advanceTimersByTime(1))
    expect(toastText()).toBeNull()
  })

  test('a later save of the change it lost that succeeds, as a retry does', async () => {
    const { container } = await failedOnTheList()

    await click(switchNamed(container, 'Views'))

    expect(toastText()).toBeNull()
  })

  test('"Reset preferences", whose own toast shows', async () => {
    const { container } = await failedOnSettings()

    await click(buttonNamed(container, 'Reset preferences'))

    expect(toastText()).toBe(preferencesResetNotice)
  })
})

describe('the toast', () => {
  /** The toast itself, Base UI's toast root in the notifications landmark. */
  function toastOnView(): HTMLElement {
    const toast = notifications()?.querySelector<HTMLElement>('[role="dialog"]')
    if (!toast) throw new Error('No toast on view')
    return toast
  }

  /** Runs the clock on by `ms`, and lets the renders it starts land. */
  async function wait(ms: number): Promise<void> {
    await act(async () => vi.advanceTimersByTime(ms))
  }

  /** Renders the list with a fake clock, and fails a switch there, which shows the notice. */
  async function failedWithAFakeClock(): Promise<void> {
    const api = installFakeApi()
    const { container } = await render()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    api.failNext(savePreferences)
    await click(switchNamed(container, 'Views'))
    expect(toastText()).toBe(failedSaveNotice)
  }

  test("a success's starts with a check mark a screen reader skips, before its message", async () => {
    installFakeApi()
    const { container } = await render('settings')

    await choose(container, 'Currency', 'EUR')

    const mark = toastOnView().querySelector('svg')
    expect(mark?.getAttribute('aria-hidden')).toBe('true')
    const status = toastOnView().querySelector('[role="status"]')
    expect(status?.textContent).toBe(currencySavedNotice)
    expect(
      mark && status && mark.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  test("a failed save's has no check mark", async () => {
    await failedOnTheList()

    expect(toastOnView().querySelector('[role="status"]')?.previousElementSibling).toBeNull()
    expect(toastOnView().querySelectorAll('svg')).toHaveLength(1)
    expect(toastClose().contains(toastOnView().querySelector('svg'))).toBe(true)
  })

  test('its close button is a button a screen reader reaches, named Close, with no pointer on the toast', async () => {
    await failedOnTheList()

    const close = toastClose()
    expect(close.tagName).toBe('BUTTON')
    expect(close.getAttribute('aria-label')).toBe(toastCloseLabel)
    expect(toastCloseLabel).toBe('Close')
    expect(close.closest('[aria-hidden="true"]')).toBeNull()
  })

  // From and to the body, which React manages no part of: React reads a pointer that comes from one
  // of its own elements by that element's `mouseout`, not by this `mouseover`.
  test('a pointer on it holds its wait, and once the pointer leaves the rest of the wait runs', async () => {
    await failedWithAFakeClock()

    await wait(4_000)
    await act(async () => {
      toastOnView().dispatchEvent(
        new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }),
      )
    })
    await wait(60_000)
    expect(toastText()).toBe(failedSaveNotice)

    await act(async () => {
      toastOnView().dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }),
      )
    })
    await wait(toastSeconds * 1000 - 4_000 - 1)
    expect(toastText()).toBe(failedSaveNotice)
    await wait(1)
    expect(toastText()).toBeNull()
  })

  test('a keyboard focus on its close button holds its wait', async () => {
    await failedWithAFakeClock()

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
      toastClose().focus()
    })
    await wait(60_000)

    expect(toastText()).toBe(failedSaveNotice)
  })
})

describe('the signed-out screen', () => {
  test('shows no notice of a failed save made before "Sign out"', async () => {
    const { container } = await failedOnSettings()

    await click(buttonNamed(container, 'Sign out'))

    expect(toastText()).toBeNull()
  })

  test('shows no notice of a failed save made before "Delete me"', async () => {
    const { container } = await failedOnSettings()

    await click(buttonNamed(container, 'Delete me'))

    expect(toastText()).toBeNull()
  })

  test('shows no alert of a failed "Sign out" once a second one succeeds', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext('POST /api/auth/sign-out')
    await click(buttonNamed(container, 'Sign out'))
    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'Error: The API answered 500',
    )

    await click(buttonNamed(container, 'Sign out'))

    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()
    expect(container.querySelector('p[role="alert"]')).toBeNull()
  })

  test('shows no alert of a failed "Delete me" once a second one succeeds', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext('DELETE /api/me')
    await click(buttonNamed(container, 'Delete me'))
    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'Error: The API answered 500',
    )

    await click(buttonNamed(container, 'Delete me'))

    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()
    expect(container.querySelector('p[role="alert"]')).toBeNull()
  })

  test.each([
    ['Reset preferences', 'DELETE /api/me/preferences'],
    ['Disconnect', `POST /api/channels/${fakeChannel.id}/disconnect`],
  ])('shows no alert of a "%s" that fails after "Sign out" succeeds', async (name, route) => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const held = api.hold(route)
    await click(buttonNamed(container, name))
    await click(buttonNamed(container, 'Sign out'))
    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()

    await act(async () => held.fail())
    await settle()

    expect(container.querySelector('p[role="alert"]')).toBeNull()
  })

  test.each([
    ['Reset preferences', 'DELETE /api/me/preferences'],
    ['Disconnect', `POST /api/channels/${fakeChannel.id}/disconnect`],
  ])('shows no alert of a "%s" that fails after "Delete me" succeeds', async (name, route) => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const held = api.hold(route)
    await click(buttonNamed(container, name))
    await click(buttonNamed(container, 'Delete me'))
    expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()

    await act(async () => held.fail())
    await settle()

    expect(alertOf(container)).toBeNull()
  })

  test.each([['GET /api/me/preferences'], ['GET /api/channels']])(
    'shows no alert of a signed-in read of %s that fails after "Sign out" succeeds',
    async (route) => {
      const api = installFakeApi()
      // StrictMode sends each read twice.
      const reads = [api.hold(route), api.hold(route)]
      const { container } = await render('settings')
      await click(buttonNamed(container, 'Sign out'))
      expect(buttonNamed(container, 'Sign in with Google')).toBeTruthy()

      await act(async () => {
        for (const read of reads) read.fail()
      })
      await settle()

      expect(alertOf(container)).toBeNull()
    },
  )
})

describe("an action's alert", () => {
  const disconnectRoute = `POST /api/channels/${fakeChannel.id}/disconnect`

  test.each([
    ['Reset preferences', 'DELETE /api/me/preferences'],
    ['Disconnect', disconnectRoute],
  ])('goes once a second "%s" succeeds', async (name, route) => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext(route)
    await click(buttonNamed(container, name))
    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'Error: The API answered 500',
    )

    await click(buttonNamed(container, name))

    expect(container.querySelector('p[role="alert"]')).toBeNull()
  })

  test('stays when another action succeeds', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext('DELETE /api/me/preferences')
    await click(buttonNamed(container, 'Reset preferences'))
    await click(buttonNamed(container, 'Disconnect'))

    expect(api.channels).toEqual([])
    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'Error: The API answered 500',
    )
  })

  test("keeps one channel's failed Disconnect alert when another channel disconnects", async () => {
    const api = installFakeApi()
    api.channels = [fakeChannel, { ...fakeChannel, id: 'channel-2', title: 'Second channel' }]
    const { container } = await render('settings')
    expect(buttonsNamed(container, 'Disconnect')).toHaveLength(2)

    api.failNext(`POST /api/channels/${fakeChannel.id}/disconnect`)
    await click(buttonsNamed(container, 'Disconnect')[0] as HTMLButtonElement)
    expect(alertOf(container)).toBe('Error: The API answered 500')

    await click(buttonsNamed(container, 'Disconnect')[1] as HTMLButtonElement)

    expect(api.channels.map(({ id }) => id)).toEqual([fakeChannel.id])
    expect(alertOf(container)).toBe('Error: The API answered 500')
  })

  test('shows none of a first "Disconnect" that fails after a second one of the channel succeeds', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const first = api.hold(disconnectRoute)
    await click(buttonNamed(container, 'Disconnect'))
    const button = buttonNamed(container, 'Disconnect')
    expect(button.disabled).toBe(false)
    await click(button)
    expect(
      api.requests.filter(({ method, path }) => `${method} ${path}` === disconnectRoute),
    ).toHaveLength(2)
    expect(api.channels).toEqual([])
    expect(container.querySelector('p[role="alert"]')).toBeNull()

    await act(async () => first.fail())
    await settle()

    expect(container.querySelector('p[role="alert"]')).toBeNull()
  })

  test('shows none of a first "Disconnect" that fails while a second one of the channel reads the channels', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const first = api.hold(disconnectRoute)
    await click(buttonNamed(container, 'Disconnect'))
    const read = api.hold('GET /api/channels')
    await click(buttonNamed(container, 'Disconnect'))
    expect(api.channels).toEqual([])

    await act(async () => first.fail())
    await settle()
    expect(alertOf(container)).toBeNull()

    await act(async () => read.release())
    await settle()

    expect(alertOf(container)).toBeNull()
  })

  test('shows none of a first "Disconnect" that fails after a second one\'s channels read answers, before the list renders', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const first = api.hold(disconnectRoute)
    await click(buttonNamed(container, 'Disconnect'))
    const read = api.hold('GET /api/channels')
    await click(buttonNamed(container, 'Disconnect'))
    expect(api.channels).toEqual([])

    await act(async () => {
      read.release()
      first.fail()
    })
    await settle()

    expect(alertOf(container)).toBeNull()
  })

  test('shows none of a first "Disconnect" that fails as a second one of the channel answers', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const first = api.hold(disconnectRoute)
    await click(buttonNamed(container, 'Disconnect'))
    const second = api.hold(disconnectRoute)
    await click(buttonNamed(container, 'Disconnect'))
    expect(alertOf(container)).toBeNull()

    await act(async () => {
      second.release()
      first.fail()
    })
    await settle()

    expect(api.channels).toEqual([])
    expect(alertOf(container)).toBeNull()
  })

  test('of a "Disconnect" whose channels read failed goes, with the channel, on a second press', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext('GET /api/channels')
    await click(buttonNamed(container, 'Disconnect'))
    expect(api.channels).toEqual([])
    expect(alertOf(container)).toBe('Error: The API answered 500')

    await click(buttonNamed(container, 'Disconnect'))

    expect(buttonsNamed(container, 'Disconnect')).toHaveLength(0)
    expect(alertOf(container)).toBeNull()
  })

  test('shows the channels read failure of a second press of a disconnected channel', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext('GET /api/channels')
    await click(buttonNamed(container, 'Disconnect'))
    expect(alertOf(container)).toBe('Error: The API answered 500')

    api.failNext('GET /api/channels', 'network')
    await click(buttonNamed(container, 'Disconnect'))

    expect(buttonsNamed(container, 'Disconnect')).toHaveLength(1)
    expect(alertOf(container)).toBe('TypeError: Failed to fetch')
  })

  test('of a failed "Disconnect" goes with the success toast of a second one, before the channels are read', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    api.failNext(disconnectRoute)
    await click(buttonNamed(container, 'Disconnect'))
    expect(alertOf(container)).toBe('Error: The API answered 500')

    const read = api.hold('GET /api/channels')
    await click(buttonNamed(container, 'Disconnect'))

    expect(toastText()).toBe(
      "The channel is disconnected. Stillstats's copy of its data is deleted within 24 hours. The channel on YouTube is unchanged.",
    )
    expect(alertOf(container)).toBeNull()

    await act(async () => read.release())
    await settle()
  })
})

describe('a failed sign-out', () => {
  /** The header's account menu holds one "Sign out", and Settings another. */
  const signOutIn = {
    'the account menu': async (container: HTMLElement): Promise<HTMLElement | undefined> => {
      await openMenuFrom(container)
      return menuItemNamed('Sign out')
    },
    Settings: async (container: HTMLElement): Promise<HTMLElement | undefined> =>
      [...container.querySelectorAll<HTMLButtonElement>('.signed-in-view button')].find(
        (each) => each.textContent?.trim() === 'Sign out',
      ),
  }

  describe.each([
    ['an HTTP error', 'status', 'Error: The API answered 500'],
    ['a dropped connection', 'network', 'TypeError: Failed to fetch'],
  ] as const)('on %s', (_, how, alert) => {
    test.each(Object.keys(signOutIn) as (keyof typeof signOutIn)[])(
      'from %s keeps the signed-in screen and shows the alert',
      async (place) => {
        const api = installFakeApi()
        const { container } = await render('settings')
        const signOut = await signOutIn[place](container)
        if (!signOut) throw new Error(`No "Sign out" in ${place}`)

        api.failNext('POST /api/auth/sign-out', how)
        await click(signOut)

        expect(container.querySelector('.signed-in-view')).not.toBeNull()
        expect(avatarIn(container)).toBeTruthy()
        expect(() => buttonNamed(container, 'Sign in with Google')).toThrow()
        expect(container.querySelector('p[role="alert"]')?.textContent).toBe(alert)
      },
    )
  })

  test("keeps the session's toasts, as the session stays", async () => {
    const { api, container } = await failedOnSettings()

    api.failNext('POST /api/auth/sign-out')
    await click(buttonNamed(container, 'Sign out'))

    expect(container.querySelector('.signed-in-view')).not.toBeNull()
    expect(toastText()).toBe(failedSaveNotice)
  })
})

describe('a later save after a failed save', () => {
  test('one of other values that succeeds keeps the notice', async () => {
    const { container } = await failedOnTheList()

    await click(switchNamed(container, 'Watch hours'))

    expect(toastText()).toBe(failedSaveNotice)
  })

  test("a second failure starts the toast's wait over", async () => {
    const api = installFakeApi()
    const { container } = await render()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.failNext(savePreferences)
    await click(switchNamed(container, 'Views'))
    await act(async () => vi.advanceTimersByTime((toastSeconds * 1000) / 2))

    api.failNext(savePreferences)
    await click(switchNamed(container, 'Watch hours'))
    await act(async () => vi.advanceTimersByTime(toastSeconds * 1000 - 1))

    expect(toastText()).toBe(failedSaveNotice)
  })

  test("a second failure keeps the first one's lost change, so a retry of the second alone leaves the notice", async () => {
    const api = installFakeApi()
    const { container } = await render()

    api.failNext(savePreferences)
    await click(switchNamed(container, 'Views'))
    api.failNext(savePreferences)
    await click(switchNamed(container, 'Watch hours'))
    await click(switchNamed(container, 'Watch hours'))

    expect(toastText()).toBe(failedSaveNotice)

    await click(switchNamed(container, 'Views'))

    expect(toastText()).toBeNull()
  })
})

describe('a failed save of a column switched on', () => {
  test('keeps its notice when the list was sorted by that column meanwhile, and the list sorts newest first', async () => {
    const api = installFakeApi({ watchTimeColumn: false })
    const { container, address } = await render()

    const save = api.hold(savePreferences)
    await click(switchNamed(container, 'Watch hours'))
    await click(headingNamed(container, 'Watch hours'))
    expect(address()).toBe('?sort=-estimatedMinutesWatched')
    await act(async () => save.fail())
    await settle()

    expect(switchNamed(container, 'Watch hours').checked).toBe(false)
    expect(address()).toBe('')
    expect(toastText()).toBe(failedSaveNotice)
  })

  test('of Revenue, on a channel with revenue consent, keeps its notice when the list was sorted by revenue meanwhile, and the list sorts newest first', async () => {
    const api = installFakeApi({ revenueColumn: false })
    api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00Z' }]
    const { container, address } = await render()

    const save = api.hold(savePreferences)
    await click(switchNamed(container, 'Revenue'))
    await click(headingNamed(container, 'Revenue'))
    expect(address()).toBe('?sort=-estimatedRevenue')
    await act(async () => save.fail())
    await settle()

    expect(switchNamed(container, 'Revenue').checked).toBe(false)
    expect(address()).toBe('')
    expect(toastText()).toBe(failedSaveNotice)
  })
})

describe('a change before the first preferences read lands', () => {
  test('keeps an address sort by a column the saved switches show, and the list reads in that sort', async () => {
    const api = installFakeApi({ watchTimeColumn: true })
    const read = api.hold('GET /api/me/preferences')
    const { container, address } = await render('?sort=-estimatedMinutesWatched')

    await choose(container, 'Videos per page', '25')
    await act(async () => read.release())
    await settle()

    expect(new URLSearchParams(address()).get('pageSize')).toBe('25')
    expect(new URLSearchParams(address()).get('sort')).toBe('-estimatedMinutesWatched')
    const listReads = api.requests.filter(({ path }) => path.endsWith('/videos'))
    expect(listReads.at(-1)?.query.get('sort')).toBe('-estimatedMinutesWatched')
  })

  test('still saves the change', async () => {
    const api = installFakeApi()
    const read = api.hold('GET /api/me/preferences')
    const { container } = await render()

    await choose(container, 'Videos per page', '25')
    await act(async () => read.release())
    await settle()

    const saves = api.requests.filter(({ method, path }) => `${method} ${path}` === savePreferences)
    expect(saves.map(({ body }) => body)).toContainEqual({ pageSize: 25 })
    expect(api.preferences.pageSize).toBe(25)
  })
})

describe('the warning a "Reset preferences" asks first', () => {
  test('names the layout, the theme and the RPM switch among what goes back to its default, and says saved layouts stay (creator-analytics#456, #691, stillstats#191)', async () => {
    const asked: string[] = []
    vi.stubGlobal('confirm', (message: string) => {
      asked.push(message)
      return true
    })
    installFakeApi({ rpmAdsAndPremiumOnly: true })
    const { container } = await render('settings')

    await click(buttonNamed(container, 'Reset preferences'))

    expect(asked).toEqual([
      'Reset your preferences? The layout, page size, columns, charts, currency, the theme, the unlisted switch and the RPM switch go back to their defaults. Your saved layouts stay.',
    ])
  })
})

describe('a "Reset preferences" before the first preferences read lands', () => {
  /**
   * Opens Settings with EUR saved, resets while the read is held, then lets the read land with
   * the values the server held when it started. The fake answers a held request from what it holds
   * at release, which the reset has cleared by then, so the test puts EUR back for the answer alone.
   */
  async function resetBeforeTheRead() {
    const api = installFakeApi({ currency: 'EUR' })
    const read = api.hold('GET /api/me/preferences')
    const shown = await render('settings')
    expect(api.requests.filter(({ path }) => path === '/api/me/preferences')).toHaveLength(1)

    await click(buttonNamed(shown.container, 'Reset preferences'))
    expect(api.preferences).toEqual(everythingSaved)
    api.preferences = { currency: 'EUR' }
    await act(async () => read.release())
    await settle()
    api.preferences = { ...everythingSaved }
    return { api, ...shown }
  }

  test('survives that read, so the defaults stay on screen', async () => {
    const { container } = await resetBeforeTheRead()

    expect(selectNamed(container, 'Currency').value).toBe('USD')
  })

  test('leaves a later failed save to go back to the default, not the value the read held', async () => {
    const { api, container } = await resetBeforeTheRead()

    api.failNext(savePreferences)
    await choose(container, 'Currency', 'JPY')

    expect(selectNamed(container, 'Currency').value).toBe('USD')
  })

  test('that fails leaves the read to show the values the server still holds', async () => {
    const api = installFakeApi({ currency: 'EUR' })
    const read = api.hold('GET /api/me/preferences')
    const { container } = await render('settings')

    api.failNext('DELETE /api/me/preferences')
    await click(buttonNamed(container, 'Reset preferences'))
    await act(async () => read.release())
    await settle()

    expect(container.querySelector('p[role="alert"]')?.textContent).toBe(
      'Error: The API answered 500',
    )
    expect(selectNamed(container, 'Currency').value).toBe('EUR')
  })
})

describe('a change made while a "Reset preferences" is in flight', () => {
  // The change's save queues behind the reset's DELETE, so it lands after the reset clears the screen.
  test('shows on screen what the server holds once both land', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')

    const reset = api.hold('DELETE /api/me/preferences')
    await click(buttonNamed(container, 'Reset preferences'))
    await choose(container, 'Currency', 'EUR')
    expect(selectNamed(container, 'Currency').value).toBe('EUR')
    await act(async () => reset.release())
    await settle()

    expect(api.preferences).toEqual({ ...everythingSaved, currency: 'EUR' })
    expect(selectNamed(container, 'Currency').value).toBe('EUR')
  })

  test('whose save fails goes back to the default the reset left on the server', async () => {
    const api = installFakeApi()
    const { container } = await render('settings')
    // A value saved before the reset, so a revert to it instead of the default would show.
    await choose(container, 'Currency', 'GBP')
    await settle()

    const reset = api.hold('DELETE /api/me/preferences')
    await click(buttonNamed(container, 'Reset preferences'))
    api.failNext(savePreferences)
    await choose(container, 'Currency', 'EUR')
    await act(async () => reset.release())
    await settle()

    expect(api.preferences).toEqual(everythingSaved)
    expect(selectNamed(container, 'Currency').value).toBe('USD')
  })
})

describe("a failed save's revert", () => {
  test('shows the value the server holds again on the control', async () => {
    const api = installFakeApi({ viewsColumn: true })
    const { container } = await render()

    api.failNext(savePreferences)
    await click(switchNamed(container, 'Views'))

    expect(switchNamed(container, 'Views').checked).toBe(true)
  })

  test('takes a lost value out of the address', async () => {
    const api = installFakeApi()
    const { container, address } = await render()

    api.failNext(savePreferences, 'network')
    await click(switchNamed(container, 'Show unlisted and private'))

    expect(switchNamed(container, 'Show unlisted and private').checked).toBe(false)
    expect(address()).toBe('')
  })
})

describe('a video opened from the publish day top while its detail is on its way', () => {
  test("holds only its finished stages' since publish rows, though the list's page does not carry it", async () => {
    const api = installFakeApi()
    // Published on 2 October, and the fake's last processed day is 4 October: the publish day is
    // the only finished stage, so the heading row, the publish day and lifetime.
    api.publishDayTop = [
      {
        id: 'young-video',
        title: 'A young video',
        publishedAt: '2026-10-02T16:00:00.000Z',
        engagedViews: 40,
      },
    ]
    const { container } = await render('?window=first1')
    // StrictMode reads the detail twice, so both reads are held.
    const detailRoute = `GET /api/channels/${fakeChannel.id}/videos/young-video`
    const detailReads = [api.hold(detailRoute), api.hold(detailRoute)]

    await click(linkNamed(container, 'A young video'))

    const placeholder = container.querySelector<HTMLElement>('.placeholder-since-publish-table')
    expect(placeholder?.style.getPropertyValue('--rows').trim()).toBe('3')
    for (const read of detailReads) read.release()
    await settle()
  })
})
