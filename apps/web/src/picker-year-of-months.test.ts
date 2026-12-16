// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom lays nothing out, so where the year of months sits
// beside Recent on desktop and below it on a phone, that its four columns fit, and the order a
// real Tab takes through the arrows, cells and year buttons are checked in the headless Chrome
// walk (`pnpm test:browser`). VoiceOver on macOS and iOS is Nick's check.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  click,
  dateRangeTriggerIn,
  fakeChannel,
  pickerApi,
  pickerDialog,
  type RenderedApp,
  readerLocale,
  renderApp,
  requirePickerDialog,
  requirePickerField,
  settle,
} from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

async function openPicker(): Promise<HTMLElement> {
  await click(requirePickerField())
  return requirePickerDialog()
}

function textOf(element: Element | null | undefined): string | null {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? null
}

function yearSection(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"] [data-slot="picker-year"]')
}

function shownYear(): string | null {
  return textOf(yearSection()?.querySelector('[data-slot="picker-year-heading"]'))
}

function arrow(name: 'Previous year' | 'Next year'): HTMLButtonElement {
  const found = yearSection()?.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
  if (!found) throw new Error(`No ${name} button`)
  return found
}

function isUnavailable(button: HTMLButtonElement): boolean {
  return button.disabled || button.getAttribute('aria-disabled') === 'true'
}

interface Cell {
  label: string | null
  dates: string | null
  name: string | null
  disabled: boolean
  pressed: boolean
  checked: boolean
}

function cellOf(button: HTMLButtonElement, labelSlot: string, datesSlot: string): Cell {
  return {
    label: textOf(button.querySelector(`[data-slot="${labelSlot}"]`)),
    dates: textOf(button.querySelector(`[data-slot="${datesSlot}"]`)),
    name: button.getAttribute('aria-label'),
    disabled: isUnavailable(button),
    pressed: button.getAttribute('aria-pressed') === 'true',
    checked: button.querySelector('[data-slot="picker-check"] svg') !== null,
  }
}

function monthButtons(): HTMLButtonElement[] {
  return [
    ...(yearSection()?.querySelectorAll<HTMLButtonElement>('[data-slot="picker-months"] button') ??
      []),
  ]
}

function months(): Cell[] {
  return monthButtons().map((button) => cellOf(button, 'picker-month-label', 'picker-month-dates'))
}

function monthButton(label: string): HTMLButtonElement {
  const found = monthButtons().find(
    (button) => textOf(button.querySelector('[data-slot="picker-month-label"]')) === label,
  )
  if (!found) throw new Error(`No month cell ${label}`)
  return found
}

function yearButtonElements(): HTMLButtonElement[] {
  return [
    ...(yearSection()?.querySelectorAll<HTMLButtonElement>(
      '[data-slot="picker-year-buttons"] button',
    ) ?? []),
  ]
}

function yearButtons(): Cell[] {
  return yearButtonElements().map((button) =>
    cellOf(button, 'picker-year-label', 'picker-year-dates'),
  )
}

function yearButton(label: string): HTMLButtonElement {
  const found = yearButtonElements().find(
    (button) => textOf(button.querySelector('[data-slot="picker-year-label"]')) === label,
  )
  if (!found) throw new Error(`No year button ${label}`)
  return found
}

/** The visible text of each enabled month cell, its name and dates when partial. */
function enabledMonths(): Pick<Cell, 'label' | 'dates' | 'name'>[] {
  return months()
    .filter(({ disabled }) => !disabled)
    .map(({ label, dates, name }) => ({ label, dates, name }))
}

function yearButtonTexts(): Pick<Cell, 'label' | 'dates' | 'name'>[] {
  return yearButtons().map(({ label, dates, name }) => ({ label, dates, name }))
}

const wholeMonths2026 = [
  ['Jan', 'January 2026'],
  ['Feb', 'February 2026'],
  ['Mar', 'March 2026'],
  ['Apr', 'April 2026'],
  ['May', 'May 2026'],
  ['Jun', 'June 2026'],
  ['Jul', 'July 2026'],
  ['Aug', 'August 2026'],
  ['Sept', 'September 2026'],
  ['Oct', 'October 2026'],
  ['Nov', 'November 2026'],
].map(([label, name]) => ({ label, dates: null, name }))

