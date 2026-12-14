// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), with
// `release_summary_rhythm` on in the client settings unless a test turns it off. happy-dom lays
// nothing out, so no test here sees where the "Other" heading's toggletip, the revenue heading's
// with the sources hidden, the Impressions heading's on the stored history, or the net subscribers,
// Cities and US states headings' (stillstats#482) sits, that it stays inside the window, or that a
// heading's row keeps its height with its button; the browser walk checks each at 1440px and 375px
// in Chrome. How happy-dom
// stands in for a press, Enter and a press outside, and what the walk's real ones cover, is in
// `toggletip-presses.ts`.

import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, fakeVideo, installFakeApi, type RenderedApp, renderApp } from './fake-api.ts'
import { longDateOf } from './processing.ts'
import { revenueText } from './revenue.ts'
import { click, openToggletips, press, pressEnter, pressOutside } from './toggletip-presses.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const otherNote = revenueText.otherSourcesNote

/**
 * A channel with revenue consent that earned $5.48 over two days, and a video in its list that
 * earned $6, and $5.48 over the same two days on its detail screen, with the list's revenue column
 * shown, and the revenue sources too unless `sources` is false, so every table shows the other
 * sources column, or, without the sources, the revenue column alone.
 */
function earningApi(flag = true, sources = true): FakeApi {
  const api = installFakeApi({ revenueColumn: true, revenueSources: sources })
  // Set either way, so the test holds in the flip run's suite too, which answers production's flags.
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_summary_rhythm: flag },
  }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  const amounts = (estimatedRevenue: number) => ({
    estimatedRevenue,
    estimatedAdRevenue: estimatedRevenue / 2,
    estimatedRedPartnerRevenue: 0,
  })
  api.summaryDays = [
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
  api.summaryRevenue = {
    ...amounts(5.48),
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  api.days = api.summaryDays
  api.detailRevenue = { ...amounts(5.48), currency: 'USD' }
  api.listRevenue = { currency: 'USD', reported: true }
  api.videos = [
    {
      ...fakeVideo,
      engagedViews: 1200,
      estimatedRevenue: 6,
      estimatedAdRevenue: 4,
      estimatedRedPartnerRevenue: 1,
    },
  ]
  return api
}

const summaryAddress = '?window=last28'
const videoAddress = `videos/${fakeVideo.id}?window=last28`

async function render(address = summaryAddress): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

/** Each table that holds an other sources column, its selector, and the address it shows on. */
const tables = [
  ['the numbers table', '.numbers-table table', summaryAddress],
  ['the video list', '.video-list table', summaryAddress],
  ["a video's detail screen's numbers table", '.numbers-table table', videoAddress],
] as const

/** Each screen whose numbers table has the line on other sources under it with the flag off. */
const numbersTables = [
  ['the channel summary', summaryAddress],
  ["a video's detail screen", videoAddress],
] as const

function tableIn(container: HTMLElement, selector: string): HTMLTableElement {
  const table = container.querySelector<HTMLTableElement>(selector)
  if (!table) throw new Error(`No ${selector}`)
  return table
}

/** The revenue sources' heading row: each heading's text, without its sort mark. */
function sourceHeadingsOf(table: HTMLTableElement): string[] {
  const row = table.querySelector('thead > tr:nth-child(2)')
  if (!row) throw new Error('No revenue sources heading row')
  return [...row.querySelectorAll('th')].map(({ textContent }) =>
    (textContent ?? '').replace(/[↑↓]/g, ''),
  )
}

/** Each info button in the table's heading rows, as its accessible name. */
function infoButtonNamesIn(table: HTMLTableElement): (string | null)[] {
  return [...table.querySelectorAll('thead button[aria-haspopup]')].map((button) =>
    button.getAttribute('aria-label'),
  )
}

/** The last heading of the revenue sources' row, the other sources column's. */
function otherHeadingOf(table: HTMLTableElement): HTMLTableCellElement {
  const heading = table.querySelector<HTMLTableCellElement>(
    'thead > tr:nth-child(2) > th:nth-child(3)',
  )
  if (!heading) throw new Error('No other sources heading')
  return heading
}

/** The other sources heading's info button, named "About other sources". */
function infoButtonOf(selector: string): HTMLButtonElement {
  const button = otherHeadingOf(tableIn(document.body, selector)).querySelector<HTMLButtonElement>(
    'button[aria-label="About other sources"]',
  )
  if (!button) throw new Error(`No "About other sources" button in ${selector}`)
  return button
}

/** The other sources heading's sort control, the heading's button that is not its info button. */
function sortControlOf(selector: string): HTMLButtonElement {
  const button = otherHeadingOf(tableIn(document.body, selector)).querySelector<HTMLButtonElement>(
    'button.sortable-heading',
  )
  if (!button) throw new Error(`No sort control on the other sources heading in ${selector}`)
  return button
}

/** The texts of the live regions, where each table announces its sort. */
function liveTexts(): (string | null)[] {
  return [...document.querySelectorAll('[aria-live="polite"]')].map(
    ({ textContent }) => textContent,
  )
}

/** How many times `text` shows in the document. */
function timesShown(text: string): number {
  return (document.body.textContent ?? '').split(text).length - 1
}

describe('the other sources heading holds its note in a toggletip (stillstats#383)', () => {
  test.for(tables)(
    'in %s the heading reads "Other", its info button is "About other sources", and its toggletip holds the note, shown nowhere else',
    async ([, selector, address]) => {
      earningApi()
      const container = await render(address)
      const table = tableIn(container, selector)

      expect(sourceHeadingsOf(table)).toEqual(['Ads', 'YouTube Premium', 'Other'])
      expect(infoButtonNamesIn(table)).toEqual(['About other sources'])
      expect(timesShown(otherNote)).toBe(0)

      await click(infoButtonOf(selector))

      expect(openToggletips()).toEqual([{ name: 'About other sources', texts: [otherNote] }])
      expect(timesShown(otherNote)).toBe(1)
    },
  )

  describe('the toggletip opens and closes', () => {
    test.for(
      tables.flatMap(([where, selector, address]) => [
        [where, 'a press', selector, address, (button: HTMLElement) => click(button)] as const,
        [
          where,
          'Enter',
          selector,
          address,
          async (button: HTMLElement) => {
            button.focus()
            await pressEnter()
          },
        ] as const,
      ]),
    )('in %s it opens on %s, with focus in it', async ([, , selector, address, open]) => {
      earningApi()
      await render(address)
      const button = infoButtonOf(selector)

      await open(button)

      expect(openToggletips().map(({ name }) => name)).toEqual(['About other sources'])
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)
    })

    test.for(
      tables.flatMap(([where, selector, address]) => [
        [where, 'Escape', selector, address, () => press('Escape')] as const,
        [where, 'a press outside it', selector, address, pressOutside] as const,
        [
          where,
          'a second press on its button',
          selector,
          address,
          () => click(infoButtonOf(selector)),
        ] as const,
      ]),
    )(
      'in %s it closes on %s, with focus back on its button',
      async ([, , selector, address, close]) => {
        earningApi()
        await render(address)
        const button = infoButtonOf(selector)
        await click(button)
        expect(openToggletips()).toHaveLength(1)

        await close()

        expect(openToggletips()).toEqual([])
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(button)
      },
    )
  })

  test.for(tables)(
    'in %s a press on the info button never sorts the column, and a press on its sort control never opens the toggletip',
    async ([, selector, address]) => {
      earningApi()
      const container = await render(address)
      const ariaSort = () => otherHeadingOf(tableIn(container, selector)).getAttribute('aria-sort')
      expect(ariaSort()).toBe('none')

      await click(infoButtonOf(selector))
      expect(openToggletips()).toHaveLength(1)
      expect(ariaSort()).toBe('none')
      await press('Escape')

      await click(sortControlOf(selector))
      expect(ariaSort()).toBe('descending')
      expect(openToggletips()).toEqual([])
    },
  )

  test.for(tables)(
    'in %s a sort by the other sources column is announced by its heading, "Other"',
    async ([, selector, address]) => {
      earningApi()
      await render(address)

      await click(sortControlOf(selector))

      expect(liveTexts()).toContain('Other, highest first')
    },
  )

  test.for(tables)(
    'with the flag off, %s keeps the "Other sources" heading, with no info button',
    async ([, selector, address]) => {
      earningApi(false)
      const container = await render(address)
      const table = tableIn(container, selector)

      expect(sourceHeadingsOf(table)).toEqual(['Ads', 'YouTube Premium', 'Other sources'])
      expect(infoButtonNamesIn(table)).toEqual([])
    },
  )

  test.for(numbersTables)(
    'with the flag off, on %s the line on other sources follows the numbers table',
    async ([, address]) => {
      earningApi(false)
      const container = await render(address)
      const line = container.querySelector('.numbers-table')?.nextElementSibling

      expect(line?.matches('p.note')).toBe(true)
      expect(line?.textContent).toBe(otherNote)
    },
  )
})

