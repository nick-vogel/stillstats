// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom lays nothing out and has no real VoiceOver, so
// panel/sheet geometry at 1440x900, 375x812 and 375x667 and real keyboard focus traversal are
// checked in the headless Chrome walk, and VoiceOver on macOS and iOS is Nick's check.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  dateRangeTriggerIn,
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
  withDateRangePicker,
} from './fake-api.ts'
import { revenueOnlySaved } from './layout-seeds.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

function setViewport(size: { width: number; height: number }): void {
  const happyWindow = window as unknown as {
    happyDOM?: { setViewport: (next: { width: number; height: number }) => void }
  }
  happyWindow.happyDOM?.setViewport(size)
}

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function readerLocale(locale: string): void {
  const NativeDateTimeFormat = Intl.DateTimeFormat
  class ReaderDateTimeFormat extends NativeDateTimeFormat {
    constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      super(locales ?? locale, options)
    }
  }
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    ReaderDateTimeFormat as unknown as typeof Intl.DateTimeFormat,
  )
  const nativeToLocaleDateString = Date.prototype.toLocaleDateString
  vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (
    this: Date,
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions,
  ) {
    return nativeToLocaleDateString.call(this, locales ?? locale, options)
  })
}

function pickerApi(
  on: boolean,
  bounds: { lastProcessedDay: string; creationDay: string } = {
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
  },
  preferences = {},
): FakeApi {
  const api = installFakeApi(preferences)
  api.lastProcessedDay = bounds.lastProcessedDay
  api.creationDay = bounds.creationDay
  return withDateRangePicker(api, on)
}

function pickerField(): HTMLButtonElement | null {
  return rendered ? dateRangeTriggerIn(rendered.container) : null
}

function requirePickerField(): HTMLButtonElement {
  const field = pickerField()
  if (!field) throw new Error('No Date range picker trigger')
  return field
}

function pickerDialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

function requirePickerDialog(): HTMLElement {
  const dialog = pickerDialog()
  if (!dialog) throw new Error('No Date range picker dialog')
  return dialog
}

function buttonByLabel(root: ParentNode, textOrLabel: string): HTMLButtonElement {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button')]
  const found = buttons.find(
    (button) =>
      button.getAttribute('aria-label') === textOrLabel ||
      button.textContent?.replace(/\s+/g, ' ').trim() === textOrLabel ||
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() === textOrLabel,
  )
  if (!found) {
    throw new Error(
      `No button matching "${textOrLabel}" among: ${buttons
        .map((b) => JSON.stringify(b.getAttribute('aria-label') ?? b.textContent?.trim()))
        .join(', ')}`,
    )
  }
  return found
}

function actionLabelsOf(dialog: ParentNode): string[] {
  return [...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-actions"] button')].map(
    (button) => button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ?? '',
  )
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click()
  })
  await settle()
}