describe("the picker's year of months (stillstats#499)", () => {
  test('release_date_range_picker gates the year of months: on, the picker holds the year and its months; off, the page shows no year of months', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    await openPicker()
    expect(shownYear()).toBe('2026')
    expect(monthButtons().length).toBe(12)
    rendered.unmount()
    rendered = null

    pickerApi(false, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    expect(dateRangeTriggerIn(rendered.container)).toBeNull()
    expect(document.querySelector('[data-slot="picker-year"]')).toBeNull()
    expect(document.querySelector('button[aria-label="Previous year"]')).toBeNull()
  })

  test('with data through 12 December 2026 for a channel created in 2022 the grid opens on 2026, December shows 1 to 12, and the buttons are 2026 to date, spoken by its name then its dates, 2025 and 2024', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    await openPicker()

    expect(shownYear()).toBe('2026')
    expect(enabledMonths()).toEqual([
      ...wholeMonths2026,
      { label: 'Dec', dates: '1 to 12', name: '1 to 12 December 2026' },
    ])
    expect(yearButtonTexts()).toEqual([
      {
        label: '2026 to date',
        dates: '1 Jan to 12 Dec',
        name: '2026 to date, 1 January to 12 December 2026',
      },
      { label: '2025', dates: null, name: 'All of 2025' },
      { label: '2024', dates: null, name: 'All of 2024' },
    ])
    expect(isUnavailable(arrow('Next year'))).toBe(true)
    expect(isUnavailable(arrow('Previous year'))).toBe(false)
  })

  test('the year arrows browse without a read, an event or a change of address', async () => {
    readerLocale('en-GB')
    const api = pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last90')
    vi.mocked(track).mockClear()
    const pushState = vi.spyOn(window.history, 'pushState')
    const replaceState = vi.spyOn(window.history, 'replaceState')
    await openPicker()
    const readsBefore = api.requests.length

    await click(arrow('Previous year'))

    expect(shownYear()).toBe('2025')
    expect(months().every(({ disabled, dates }) => !disabled && dates === null)).toBe(true)
    expect(yearButtonTexts()).toEqual([
      {
        label: '2026 to date',
        dates: '1 Jan to 12 Dec',
        name: '2026 to date, 1 January to 12 December 2026',
      },
      { label: '2025', dates: null, name: 'All of 2025' },
      { label: '2024', dates: null, name: 'All of 2024' },
    ])

    await click(arrow('Next year'))
    expect(shownYear()).toBe('2026')

    expect(window.location.search).toBe('?window=last90')
    expect(pushState).not.toHaveBeenCalled()
    expect(replaceState).not.toHaveBeenCalled()
    expect(api.requests.length).toBe(readsBefore)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  test('November applies at once: it writes its custom range address once, sends the window change, closes the picker and names November 2026 in the field', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    vi.mocked(track).mockClear()
    const pushState = vi.spyOn(window.history, 'pushState')
    await openPicker()

    await click(monthButton('Nov'))

    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(window.location.search).toBe('?window=custom&from=2026-11-01&to=2026-11-30')
    expect(pushState).toHaveBeenCalledTimes(1)
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_window_changed', window: 'custom', days: 30 }],
    ])
    expect(document.activeElement).toBe(requirePickerField())
    expect(requirePickerField().textContent?.trim()).toBe('November 2026')
    expect(requirePickerField().getAttribute('aria-label')).toBe('Date range, November 2026')
  })

  test('December to date writes the last processed day as its end, and a year button writes the whole year and names it by number', async () => {
    // The field leaves out the year of a range that ends in the current year, so today is pinned.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')

    await openPicker()
    await click(monthButton('Dec'))
    expect(window.location.search).toBe('?window=custom&from=2026-12-01&to=2026-12-12')
    expect(requirePickerField().textContent?.trim()).toBe('1 Dec to 12 Dec')

    await openPicker()
    await click(yearButton('2025'))
    expect(window.location.search).toBe('?window=custom&from=2025-01-01&to=2025-12-31')
    expect(requirePickerField().textContent?.trim()).toBe('2025')
    expect(requirePickerField().getAttribute('aria-label')).toBe('Date range, 2025')
  })

  test("a month takes the custom range's navigation: the list goes to its first page, a video's detail keeps its page, and Audience keeps the list's window to return to", async () => {
    readerLocale('en-GB')
    const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' }
    const api = pickerApi(true, bounds)
    api.pageCount = 3
    rendered = await renderApp('?window=last28&page=2')
    await openPicker()
    await click(monthButton('Nov'))
    expect(window.location.search).toBe('?window=custom&from=2026-11-01&to=2026-11-30')
    rendered.unmount()
    rendered = null

    pickerApi(true, bounds).pageCount = 3
    rendered = await renderApp('videos/video-1?window=last28&page=2')
    await openPicker()
    await click(monthButton('Nov'))
    expect(rendered.address()).toBe(
      'videos/video-1?window=custom&from=2026-11-01&to=2026-11-30&page=2',
    )
    rendered.unmount()
    rendered = null

    pickerApi(true, bounds)
    rendered = await renderApp('audience?window=last28')
    await openPicker()
    await click(monthButton('Nov'))
    expect(rendered.address()).toBe(
      'audience?window=custom&from=2026-11-01&to=2026-11-30&listWindow=last28',
    )
  })

  test('a channel created on 8 December 2026 gets December as 8 to 12 alone, with no November, no year button for 2026 and no 2025', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2026-12-08' })
    rendered = await renderApp('?window=last28')
    await openPicker()

    expect(shownYear()).toBe('2026')
    expect(enabledMonths()).toEqual([
      { label: 'Dec', dates: '8 to 12', name: '8 to 12 December 2026' },
    ])
    expect(months().find(({ label }) => label === 'Nov')?.disabled).toBe(true)
    expect(yearButtons()).toEqual([])
    expect(isUnavailable(arrow('Previous year'))).toBe(true)
  })

  test('browsed back to its first year, a channel created on 3 May 2022 keeps 2026 to date, 2025 and 2024 one press away under Part of 2022, spoken by its name then its dates, and browsed forward again the extra row goes', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    await openPicker()
    const latestThree = [
      {
        label: '2026 to date',
        dates: '1 Jan to 12 Dec',
        name: '2026 to date, 1 January to 12 December 2026',
      },
      { label: '2025', dates: null, name: 'All of 2025' },
      { label: '2024', dates: null, name: 'All of 2024' },
    ]

    await click(arrow('Previous year'))
    await click(arrow('Previous year'))
    expect(shownYear()).toBe('2024')
    expect(yearButtonTexts()).toEqual(latestThree)

    await click(arrow('Previous year'))
    expect(shownYear()).toBe('2023')
    expect(yearButtonTexts()).toEqual([
      { label: 'All of 2023', dates: '1 Jan to 31 Dec', name: 'All of 2023' },
      ...latestThree,
    ])

    await click(arrow('Previous year'))
    await click(arrow('Previous year'))
    expect(shownYear()).toBe('2022')
    expect(months().map(({ disabled }) => disabled)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ])
    expect(enabledMonths()[0]).toEqual({ label: 'May', dates: '3 to 31', name: '3 to 31 May 2022' })
    expect(yearButtonTexts()).toEqual([
      {
        label: 'Part of 2022',
        dates: '3 May to 31 Dec',
        name: 'Part of 2022, 3 May to 31 December 2022',
      },
      ...latestThree,
    ])
    expect(isUnavailable(arrow('Previous year'))).toBe(true)

    await click(yearButton('2024'))
    expect(window.location.search).toBe('?window=custom&from=2024-01-01&to=2024-12-31')
    await openPicker()
    expect(shownYear()).toBe('2024')
    expect(
      yearButtons()
        .filter(({ checked }) => checked)
        .map(({ label }) => label),
    ).toEqual(['2024'])
    rendered.unmount()
    rendered = null

    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    await openPicker()
    for (let step = 0; step < 4; step += 1) await click(arrow('Previous year'))
    expect(shownYear()).toBe('2022')
    for (const [year, buttons] of [
      ['2023', 4],
      ['2024', 3],
      ['2025', 3],
      ['2026', 3],
    ] as const) {
      await click(arrow('Next year'))
      expect(shownYear()).toBe(year)
      expect(yearButtonTexts().length).toBe(buttons)
      expect(yearButtonTexts().slice(-3)).toEqual(latestThree)
    }
  })

  test('on 2 January with data through 30 December the grid still shows 2026 with December through the 30th, and January waits', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-02T12:00:00Z'))
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-30', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    await openPicker()

    expect(shownYear()).toBe('2026')
    expect(enabledMonths().at(-1)).toEqual({
      label: 'Dec',
      dates: '1 to 30',
      name: '1 to 30 December 2026',
    })
    expect(yearButtonTexts()[0]).toEqual({
      label: '2026 to date',
      dates: '1 Jan to 30 Dec',
      name: '2026 to date, 1 January to 30 December 2026',
    })
    expect(isUnavailable(arrow('Next year'))).toBe(true)
  })

  test('when January and the year to date cover the same days, January stays and the year button goes', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2027-01-03', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    await openPicker()

    expect(shownYear()).toBe('2027')
    expect(enabledMonths()).toEqual([
      { label: 'Jan', dates: '1 to 3', name: '1 to 3 January 2027' },
    ])
    expect(yearButtonTexts()).toEqual([
      { label: '2026', dates: null, name: 'All of 2026' },
      { label: '2025', dates: null, name: 'All of 2025' },
    ])
  })

  test('a channel created after its last processed day, and a picker before the bounds land, show no year of months', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' })
    rendered = await renderApp('?window=last28')
    await openPicker()
    expect(document.querySelector('[role="dialog"] [data-slot="picker-recent"]')).not.toBeNull()
    expect(yearSection()).toBeNull()
    rendered.unmount()
    rendered = null

    const api = pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    const summary = api.hold('GET /api/channels/c-1/summary')
    const videos = api.hold('GET /api/channels/c-1/videos')
    rendered = await renderApp('?window=last28')
    await openPicker()
    expect(yearSection()).toBeNull()
    summary.release()
    videos.release()
    await settle()
    expect(shownYear()).toBe('2026')
  })

  test('with no creation day the earlier years stay open, as the Calendar leaves its lower bound open, and the latest three stay under the year on view', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: null })
    rendered = await renderApp('?window=last28')
    await openPicker()
    for (let step = 0; step < 10; step += 1) await click(arrow('Previous year'))

    expect(shownYear()).toBe('2016')
    expect(isUnavailable(arrow('Previous year'))).toBe(false)
    expect(yearButtonTexts()).toEqual([
      { label: 'All of 2016', dates: '1 Jan to 31 Dec', name: 'All of 2016' },
      {
        label: '2026 to date',
        dates: '1 Jan to 12 Dec',
        name: '2026 to date, 1 January to 12 December 2026',
      },
      { label: '2025', dates: null, name: 'All of 2025' },
      { label: '2024', dates: null, name: 'All of 2024' },
    ])
  })
})