/**
 * Each table's revenue column heading, as each table names it, which the flag leaves as it is, and
 * the address the table shows on.
 */
const revenueTables = [
  ['the numbers table', '.numbers-table table', 'Estimated revenue', summaryAddress],
  ['the video list', '.video-list table', 'Revenue', summaryAddress],
  [
    "a video's detail screen's numbers table",
    '.numbers-table table',
    'Estimated revenue',
    videoAddress,
  ],
] as const

/** The heading in the table's first heading row whose text, without its sort mark, is `label`. */
function headingLabelled(selector: string, label: string): HTMLTableCellElement {
  const heading = [
    ...tableIn(document.body, selector).querySelectorAll<HTMLTableCellElement>(
      'thead > tr:first-child > th',
    ),
  ].find(({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, '') === label)
  if (!heading) throw new Error(`No "${label}" heading in ${selector}`)
  return heading
}

/** The info button named `name` on the heading labelled `label` in the table at `selector`. */
function infoButtonOn(selector: string, label: string, name: string): HTMLButtonElement {
  const button = headingLabelled(selector, label).querySelector<HTMLButtonElement>(
    `button[aria-label="${name}"]`,
  )
  if (!button) throw new Error(`No "${name}" button on the "${label}" heading in ${selector}`)
  return button
}

/** The revenue heading's info button, named "About this revenue". */
function revenueInfoButtonOf(selector: string, label: string): HTMLButtonElement {
  return infoButtonOn(selector, label, 'About this revenue')
}

describe('with the revenue sources hidden, the revenue heading holds the note on other sources in a toggletip (stillstats#383)', () => {
  test.for(revenueTables)(
    'in %s the heading keeps its label, its info button is "About this revenue", and its toggletip holds the note, shown nowhere else',
    async ([, selector, label, address]) => {
      earningApi(true, false)
      const container = await render(address)
      const table = tableIn(container, selector)

      expect(table.querySelectorAll('thead > tr')).toHaveLength(1)
      expect(headingLabelled(selector, label)).toBeTruthy()
      expect(infoButtonNamesIn(table)).toEqual(['About this revenue'])
      expect(timesShown(otherNote)).toBe(0)

      await click(revenueInfoButtonOf(selector, label))

      expect(openToggletips()).toEqual([{ name: 'About this revenue', texts: [otherNote] }])
      expect(timesShown(otherNote)).toBe(1)
    },
  )

  test.for(revenueTables)(
    'in %s the toggletip opens on Enter and closes on Escape, with focus back on its button',
    async ([, selector, label, address]) => {
      earningApi(true, false)
      await render(address)
      const button = revenueInfoButtonOf(selector, label)

      button.focus()
      await pressEnter()
      expect(openToggletips().map(({ name }) => name)).toEqual(['About this revenue'])
      expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)

      await press('Escape')
      expect(openToggletips()).toEqual([])
      expect(document.activeElement).toBe(button)
    },
  )

  test.for(revenueTables)(
    'in %s a press on the info button never sorts the column, and a press on its sort control never opens the toggletip',
    async ([, selector, label, address]) => {
      earningApi(true, false)
      await render(address)
      const heading = () => headingLabelled(selector, label)
      const before = heading().getAttribute('aria-sort')

      await click(revenueInfoButtonOf(selector, label))
      expect(openToggletips()).toHaveLength(1)
      expect(heading().getAttribute('aria-sort')).toBe(before)
      await press('Escape')

      const sortControl = heading().querySelector<HTMLButtonElement>('button.sortable-heading')
      if (!sortControl) throw new Error(`No sort control on the "${label}" heading`)
      await click(sortControl)
      expect(heading().getAttribute('aria-sort')).not.toBe(before)
      expect(openToggletips()).toEqual([])
    },
  )

  test('in the video list, a channel YouTube reports no revenue for gets no info button on its revenue heading', async () => {
    const api = earningApi(true, false)
    api.listRevenue = { currency: 'USD', reported: false }
    const container = await render()

    expect(infoButtonNamesIn(tableIn(container, '.video-list table'))).toEqual([])
  })

  test.for(revenueTables)(
    'with the flag off, %s keeps its revenue heading with no info button',
    async ([, selector, label, address]) => {
      earningApi(false, false)
      const container = await render(address)

      expect(headingLabelled(selector, label)).toBeTruthy()
      expect(infoButtonNamesIn(tableIn(container, selector))).toEqual([])
    },
  )

  test.for(numbersTables)(
    'with the flag off, on %s the line on other sources still follows the numbers table',
    async ([, address]) => {
      earningApi(false, false)
      const container = await render(address)
      const line = container.querySelector('.numbers-table')?.nextElementSibling

      expect(line?.matches('p.note')).toBe(true)
      expect(line?.textContent).toBe(otherNote)
    },
  )
})