describe('the date range picker (stillstats#498)', () => {
  test('release_date_range_picker gates the picker against the native select', async () => {
    readerLocale('en-GB')
    pickerApi(true)
    rendered = await renderApp('?window=last28')

    // Flag on: field button, no native select for Date range.
    expect(rendered.container.querySelector('.controls-bar select')).toBeNull()
    const field = pickerField()
    expect(field).not.toBeNull()
    expect(field?.textContent?.trim()).toBe('Last 28 days')
    expect(field?.getAttribute('aria-label')).toBe('Date range, Last 28 days')
    expect(field?.getAttribute('aria-expanded')).toBe('false')

    rendered.unmount()
    rendered = null

    // Flag off: the native select as at the tip.
    pickerApi(false)
    rendered = await renderApp('?window=last28')
    expect(pickerField()).toBeNull()
    const select = rendered.container.querySelector<HTMLSelectElement>('.controls-bar select')
    expect(select).not.toBeNull()
    expect(select?.value).toBe('last28')
  })

  test('Recent lists the rolling ranges and Lifetime in order with their dates, full spoken names, check and pressed state through 12 December 2026', async () => {
    readerLocale('en-GB')
    pickerApi(true)
    rendered = await renderApp('?window=last28')
    const field = requirePickerField()

    await click(field)

    const dialog = requirePickerDialog()
    expect(field.getAttribute('aria-expanded')).toBe('true')
    expect(dialog.textContent).toContain('Data through 12 December 2026')

    const recentGroup = dialog.querySelector('[data-slot="picker-recent"]')
    const recentRows = [...(recentGroup?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    expect(
      recentRows.map((row) => ({
        label: row.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim(),
        dates: row.querySelector('[data-slot="picker-row-dates"]')?.textContent?.trim() ?? null,
        ariaLabel: row.getAttribute('aria-label'),
        pressed: row.getAttribute('aria-pressed'),
        checked: Boolean(row.querySelector('.date-picker-check svg')),
      })),
    ).toEqual([
      {
        label: 'Last 7 days',
        dates: '6 to 12 Dec',
        ariaLabel: 'Last 7 days, 6 to 12 December 2026',
        pressed: 'false',
        checked: false,
      },
      {
        label: 'Last 28 days',
        dates: '15 Nov to 12 Dec',
        ariaLabel: 'Last 28 days, 15 November to 12 December 2026',
        pressed: 'true',
        checked: true,
      },
      {
        label: 'Last 90 days',
        dates: '14 Sept to 12 Dec',
        ariaLabel: 'Last 90 days, 14 September to 12 December 2026',
        pressed: 'false',
        checked: false,
      },
      {
        label: 'Last 12 months',
        dates: 'From 13 Dec 2025',
        ariaLabel: 'Last 12 months, From 13 December 2025',
        pressed: 'false',
        checked: false,
      },
      {
        label: 'Last 24 months',
        dates: 'From 13 Dec 2024',
        ariaLabel: 'Last 24 months, From 13 December 2024',
        pressed: 'false',
        checked: false,
      },
      {
        label: 'Lifetime',
        dates: null,
        ariaLabel: null,
        pressed: 'false',
        checked: false,
      },
    ])
  })

  test('opening the picker moves focus to the selected row', async () => {
    readerLocale('en-GB')
    pickerApi(true)
    rendered = await renderApp('?window=last28')

    await click(requirePickerField())

    const dialog = requirePickerDialog()
    expect(document.activeElement).toBe(buttonByLabel(dialog, 'Last 28 days'))
  })

  test('a Recent row applies at once, writes the address once, sends video_window_changed and returns focus to the field; opening and Back make no read', async () => {
    readerLocale('en-GB')
    const api = pickerApi(true)
    rendered = await renderApp('?window=last28')
    vi.mocked(track).mockClear()
    const readsBeforeOpen = api.requests.length
    const pushState = vi.spyOn(window.history, 'pushState')
    const replaceState = vi.spyOn(window.history, 'replaceState')

    const field = requirePickerField()
    await click(field)
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])

    // Open Custom range and press Back: no reads, no tracking, focus returns to Custom range.
    const dialog = requirePickerDialog()
    await click(buttonByLabel(dialog, 'Custom range'))
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])

    await click(buttonByLabel(dialog, 'Back to date ranges'))
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(document.activeElement).toBe(buttonByLabel(dialog, 'Custom range'))

    // Choose Last 12 months: closes, writes address once, sends event, returns focus to field.
    await click(buttonByLabel(dialog, 'Last 12 months'))
    expect(pickerDialog()).toBeNull()
    expect(window.location.search).toBe('?window=last12months')
    expect(pushState).toHaveBeenCalledTimes(1)
    expect(replaceState).not.toHaveBeenCalled()
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_window_changed', window: 'last12months' }],
    ])
    expect(document.activeElement).toBe(pickerField())
    expect(pickerField()?.textContent?.trim()).toBe('Last 12 months')
  })

  test('each screen keeps its choices: Audience hides Lifetime and After publish, Revenue only hides After publish unless active, and video detail shows all', async () => {
    readerLocale('en-GB')
    // Audience: neither Lifetime nor After publish, and still shows Data through once bounds land.
    pickerApi(true)
    rendered = await renderApp('audience?window=last28')
    await click(requirePickerField())
    let dialog = requirePickerDialog()
    expect(dialog.textContent).toContain('Data through 12 December 2026')
    const audienceLabels = [
      ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-recent"] button'),
    ].map((row) => row.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim())
    expect(audienceLabels).toEqual([
      'Last 7 days',
      'Last 28 days',
      'Last 90 days',
      'Last 12 months',
      'Last 24 months',
    ])
    expect(dialog.textContent).not.toContain('Lifetime')
    expect(actionLabelsOf(dialog)).toEqual(['Custom range'])
    rendered.unmount()
    rendered = null

    // Channel screen without engaged views (Revenue only): Lifetime present, After publish absent.
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, revenueOnlySaved)
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(dialog.textContent).toContain('Lifetime')
    expect(actionLabelsOf(dialog)).toEqual(['Custom range'])
    rendered.unmount()
    rendered = null

    // Channel screen without engaged views, with a window after publish already in the address: After publish is kept.
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, revenueOnlySaved)
    rendered = await renderApp('?window=first7')
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(buttonByLabel(dialog, 'First 7 days after publish').getAttribute('aria-pressed')).toBe(
      'true',
    )
    rendered.unmount()
    rendered = null

    // Video detail: offers everything (even with Revenue only layout).
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, revenueOnlySaved)
    rendered = await renderApp('videos/video-1?window=last28')
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(dialog.textContent).toContain('Data through 12 December 2026')
    expect(dialog.textContent).toContain('Lifetime')
    expect(actionLabelsOf(dialog)).toEqual(['Custom range', 'After publish'])
  })

  test('reopening with First 28 days after publish selected opens After publish with it checked and focused, and picking another applies at once', async () => {
    readerLocale('en-GB')
    const api = pickerApi(true)
    rendered = await renderApp('?window=first28')
    vi.mocked(track).mockClear()
    const readsBeforeOpen = api.requests.length

    expect(pickerField()?.textContent?.trim()).toBe('First 28 days after publish')
    expect(pickerField()?.getAttribute('aria-label')).toBe(
      'Date range, First 28 days after publish',
    )

    await click(requirePickerField())
    const dialog = requirePickerDialog()
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(dialog.textContent).toContain('After publish')
    expect(dialog.textContent).toContain('Day one is the day each video was published.')

    const first28 = buttonByLabel(dialog, 'First 28 days after publish')
    expect(first28.getAttribute('aria-pressed')).toBe('true')
    expect(first28.querySelector('.date-picker-check svg')).not.toBeNull()
    expect(document.activeElement).toBe(first28)

    // Back returns to main view with focus on After publish.
    await click(buttonByLabel(dialog, 'Back to date ranges'))
    const afterPublishAction = buttonByLabel(dialog, 'After publish')
    expect(document.activeElement).toBe(afterPublishAction)
    expect(afterPublishAction.getAttribute('aria-pressed')).toBe('true')
    expect(afterPublishAction.querySelector('.date-picker-check svg')).not.toBeNull()
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])

    // Re-enter After publish and pick Publish day.
    await click(afterPublishAction)
    expect(vi.mocked(track).mock.calls).toEqual([])
    await click(buttonByLabel(dialog, 'Publish day'))

    expect(pickerDialog()).toBeNull()
    expect(window.location.search).toBe('?window=first1')
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_window_changed', window: 'first1' }],
    ])
    expect(document.activeElement).toBe(pickerField())
  })

  test('Custom range shows the day count, "Pick an end day." after one tap, applies the range and updates the field', async () => {
    readerLocale('en-GB')
    const api = pickerApi(true)
    rendered = await renderApp('?window=custom&from=2026-11-01&to=2026-11-30')
    vi.mocked(track).mockClear()

    // Field displays compact dates visually and full dates in its spoken name, with no separate compact button.
    const field = requirePickerField()
    expect(field.textContent?.trim()).toBe('1 Nov to 30 Nov')
    expect(field.getAttribute('aria-label')).toBe('Date range, 1 to 30 November 2026')
    expect(
      rendered.container.querySelector('.controls-bar button[aria-label^="Custom range,"]'),
    ).toBeNull()

    const readsBeforeOpen = api.requests.length
    await click(field)
    const dialog = requirePickerDialog()
    const customAction = buttonByLabel(dialog, 'Custom range')
    expect(customAction.getAttribute('aria-pressed')).toBe('true')
    expect(customAction.querySelector('.date-picker-check svg')).not.toBeNull()
    expect(document.activeElement).toBe(customAction)

    await click(customAction)
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(dialog.querySelector('[data-slot="picker-custom-status"]')?.textContent).toBe('30 days')

    // Pick a single start day: shows hint "Pick an end day.".
    const day10 = dialog.querySelector<HTMLButtonElement>('button[data-day="2026-11-10"]')
    if (!day10) throw new Error('No 2026-11-10 day button')
    await click(day10)
    expect(dialog.querySelector('[data-slot="picker-custom-status"]')?.textContent).toBe(
      'Pick an end day.',
    )

    // Pick the same day again: singular "1 day".
    await click(day10)
    expect(dialog.querySelector('[data-slot="picker-custom-status"]')?.textContent).toBe('1 day')
    expect(vi.mocked(track).mock.calls).toEqual([])

    // Apply commits the custom range, closes the picker, sends event and returns focus to the field.
    const pushState = vi.spyOn(window.history, 'pushState')
    await click(buttonByLabel(dialog, 'Apply'))
    expect(pickerDialog()).toBeNull()
    expect(window.location.search).toBe('?window=custom&from=2026-11-10&to=2026-11-10')
    expect(pushState).toHaveBeenCalledTimes(1)
    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'video_window_changed', window: 'custom', days: 1 }],
    ])
    expect(document.activeElement).toBe(pickerField())
    expect(pickerField()?.getAttribute('aria-label')).toBe('Date range, 10 November 2026')
  })

  test('Close button and Escape leave the applied dates alone with no read and return focus to the field', async () => {
    readerLocale('en-GB')
    const api = pickerApi(true)
    rendered = await renderApp('?window=last90')
    vi.mocked(track).mockClear()
    const readsBefore = api.requests.length

    // Close via Close button from Custom range view after picking a day.
    await click(requirePickerField())
    let dialog = requirePickerDialog()
    await click(buttonByLabel(dialog, 'Custom range'))
    const day10 = dialog.querySelector<HTMLButtonElement>('button[data-day="2026-12-10"]')
    if (!day10) throw new Error('No 2026-12-10 day button')
    await click(day10)
    await click(buttonByLabel(dialog, 'Close date range'))

    expect(pickerDialog()).toBeNull()
    expect(window.location.search).toBe('?window=last90')
    expect(api.requests.length).toBe(readsBefore)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(document.activeElement).toBe(pickerField())

    // Close via Escape from main view.
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(dialog).not.toBeNull()
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      )
    })
    await settle()

    expect(pickerDialog()).toBeNull()
    expect(window.location.search).toBe('?window=last90')
    expect(api.requests.length).toBe(readsBefore)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(document.activeElement).toBe(pickerField())
  })

  test('pressing the field a second time closes the desktop panel without reopening it', async () => {
    readerLocale('en-GB')
    const api = pickerApi(true)
    rendered = await renderApp('?window=last28')
    vi.mocked(track).mockClear()
    const readsBefore = api.requests.length

    const field = requirePickerField()
    await click(field)

    const dialog = requirePickerDialog()
    expect(dialog.id).not.toBe('')
    expect(field.getAttribute('aria-controls')).toBe(dialog.id)

    await act(async () => {
      field.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    })
    await settle()
    await click(field)

    expect(pickerDialog()).toBeNull()
    expect(field.getAttribute('aria-expanded')).toBe('false')
    expect(api.requests.length).toBe(readsBefore)
    expect(vi.mocked(track).mock.calls).toEqual([])
  })

  test('Last 365 days joins Recent only while active and leaves once another window is chosen', async () => {
    readerLocale('en-GB')
    pickerApi(true)
    rendered = await renderApp('?window=last365')

    await click(requirePickerField())
    let dialog = requirePickerDialog()
    const recentLabels = [
      ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-recent"] button'),
    ].map((row) => row.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim())
    expect(recentLabels).toEqual([
      'Last 7 days',
      'Last 28 days',
      'Last 90 days',
      'Last 12 months',
      'Last 24 months',
      'Last 365 days',
      'Lifetime',
    ])
    const last365 = buttonByLabel(dialog, 'Last 365 days')
    expect(last365.getAttribute('aria-pressed')).toBe('true')
    expect(last365.querySelector('.date-picker-check svg')).not.toBeNull()
    expect(last365.querySelector('[data-slot="picker-row-dates"]')).toBeNull()
    expect(last365.getAttribute('aria-label')).toBeNull()

    await click(buttonByLabel(dialog, 'Last 12 months'))
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(dialog.textContent).not.toContain('Last 365 days')
  })

  test('below 40rem the picker opens a modal sheet that hides the page behind it', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 667 })
    pickerApi(true)
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const sheet = document.querySelector<HTMLElement>('[data-slot="date-range-sheet"]')
    expect(sheet).not.toBeNull()
    expect(sheet?.getAttribute('role')).toBe('dialog')
    expect(sheet?.getAttribute('aria-modal')).toBe('true')
    expect(
      rendered.container.querySelector('.controls-bar')?.closest('[aria-hidden="true"]'),
    ).not.toBeNull()
  })

  test('at desktop width the picker opens a non-modal anchored panel', async () => {
    readerLocale('en-GB')
    setViewport({ width: 1440, height: 900 })
    pickerApi(true)
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const panel = document.querySelector<HTMLElement>('[data-slot="date-range-panel"]')
    expect(panel).not.toBeNull()
    expect(
      rendered.container.querySelector('.controls-bar')?.closest('[aria-hidden="true"]'),
    ).toBeNull()
  })

  test('a young channel clips Recent previews to its creation day', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2026-05-03' })
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const dialog = requirePickerDialog()
    expect(
      buttonByLabel(dialog, 'Last 12 months')
        .querySelector('[data-slot="picker-row-dates"]')
        ?.textContent?.trim(),
    ).toBe('From 3 May 2026')
  })

  test('a channel awaiting its first processed day shows no date previews', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' })
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const dialog = requirePickerDialog()
    expect(dialog.querySelector('[data-slot="picker-row-dates"]')).toBeNull()
  })

  test('rolling previews that cross a calendar year include the year on both ends', async () => {
    readerLocale('en-GB')
    pickerApi(true, { lastProcessedDay: '2026-01-10', creationDay: '2019-02-28' })
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const dialog = requirePickerDialog()

    const rows = [
      ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-recent"] button'),
    ].slice(0, 3)
    expect(
      rows.map((row) => ({
        label: row.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim(),
        dates: row.querySelector('[data-slot="picker-row-dates"]')?.textContent?.trim(),
      })),
    ).toEqual([
      { label: 'Last 7 days', dates: '4 to 10 Jan' },
      { label: 'Last 28 days', dates: '14 Dec 2025 to 10 Jan 2026' },
      { label: 'Last 90 days', dates: '13 Oct 2025 to 10 Jan 2026' },
    ])
  })
})