describe('naming what is pinned (stillstats#499)', () => {
  test('a custom range of 1 to 30 November picked in the Calendar checks November and focuses it on reopening', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last28')
    const picker = await openPicker()
    const customAction = [...picker.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => textOf(button) === 'Custom range',
    )
    if (!customAction) throw new Error('No Custom range action')
    await click(customAction)
    for (const day of ['2026-11-01', '2026-11-30']) {
      const button = picker.querySelector<HTMLButtonElement>(`button[data-day="${day}"]`)
      if (!button) throw new Error(`No ${day} day button`)
      await click(button)
    }
    const apply = [...picker.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => textOf(button) === 'Apply',
    )
    if (!apply) throw new Error('No Apply button')
    await click(apply)
    expect(window.location.search).toBe('?window=custom&from=2026-11-01&to=2026-11-30')
    expect(requirePickerField().textContent?.trim()).toBe('November 2026')

    await openPicker()
    const checked = months().filter(({ pressed, checked }) => pressed && checked)
    expect(checked.map(({ name }) => name)).toEqual(['November 2026'])
    expect(document.activeElement).toBe(monthButton('Nov'))
  })

  test('reopening on a pinned month or year opens on its year with it checked, and any other range opens on the year of the last processed day', async () => {
    readerLocale('en-GB')
    const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' }
    pickerApi(true, bounds)
    rendered = await renderApp('?window=custom&from=2024-11-01&to=2024-11-30')
    await openPicker()
    expect(shownYear()).toBe('2024')
    expect(
      months()
        .filter(({ pressed }) => pressed)
        .map(({ name }) => name),
    ).toEqual(['November 2024'])
    rendered.unmount()
    rendered = null

    pickerApi(true, bounds)
    rendered = await renderApp('?window=custom&from=2023-01-01&to=2023-12-31')
    expect(requirePickerField().textContent?.trim()).toBe('2023')
    await openPicker()
    expect(shownYear()).toBe('2023')
    expect(
      yearButtons()
        .filter(({ checked }) => checked)
        .map(({ label }) => label),
    ).toEqual(['All of 2023'])
    rendered.unmount()
    rendered = null

    pickerApi(true, bounds)
    rendered = await renderApp('?window=custom&from=2024-11-02&to=2024-11-30')
    await openPicker()
    expect(shownYear()).toBe('2026')
    expect(months().some(({ pressed }) => pressed)).toBe(false)
  })

  test('a month or a year that pins the range carries the only check, Custom range carries it for any other range, and a year browsed away from the pinned one shows none', async () => {
    readerLocale('en-GB')
    const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' }
    const pressed = () =>
      [
        ...requirePickerDialog().querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]'),
      ].map((button) => button.getAttribute('aria-label') ?? textOf(button))
    const checks = () => requirePickerDialog().querySelectorAll('.date-picker-check svg').length

    pickerApi(true, bounds)
    rendered = await renderApp('?window=custom&from=2026-11-01&to=2026-11-30')
    await openPicker()
    expect(pressed()).toEqual(['November 2026'])
    expect(checks()).toBe(1)
    await click(arrow('Previous year'))
    expect(pressed()).toEqual([])
    expect(checks()).toBe(0)
    rendered.unmount()
    rendered = null

    pickerApi(true, bounds)
    rendered = await renderApp('?window=custom&from=2023-01-01&to=2023-12-31')
    await openPicker()
    expect(pressed()).toEqual(['All of 2023'])
    expect(checks()).toBe(1)
    rendered.unmount()
    rendered = null

    pickerApi(true, bounds)
    rendered = await renderApp('?window=custom&from=2024-11-02&to=2024-11-30')
    await openPicker()
    expect(pressed()).toEqual(['Custom range'])
    expect(checks()).toBe(1)
  })

  test("a change of channel drops the old channel's bounds: the year of months waits for the new channel's", async () => {
    readerLocale('en-GB')
    const api = pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' })
    const secondChannel = { ...fakeChannel, id: 'c-2', title: 'Second channel' }
    api.channels = [fakeChannel, secondChannel]
    let releaseSecond: () => void = () => {}
    const secondHeld = new Promise<void>((resolve) => {
      releaseSecond = resolve
    })
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
      const url = new URL(input, 'http://localhost')
      if (url.pathname.startsWith(`/api/channels/${secondChannel.id}/`)) {
        await secondHeld
        const path = url.pathname.replace(`/${secondChannel.id}/`, `/${fakeChannel.id}/`)
        const response = await inner(`${path}${url.search}`, init)
        const answer = { ...(await response.json()), creationDay: '2026-12-08' }
        return { ok: response.ok, status: response.status, json: async () => answer } as Response
      }
      return inner(input, init)
    })
    rendered = await renderApp(`?channel=${fakeChannel.id}&window=last28`)
    await openPicker()
    expect(months().find(({ label }) => label === 'Nov')?.disabled).toBe(false)
    const close = requirePickerDialog().querySelector<HTMLButtonElement>(
      'button[aria-label="Close date range"]',
    )
    if (!close) throw new Error('No Close button')
    await click(close)

    await act(async () => {
      window.history.pushState(null, '', `/?channel=${secondChannel.id}&window=last28`)
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
    expect(rendered.address()).toBe(`?channel=${secondChannel.id}`)
    await openPicker()
    expect(yearSection()).toBeNull()

    releaseSecond()
    await settle()
    expect(months().find(({ label }) => label === 'Nov')?.disabled).toBe(true)
    expect(enabledMonths()).toEqual([
      { label: 'Dec', dates: '8 to 12', name: '8 to 12 December 2026' },
    ])
  })
})