// The note on the stored history, word for word as the line above the list reads it with the flag
// off: the history's newest day, and its start, as a video's days start before it.
const historyNote = `Impressions and click-through rate are stored up to ${longDateOf('2026-10-04')}. The history starts on ${longDateOf('2026-09-10')}.`

/**
 * A paid channel whose list carries the stored history from September 10 to October 4, 2026, with
 * a video whose days start before it, so the list shows Impressions and CTR and the note on the
 * history; without `impressions`, the layout holds no impressions card, so the list shows CTR alone.
 */
function historyApi(flag = true, impressions = true): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_summary_rhythm: flag },
  }
  api.videos = [
    { ...fakeVideo, impressions: 12_340, ctr: 0.0456 },
    {
      ...fakeVideo,
      id: 'video-2',
      impressions: 100,
      ctr: 0.1,
      historyPartial: { days: 24, of: 28 },
    },
  ]
  api.listHistory = { firstDay: '2026-09-10', newestDay: '2026-10-04' }
  const { layout } = api.preferences
  if (!impressions && layout) {
    api.preferences = {
      ...api.preferences,
      layout: { ...layout, cards: layout.cards.filter(({ type }) => type !== 'impressions') },
    }
  }
  return api
}

const listSelector = '.video-list table'

/** The sentences and notes above the video list's table. */
function linesAboveList(): (string | null)[] {
  return [...document.querySelectorAll('.video-list-rows > p')].map(
    ({ textContent }) => textContent,
  )
}

