// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), and read the
// Chart options button and sheet through their roles, names and order, the choices through their
// pressed and checked states, the numbers table's caption, the address, focus, and the events
// `track` sends. happy-dom answers matchMedia from the viewport each test sets, but lays nothing
// out and evaluates no stylesheet, so where the sheet sits, that it clears the bottom inset, that
// Tab stays inside it, and that the charted figure's plot is on a phone's first screen are checked
// in the headless Chrome walk (`pnpm test:browser`). Real phone keyboards, safe areas and VoiceOver
// on iOS are Nick's check on staging.

import {
  addDays,
  appliedCopyOf,
  type ChannelDay,
  type Preferences,
} from '@creator-analytics/api-types'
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

const phone = { width: 375, height: 812 }
const narrowPhone = { width: 320, height: 568 }
const desktop = { width: 1440, height: 900 }

/** `count` days from 2026-01-01, enough for every grouping from 180 on. */
function daysOf(count: number): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => ({
    day: addDays('2026-01-01', index),
    engagedViews: 600 + index,
    views: 700 + index,
    estimatedMinutesWatched: 300,
  }))
}

/** The fake API with `release_phone_controls` as `phoneControls` gives it, over 200 days. */
function optionsApi(phoneControls: boolean, saved: Preferences = {}): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: phoneControls },
  }
  api.summaryDays = daysOf(200)
  api.days = daysOf(2)
  return api
}

const summaryAddress = '?window=custom&from=2026-01-01&to=2026-07-19'
const videoAddress = 'videos/video-1'

function chartsCard(container: HTMLElement): HTMLElement {
  const card = container.querySelector<HTMLElement>(
    '.summary-grid:not(.placeholders .summary-grid) [data-card-type="charts"]',
  )
  if (!card) throw new Error('No landed charts card')
  return card
}

function optionsButton(within: ParentNode): HTMLButtonElement | null {
  return (
    [...within.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.getAttribute('aria-label')?.startsWith('Chart options, '),
    ) ?? null
  )
}

function requireOptionsButton(within: ParentNode): HTMLButtonElement {
  const button = optionsButton(within)
  if (!button) throw new Error('No Chart options button')
  return button
}

function sheet(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

function requireSheet(): HTMLElement {
  const found = sheet()
  if (!found) throw new Error('No open sheet')
  return found
}

/** The dialog's accessible name, from the element its `aria-labelledby` names. */
function nameOf(dialog: HTMLElement): string | null {
  const id = dialog.getAttribute('aria-labelledby')
  return id ? (document.getElementById(id)?.textContent ?? null) : dialog.getAttribute('aria-label')
}

/** The sheet's groups in order, each by its visible name, then its last control's text. */
function sheetOutline(dialog: HTMLElement): string[] {
  const body = dialog.querySelector('.options-sheet-body')
  if (!body) throw new Error('No sheet body')
  const groups = [...body.querySelectorAll<HTMLElement>('[aria-labelledby]')].map((group) => {
    const id = group.getAttribute('aria-labelledby') as string
    return document.getElementById(id)?.textContent ?? '?'
  })
  const footer = [...dialog.querySelectorAll<HTMLElement>('.options-sheet-footer button')].map(
    ({ textContent }) => textContent ?? '',
  )
  return [...groups, ...footer]
}

function buttonIn(within: ParentNode, text: string): HTMLButtonElement {
  const button = [...within.querySelectorAll<HTMLButtonElement>('button')].find(
    (each) => each.textContent === text || each.getAttribute('aria-label') === text,
  )
  if (!button) throw new Error(`No button ${text}`)
  return button
}

function radioIn(within: ParentNode, text: string): HTMLElement {
  const radio = [...within.querySelectorAll<HTMLElement>('[role="radio"]')].find(
    (each) => each.textContent === text,
  )
  if (!radio) throw new Error(`No radio ${text}`)
  return radio
}

function tableCaption(container: HTMLElement): string | null {
  return (
    container.querySelector('.summary-grid:not(.placeholders .summary-grid) table caption')
      ?.textContent ?? null
  )
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

async function pressEscape(): Promise<void> {
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
  })
  await settle()
}

async function resize(viewport: { width: number; height: number }): Promise<void> {
  await act(async () => setViewport(viewport))
  await settle()
}

