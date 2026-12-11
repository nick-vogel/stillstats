// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), with
// `release_summary_rhythm` on in the client settings unless a test turns it off. happy-dom lays
// nothing out, so no test here sees where the "Other" heading's toggletip, or the revenue heading's
// with the sources hidden, sits or that it stays inside the window; the browser walk checks both
// at 1440px and 375px in Chrome. How happy-dom
// stands in for a press, Enter and a press outside, and what the walk's real ones cover, is in
// `toggletip-presses.ts`.

import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, fakeVideo, installFakeApi, type RenderedApp, renderApp } from './fake-api.ts'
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
 * earned $6, with the list's revenue column shown, and the revenue sources too unless `sources` is
 * false, so both tables show the other sources column, or, without the sources, the revenue column
 * alone.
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

async function render(): Promise<HTMLElement> {
  rendered = await renderApp('?window=last28')
  return rendered.container
}

const tables = [
  ['the numbers table', '.numbers-table table'],
  ['the video list', '.video-list table'],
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
    async ([, selector]) => {
      earningApi()
      const container = await render()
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
      tables.flatMap(([where, selector]) => [
        [where, 'a press', selector, (button: HTMLElement) => click(button)] as const,
        [
          where,
          'Enter',
          selector,
          async (button: HTMLElement) => {
            button.focus()
            await pressEnter()
          },
        ] as const,
      ]),
    )('in %s it opens on %s, with focus in it', async ([, , selector, open]) => {
      earningApi()
      await render()
      const button = infoButtonOf(selector)

      await open(button)

      expect(openToggletips().map(({ name }) => name)).toEqual(['About other sources'])
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(document.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true)
    })

    test.for(
      tables.flatMap(([where, selector]) => [
        [where, 'Escape', selector, () => press('Escape')] as const,
        [where, 'a press outside it', selector, pressOutside] as const,
        [
          where,
          'a second press on its button',
          selector,
          () => click(infoButtonOf(selector)),
        ] as const,
      ]),
    )('in %s it closes on %s, with focus back on its button', async ([, , selector, close]) => {
      earningApi()
      await render()
      const button = infoButtonOf(selector)
      await click(button)
      expect(openToggletips()).toHaveLength(1)

      await close()

      expect(openToggletips()).toEqual([])
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(button)
    })
  })

  test.for(tables)(
    'in %s a press on the info button never sorts the column, and a press on its sort control never opens the toggletip',
    async ([, selector]) => {
      earningApi()
      const container = await render()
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
    async ([, selector]) => {
      earningApi()
      await render()

      await click(sortControlOf(selector))

      expect(liveTexts()).toContain('Other, highest first')
    },
  )

  test.for(tables)(
    'with the flag off, %s keeps the "Other sources" heading, with no info button',
    async ([, selector]) => {
      earningApi(false)
      const container = await render()
      const table = tableIn(container, selector)

      expect(sourceHeadingsOf(table)).toEqual(['Ads', 'YouTube Premium', 'Other sources'])
      expect(infoButtonNamesIn(table)).toEqual([])
    },
  )

  test('with the flag off, the line on other sources follows the numbers table', async () => {
    earningApi(false)
    const container = await render()
    const line = container.querySelector('.numbers-table')?.nextElementSibling

    expect(line?.matches('p.note')).toBe(true)
    expect(line?.textContent).toBe(otherNote)
  })
})

/** Each table's revenue column heading, as each table names it, which the flag leaves as it is. */
const revenueTables = [
  ['the numbers table', '.numbers-table table', 'Estimated revenue'],
  ['the video list', '.video-list table', 'Revenue'],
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

/** The revenue heading's info button, named "About this revenue". */
function revenueInfoButtonOf(selector: string, label: string): HTMLButtonElement {
  const button = headingLabelled(selector, label).querySelector<HTMLButtonElement>(
    'button[aria-label="About this revenue"]',
  )
  if (!button) throw new Error(`No "About this revenue" button in ${selector}`)
  return button
}

describe('with the revenue sources hidden, the revenue heading holds the note on other sources in a toggletip (stillstats#383)', () => {
  test.for(revenueTables)(
    'in %s the heading keeps its label, its info button is "About this revenue", and its toggletip holds the note, shown nowhere else',
    async ([, selector, label]) => {
      earningApi(true, false)
      const container = await render()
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
    async ([, selector, label]) => {
      earningApi(true, false)
      await render()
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
    async ([, selector, label]) => {
      earningApi(true, false)
      await render()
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
    async ([, selector, label]) => {
      earningApi(false, false)
      const container = await render()

      expect(headingLabelled(selector, label)).toBeTruthy()
      expect(infoButtonNamesIn(tableIn(container, selector))).toEqual([])
    },
  )

  test('with the flag off, the line on other sources still follows the numbers table', async () => {
    earningApi(false, false)
    const container = await render()
    const line = container.querySelector('.numbers-table')?.nextElementSibling

    expect(line?.matches('p.note')).toBe(true)
    expect(line?.textContent).toBe(otherNote)
  })
})