/** The video list's "About the stored history" button, in the heading labelled `label`. */
function historyButtonOf(label: string): HTMLButtonElement {
  return infoButtonOn(listSelector, label, 'About the stored history')
}

describe('the Impressions heading holds the note on the stored history in a toggletip (stillstats#386)', () => {
  test('the Impressions heading\'s info button is "About the stored history", and its toggletip holds the note, with no line above the list', async () => {
    historyApi()
    const container = await render()

    expect(infoButtonNamesIn(tableIn(container, listSelector))).toEqual([
      'About the stored history',
    ])
    expect(linesAboveList()).not.toContain(historyNote)
    expect(timesShown(historyNote)).toBe(0)

    await click(historyButtonOf('Impressions'))

    expect(openToggletips()).toEqual([{ name: 'About the stored history', texts: [historyNote] }])
    expect(timesShown(historyNote)).toBe(1)
  })

  test('with impressions out of the layout and CTR in it, the CTR heading holds the note', async () => {
    historyApi(true, false)
    const container = await render()

    expect(infoButtonNamesIn(tableIn(container, listSelector))).toEqual([
      'About the stored history',
    ])
    expect(linesAboveList()).not.toContain(historyNote)

    await click(historyButtonOf('CTR'))

    expect(openToggletips()).toEqual([{ name: 'About the stored history', texts: [historyNote] }])
  })

  test.for([
    ['a press', (button: HTMLElement) => click(button)],
    [
      'Enter',
      async (button: HTMLElement) => {
        button.focus()
        await pressEnter()
      },
    ],
  ] as const)('it opens on %s, with focus in it', async ([, open]) => {
    historyApi()
    await render()
    const button = historyButtonOf('Impressions')

    await open(button)

    expect(openToggletips().map(({ name }) => name)).toEqual(['About the stored history'])
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)
  })

  test.for([
    ['Escape', () => press('Escape')],
    ['a press outside it', pressOutside],
    ['a second press on its button', () => click(historyButtonOf('Impressions'))],
  ] as const)('it closes on %s, with focus back on its button', async ([, close]) => {
    historyApi()
    await render()
    const button = historyButtonOf('Impressions')
    await click(button)
    expect(openToggletips()).toHaveLength(1)

    await close()

    expect(openToggletips()).toEqual([])
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  test('a press on the info button never sorts the column, and a press on its sort control never opens the toggletip', async () => {
    historyApi()
    await render()
    const heading = () => headingLabelled(listSelector, 'Impressions')
    const before = heading().getAttribute('aria-sort')

    await click(historyButtonOf('Impressions'))
    expect(openToggletips()).toHaveLength(1)
    expect(heading().getAttribute('aria-sort')).toBe(before)
    await press('Escape')

    const sortControl = heading().querySelector<HTMLButtonElement>('button.sortable-heading')
    if (!sortControl) throw new Error('No sort control on the Impressions heading')
    await click(sortControl)
    expect(heading().getAttribute('aria-sort')).not.toBe(before)
    expect(openToggletips()).toEqual([])
  })

  test('with the flag off, the line shows above the list, and no heading holds an info button', async () => {
    historyApi(false)
    const container = await render()

    expect(linesAboveList()).toContain(historyNote)
    expect(infoButtonNamesIn(tableIn(container, listSelector))).toEqual([])
  })
})

// The notes on the net subscribers chart and the Cities and US states sections, word for word as
// the lines under them read with the flag off (stillstats#294, creator-analytics#268).
const everyFormatNote = 'These numbers count every format.'
const citiesNote =
  "YouTube leaves out cities with few views, so the cities can add up to less than the channel's total."
const usStatesNote =
  'YouTube leaves out states with few views, so the states can add up to less than the United States total.'
// The info button's name on those three headings, approved word for word by Nick on 2026-12-13.
const numbersName = 'About these numbers'

/**
 * A channel whose summary draws the net subscribers chart alone, with the chart toggles on and the
 * Subscribers card in the layout, over two days that gain 12 and lose 2, then gain 3 and lose 8,
 * and the whole channel's days for a format chosen, so the chart counts every format under one.
 */
function netSubscribersApi(flag = true): FakeApi {
  const api = installFakeApi({ chartChoice: ['subscribers'] })
  api.clientSettings = {
    ...api.clientSettings,
    flags: {
      ...api.clientSettings.flags,
      release_summary_rhythm: flag,
      release_chart_toggles: true,
    },
  }
  api.summarySubscriberTotal = 412
  api.summaryDays = [
    {
      day: '2026-10-03',
      engagedViews: 600,
      views: 700,
      estimatedMinutesWatched: 300,
      subscribersGained: 12,
      subscribersLost: 2,
    },
    {
      day: '2026-10-04',
      engagedViews: 600,
      views: 800,
      estimatedMinutesWatched: 438,
      subscribersGained: 3,
      subscribersLost: 8,
    },
  ]
  api.summaryEveryFormatSubscribers = [
    { day: '2026-10-03', subscribersGained: 5, subscribersLost: 9 },
    { day: '2026-10-04', subscribersGained: 7, subscribersLost: 1 },
  ]
  return api
}

/** The fake API with `release_summary_rhythm` at `flag`, for the Audience screen. */
function audienceApi(flag = true): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_summary_rhythm: flag },
  }
  return api
}