describe('on a phone the chart controls open in a Chart options sheet (stillstats#572)', () => {
  test('below 40rem with the flag on, the charts card holds no toggles and no toolbar, and the first chart heading holds a button named for the grouping', async () => {
    setViewport(phone)
    optionsApi(true, { chartGrouping: 'month' })
    rendered = await renderApp(summaryAddress)
    const card = chartsCard(rendered.container)

    expect(card.querySelector('.chart-toggles')).toBeNull()
    expect(card.querySelector('.metric-charts-toolbar')).toBeNull()
    expect(card.querySelector('.metric-charts-modes')).toBeNull()
    const button = requireOptionsButton(card)
    expect(button.textContent).toBe('Monthly')
    expect(button.getAttribute('aria-label')).toBe('Chart options, Monthly')
    // On the first chart's heading row, after the heading.
    const row = button.closest('.metric-chart-heading')
    expect(row?.querySelector('h2')?.textContent).toBe('Engaged views and views')
    expect(row?.closest('.metric-chart')).toBe(card.querySelector('.metric-chart'))
  })

  test('the sheet holds Show charts, Group by and Show numbers as in that order, then Done, and a choice changes the chart behind it and the button', async () => {
    setViewport(narrowPhone)
    optionsApi(true, { chartGrouping: 'month' })
    rendered = await renderApp(summaryAddress)
    const { container } = rendered
    vi.mocked(track).mockClear()

    await click(requireOptionsButton(chartsCard(container)))
    const dialog = requireSheet()
    expect(nameOf(dialog)).toBe('Chart options')
    expect(sheetOutline(dialog)).toEqual(['Show charts', 'Group by', 'Show numbers as', 'Done'])
    expect(buttonIn(dialog, 'Close chart options')).toBeTruthy()
    expect(tableCaption(container)).toBe('Numbers by month')

    await click(radioIn(dialog, 'Quarter'))
    await click(buttonIn(dialog, 'Running total'))

    expect(tableCaption(container)).toBe('Numbers by quarter')
    expect(requireOptionsButton(chartsCard(container)).getAttribute('aria-label')).toBe(
      'Chart options, Quarterly · Running total',
    )
    expect(sheet()).not.toBeNull()
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'chart_grouping_changed', grouping: 'quarter' }],
      [{ name: 'views_chart_mode_changed', mode: 'aggregate' }],
    ])

    await click(buttonIn(dialog, 'Views'))

    expect(
      [...container.querySelectorAll('[data-card-type="charts"] .metric-chart h2')].map(
        ({ textContent }) => textContent,
      ),
    ).toContain('Views')
    expect(vi.mocked(track).mock.calls.at(-1)).toEqual([
      { name: 'chart_toggled', metric: 'views', on: true },
    ])
  })

  test('opening moves focus into the sheet, and Done, Close and Escape each close it and return focus to the button, sending nothing', async () => {
    setViewport(phone)
    const api = optionsApi(true)
    rendered = await renderApp(summaryAddress)
    const { container } = rendered
    vi.mocked(track).mockClear()
    const readsBefore = api.requests.length

    for (const close of ['Done', 'Close chart options', 'Escape']) {
      const button = requireOptionsButton(chartsCard(container))
      await click(button)
      const dialog = requireSheet()
      expect(dialog.contains(document.activeElement)).toBe(true)
      if (close === 'Escape') await pressEscape()
      else await click(buttonIn(dialog, close))
      expect(sheet()).toBeNull()
      expect(document.activeElement).toBe(requireOptionsButton(chartsCard(container)))
    }

    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(api.requests.length).toBe(readsBefore)
  })

  test("one video's sheet has Show charts and Show numbers as with no Group by, at 375 and at 320 wide", async () => {
    for (const viewport of [phone, narrowPhone]) {
      setViewport(viewport)
      optionsApi(true)
      rendered = await renderApp(videoAddress)
      const charts = rendered.container.querySelector<HTMLElement>('.metric-charts')
      if (!charts) throw new Error('No video charts')

      expect(charts.querySelector('.chart-toggles')).toBeNull()
      expect(charts.querySelector('.metric-charts-modes')).toBeNull()
      const button = requireOptionsButton(charts)
      expect(button.getAttribute('aria-label')).toBe('Chart options, Daily')
      await click(button)
      expect(sheetOutline(requireSheet())).toEqual(['Show charts', 'Show numbers as', 'Done'])
      await pressEscape()
      rendered.unmount()
      rendered = null
    }
  })

  test('the grouping and mode chosen in the sheet survive a resize across 40rem, where the toolbar takes them back', async () => {
    setViewport(phone)
    optionsApi(true)
    rendered = await renderApp(summaryAddress)
    const { container } = rendered

    await click(requireOptionsButton(chartsCard(container)))
    await click(radioIn(requireSheet(), 'Week'))
    await click(buttonIn(requireSheet(), 'Running total'))
    await click(buttonIn(requireSheet(), 'Done'))
    await resize(desktop)

    const card = chartsCard(container)
    expect(optionsButton(card)).toBeNull()
    expect(radioIn(card, 'Week').getAttribute('aria-checked')).toBe('true')
    expect(buttonIn(card, 'Running total').getAttribute('aria-pressed')).toBe('true')

    await resize(phone)

    expect(requireOptionsButton(chartsCard(container)).getAttribute('aria-label')).toBe(
      'Chart options, Weekly · Running total',
    )
  })

  test('from 40rem up with the flag on, and below it with the flag off, the charts card keeps its toggles and toolbar and has no Chart options button', async () => {
    // The proof first, so the parity below cannot pass on a build that never takes the sheet.
    setViewport(phone)
    optionsApi(true)
    rendered = await renderApp(summaryAddress)
    expect(optionsButton(chartsCard(rendered.container))).not.toBeNull()
    rendered.unmount()
    rendered = null

    for (const [viewport, flag] of [
      [desktop, true],
      [phone, false],
    ] as const) {
      setViewport(viewport)
      optionsApi(flag)
      rendered = await renderApp(summaryAddress)
      const card = chartsCard(rendered.container)

      expect(optionsButton(card)).toBeNull()
      expect(card.querySelector('.chart-toggles')).not.toBeNull()
      expect(card.querySelector('.metric-charts-toolbar')).not.toBeNull()
      expect(radioIn(card, 'Quarter')).toBeTruthy()
      rendered.unmount()
      rendered = null
    }
  })

  test('turning the first chart off in the sheet, and then the last, keeps the sheet open with focus on the pressed toggle', async () => {
    setViewport(phone)
    optionsApi(true, { chartChoice: ['watchTime', 'views'] })
    rendered = await renderApp(summaryAddress)
    const { container } = rendered
    const headings = () =>
      [...chartsCard(container).querySelectorAll('.metric-chart h2')].map(
        ({ textContent }) => textContent,
      )
    expect(headings()).toEqual(['Watch hours', 'Views'])

    await click(requireOptionsButton(chartsCard(container)))
    const watchHours = buttonIn(requireSheet(), 'Watch hours')
    await act(async () => watchHours.focus())
    await click(watchHours)

    expect(headings()).toEqual(['Views'])
    expect(sheet()).not.toBeNull()
    expect(document.activeElement).toBe(buttonIn(requireSheet(), 'Watch hours'))

    const views = buttonIn(requireSheet(), 'Views')
    await act(async () => views.focus())
    await click(views)

    expect(headings()).toEqual([])
    expect(sheet()).not.toBeNull()
    expect(document.activeElement).toBe(buttonIn(requireSheet(), 'Views'))

    await click(buttonIn(requireSheet(), 'Done'))
    expect(document.activeElement).toBe(requireOptionsButton(chartsCard(container)))
  })

  test('with every chart turned off on a phone, the button sits on its own row over the empty line, and the sheet can turn a chart back on', async () => {
    setViewport(phone)
    optionsApi(true, { chartChoice: [] })
    rendered = await renderApp(summaryAddress)
    const { container } = rendered
    const card = chartsCard(container)

    expect(card.querySelector('.metric-chart')).toBeNull()
    const button = requireOptionsButton(card)
    expect(button.closest('.metric-charts-options')).not.toBeNull()

    await click(button)
    await click(buttonIn(requireSheet(), 'Watch hours'))

    expect(
      [...chartsCard(container).querySelectorAll('.metric-chart h2')].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(['Watch hours'])
  })
})