describe('view changes under an open picker (stillstats#521)', () => {
  test('browser Back then Forward under an open picker leaves it closed and resets the browsed year on next open', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
    rendered = await renderApp('?window=last7')

    const firstOpen = await openPicker()
    const last28 = [...firstOpen.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => textOf(button.querySelector('[data-slot="picker-row-label"]')) === 'Last 28 days',
    )
    if (!last28) throw new Error('No Last 28 days button')
    await click(last28)
    expect(window.location.search).toBe('')
    expect(pickerDialog()).toBeNull()

    const dialog = await openPicker()
    await click(arrow('Previous year'))
    await click(arrow('Previous year'))
    expect(shownYear()).toBe('2024')

    // Moving to Custom range and back inside the same open session keeps the browsed year.
    const customAction = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => textOf(button) === 'Custom range',
    )
    if (!customAction) throw new Error('No Custom range action')
    await click(customAction)
    const back = dialog.querySelector<HTMLButtonElement>('button[aria-label="Back to date ranges"]')
    if (!back) throw new Error('No Back to date ranges button')
    await click(back)
    expect(shownYear()).toBe('2024')

    await act(async () => {
      window.history.replaceState(null, '', '/?window=last7')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
    expect(pickerDialog()).toBeNull()

    await act(async () => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await settle()
    expect(pickerDialog()).toBeNull()
    expect(requirePickerField().getAttribute('aria-expanded')).toBe('false')

    await openPicker()
    expect(shownYear()).toBe('2026')
  })
})