/** The landed net subscribers chart, found by its heading. */
function netChart(): HTMLElement {
  const chart = [...document.querySelectorAll<HTMLElement>('.metric-chart')].find(
    (each) => each.querySelector('h2')?.textContent === 'Net subscribers',
  )
  if (!chart) throw new Error('No net subscribers chart')
  return chart
}

/** The Audience section headed `heading`. */
function audienceSection(heading: string): HTMLElement {
  const section = [...document.querySelectorAll<HTMLElement>('section')].find(
    (each) => each.querySelector('h2')?.textContent === heading,
  )
  if (!section) throw new Error(`No section headed ${heading}`)
  return section
}

/** Each info button in `element`, as its accessible name. */
function infoNamesIn(element: HTMLElement): (string | null)[] {
  return [...element.querySelectorAll('button[aria-haspopup]')].map((button) =>
    button.getAttribute('aria-label'),
  )
}

/** The text of each note line in `element`. */
function noteLinesIn(element: HTMLElement): (string | null)[] {
  return [...element.querySelectorAll('.note')].map(({ textContent }) => textContent)
}

/** The "About these numbers" button in `element`. */
function numbersButtonIn(element: HTMLElement): HTMLButtonElement {
  const button = element.querySelector<HTMLButtonElement>(`button[aria-label="${numbersName}"]`)
  if (!button) throw new Error(`No "${numbersName}" button`)
  return button
}