test.for([true, false])(
  'Average viewed on a phone with release_average_viewed %s (stillstats#635)',
  async (on) => {
    setViewport(phone)
    const api = optionsApi(true, {
      layout: appliedCopyOf('everything', new Set()),
      chartChoice: ['averageViewPercentage'],
    })
    api.clientSettings = {
      ...api.clientSettings,
      flags: {
        release_average_viewed: on,
        release_phone_controls: true,
        release_phone_retention: true,
      },
    }
    api.summaryAverageViewPercentage = { all: 122 }
    api.summaryDays = api.summaryDays.map((day) => ({ ...day, averageViewPercentage: 122 }))
    rendered = await renderApp(summaryAddress)
    const { container } = rendered
    const card = chartsCard(container)
    const grid = card.parentElement
    if (!grid) throw new Error('Missing summary grid')
    expect(grid.firstElementChild?.getAttribute('data-card-type')).toBe(
      on ? 'averageViewPercentage' : 'engagedViews',
    )
    expect(card.querySelector('h2')?.textContent).toBe(
      on ? 'Average viewed' : 'Engaged views and views',
    )
    await click(requireOptionsButton(card))
    const dialog = requireSheet()
    if (!on) {
      expect(dialog.textContent).not.toContain('Average viewed')
      expect(grid.querySelector('[data-card-type="averageViewPercentage"]')).toBeNull()
      await click(buttonIn(dialog, 'Views'))
      await click(buttonIn(dialog, 'Done'))
      expect(
        api.requests
          .filter(({ method, path }) => method === 'PUT' && path === '/api/me/preferences')
          .at(-1)?.body,
      ).toEqual({ chartChoice: ['views', 'averageViewPercentage'] })
      return
    }
    expect(sheetOutline(dialog)).not.toContain('Show numbers as')
    await click(buttonIn(dialog, 'Views'))
    await click(buttonIn(dialog, 'Average viewed'))
    await click(buttonIn(dialog, 'Done'))
    expect(
      grid.querySelector('.summary-add-chart ~ [data-card-type="averageViewPercentage"]'),
    ).not.toBeNull()
    await click(buttonIn(grid, 'Average viewed'))
    expect([...card.querySelectorAll('h2')].map((each) => each.textContent)).toEqual([
      'Views',
      'Average viewed',
    ])
  },
)