const cities = 'Cities (engaged views)'
const usStates = 'US states (engaged views)'

/** The Cities and the US states sections: each heading and its few-views note. */
const audienceNoted = [
  [cities, citiesNote],
  [usStates, usStatesNote],
] as const

describe('the net subscribers, Cities and US states headings hold their notes in a toggletip (stillstats#482)', () => {
  test('with a format chosen, the net subscribers chart\'s heading holds "About these numbers", whose toggletip holds the every-format note, with no line under the heading', async () => {
    netSubscribersApi()
    await render(`${summaryAddress}&format=short`)
    const chart = netChart()

    expect(infoNamesIn(chart)).toEqual([numbersName])
    expect(noteLinesIn(chart)).toEqual([])
    expect(timesShown(everyFormatNote)).toBe(0)

    await click(numbersButtonIn(chart))

    expect(openToggletips()).toEqual([{ name: numbersName, texts: [everyFormatNote] }])
  })

  test('the net subscribers chart holds its info button only with a format chosen: with every format it has no button and no line', async () => {
    netSubscribersApi()
    await render(`${summaryAddress}&format=short`)
    expect(infoNamesIn(netChart())).toEqual([numbersName])
    rendered?.unmount()

    await render(summaryAddress)

    expect(infoNamesIn(netChart())).toEqual([])
    expect(noteLinesIn(netChart())).toEqual([])
  })

  test.for(audienceNoted)(
    'with every format, the "%s" heading holds "About these numbers", whose toggletip holds the few-views note, with no note line',
    async ([heading, fewViews]) => {
      audienceApi()
      await render('audience')
      const section = audienceSection(heading)

      expect(infoNamesIn(section)).toEqual([numbersName])
      expect(noteLinesIn(section)).toEqual([])

      await click(numbersButtonIn(section))

      expect(openToggletips()).toEqual([{ name: numbersName, texts: [fewViews] }])
    },
  )

  test.for(audienceNoted)(
    'with a format chosen, the "%s" toggletip holds the few-views note, then the every-format note, with no note line',
    async ([heading, fewViews]) => {
      audienceApi()
      await render('audience?format=short')
      const section = audienceSection(heading)

      expect(noteLinesIn(section)).toEqual([])

      await click(numbersButtonIn(section))

      expect(openToggletips()).toEqual([{ name: numbersName, texts: [fewViews, everyFormatNote] }])
      expect(timesShown(everyFormatNote)).toBe(1)
    },
  )

  test.for(audienceNoted)(
    'with no bars, the "%s" section shows its empty state, with no info button and no note, while the other section with bars keeps its button',
    async ([heading]) => {
      const api = audienceApi()
      if (heading === cities) api.cities = []
      else api.usStates = []
      await render('audience?format=short')
      const other = heading === cities ? usStates : cities
      const section = audienceSection(heading)

      expect(infoNamesIn(section)).toEqual([])
      expect([...section.querySelectorAll('p')].map(({ textContent }) => textContent)).toEqual([
        'YouTube has no numbers for this window.',
      ])
      expect(infoNamesIn(audienceSection(other))).toEqual([numbersName])
    },
  )

  /** Each toggletip: where it is, the address it shows on, and how to find its section. */
  const places = [
    [
      'the net subscribers chart',
      () => netSubscribersApi(),
      `${summaryAddress}&format=short`,
      netChart,
    ],
    [
      'the Cities section',
      () => audienceApi(),
      'audience?format=short',
      () => audienceSection(cities),
    ],
    [
      'the US states section',
      () => audienceApi(),
      'audience?format=short',
      () => audienceSection(usStates),
    ],
  ] as const

  describe('each toggletip opens and closes', () => {
    test.for(
      places.flatMap(([where, api, address, of]) => [
        [where, 'a press', api, address, of, (button: HTMLElement) => click(button)] as const,
        [
          where,
          'Enter',
          api,
          address,
          of,
          async (button: HTMLElement) => {
            button.focus()
            await pressEnter()
          },
        ] as const,
      ]),
    )('in %s it opens on %s, with focus in it', async ([, , api, address, of, open]) => {
      api()
      await render(address)
      const button = numbersButtonIn(of())

      await open(button)

      expect(openToggletips().map(({ name }) => name)).toEqual([numbersName])
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)
    })

    test.for(
      places.flatMap(([where, api, address, of]) => [
        [where, 'Escape', api, address, of, () => press('Escape')] as const,
        [where, 'a press outside it', api, address, of, pressOutside] as const,
        [
          where,
          'a second press on its button',
          api,
          address,
          of,
          () => click(numbersButtonIn(of())),
        ] as const,
      ]),
    )(
      'in %s it closes on %s, with focus back on its button',
      async ([, , api, address, of, close]) => {
        api()
        await render(address)
        const button = numbersButtonIn(of())
        await click(button)
        expect(openToggletips()).toHaveLength(1)

        await close()

        expect(openToggletips()).toEqual([])
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(button)
      },
    )
  })

  test("with the flag off, the every-format line follows the net subscribers chart's heading, with no info button", async () => {
    netSubscribersApi(false)
    await render(`${summaryAddress}&format=short`)
    const chart = netChart()
    const line = chart.querySelector('h2')?.nextElementSibling

    expect(infoNamesIn(chart)).toEqual([])
    expect(line?.matches('p.note')).toBe(true)
    expect(line?.textContent).toBe(everyFormatNote)
  })

  test.for(audienceNoted)(
    'with the flag off, the "%s" section ends with its few-views line, then the every-format line under a format, with no info button',
    async ([heading, fewViews]) => {
      audienceApi(false)
      await render('audience?format=short')
      const section = audienceSection(heading)
      const lastTwo = [...section.children].slice(-2)

      expect(infoNamesIn(section)).toEqual([])
      expect(lastTwo.map((each) => each.matches('p.note'))).toEqual([true, true])
      expect(lastTwo.map(({ textContent }) => textContent)).toEqual([fewViews, everyFormatNote])
    },
  )
})
