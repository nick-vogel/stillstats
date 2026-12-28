// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom lays nothing out and has no real VoiceOver, so
// panel/sheet geometry across desktop, short/zoomed and phone sizes, second-press toggling, Tab
// out on desktop and the phone sheet's focus trap are checked in the headless Chrome walk, and
// VoiceOver on macOS and iOS is Nick's check.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  click,
  pickerApi,
  pickerDialog,
  pickerField,
  type RenderedApp,
  readerLocale,
  renderApp,
  requirePickerDialog,
  requirePickerField,
  settle,
  setViewport,
} from './fake-api.ts'
import { revenueOnlySaved } from './layout-seeds.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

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

describe('the date range picker (stillstats#498)', () => {
  test('the controls bar renders the date range picker field instead of a native select', async () => {
    readerLocale('en-GB')
    pickerApi()
    rendered = await renderApp('?window=last28')

    expect(rendered.container.querySelector('.controls-bar select')).toBeNull()
    const field = pickerField()
    expect(field).not.toBeNull()
    expect(field?.textContent?.trim()).toBe('Last 28 days')
    expect(field?.getAttribute('aria-label')).toBe('Date range, Last 28 days')
    expect(field?.getAttribute('aria-expanded')).toBe('false')
  })

  test('Recent lists the rolling ranges and Lifetime in order with their dates, full spoken names, check and pressed state through 12 December 2026', async () => {
    readerLocale('en-GB')
    pickerApi()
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
    pickerApi()
    rendered = await renderApp('?window=last28')

    await click(requirePickerField())

    const dialog = requirePickerDialog()
    expect(document.activeElement).toBe(buttonByLabel(dialog, 'Last 28 days'))
  })

  test('a Recent row applies at once, writes the address once, sends video_window_changed and returns focus to the field; opening and Back make no read', async () => {
    readerLocale('en-GB')
    const api = pickerApi()
    rendered = await renderApp('?window=last28')
    vi.mocked(track).mockClear()
    const readsBeforeOpen = api.requests.length
    const pushState = vi.spyOn(window.history, 'pushState')
    const replaceState = vi.spyOn(window.history, 'replaceState')

    const field = requirePickerField()
    await click(field)
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])

    const dialog = requirePickerDialog()
    await click(buttonByLabel(dialog, 'Custom range'))
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])

    await click(buttonByLabel(dialog, 'Back to date ranges'))
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])
    expect(document.activeElement).toBe(buttonByLabel(dialog, 'Custom range'))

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
    pickerApi()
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

    pickerApi({ lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, revenueOnlySaved)
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(dialog.textContent).toContain('Lifetime')
    expect(actionLabelsOf(dialog)).toEqual(['Custom range'])
    rendered.unmount()
    rendered = null

    pickerApi({ lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, revenueOnlySaved)
    rendered = await renderApp('?window=first7')
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(buttonByLabel(dialog, 'First 7 days after publish').getAttribute('aria-pressed')).toBe(
      'true',
    )
    rendered.unmount()
    rendered = null

    pickerApi({ lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, revenueOnlySaved)
    rendered = await renderApp('videos/video-1?window=last28')
    await click(requirePickerField())
    dialog = requirePickerDialog()
    expect(dialog.textContent).toContain('Data through 12 December 2026')
    expect(dialog.textContent).toContain('Lifetime')
    expect(actionLabelsOf(dialog)).toEqual(['Custom range', 'After publish'])
  })

  test('reopening with First 28 days after publish selected opens After publish with it checked and focused, and picking another applies at once', async () => {
    readerLocale('en-GB')
    const api = pickerApi()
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

    await click(buttonByLabel(dialog, 'Back to date ranges'))
    const afterPublishAction = buttonByLabel(dialog, 'After publish')
    expect(document.activeElement).toBe(afterPublishAction)
    expect(afterPublishAction.getAttribute('aria-pressed')).toBe('true')
    expect(afterPublishAction.querySelector('.date-picker-check svg')).not.toBeNull()
    expect(api.requests.length).toBe(readsBeforeOpen)
    expect(vi.mocked(track).mock.calls).toEqual([])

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

  test.each([
    ['en-US', 'Sun'],
    ['en-GB', 'Mon'],
  ])('the custom calendar in %s starts each week on %s', async (locale, first) => {
    readerLocale(locale)
    pickerApi()
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const dialog = requirePickerDialog()
    await click(buttonByLabel(dialog, 'Custom range'))

    const headings = dialog.querySelectorAll('[data-slot="calendar"] thead th:first-child')
    expect([...headings].map((cell) => cell.textContent)).toEqual([first, first])
  })

  test('Custom range shows the day count, "Pick an end day." after one tap, applies the range and updates the field', async () => {
    // The field leaves out the year of a range that ends in the current year, so today is pinned.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
    readerLocale('en-GB')
    const api = pickerApi()
    rendered = await renderApp('?window=custom&from=2026-11-02&to=2026-11-30')
    vi.mocked(track).mockClear()

    const field = requirePickerField()
    expect(field.textContent?.trim()).toBe('2 Nov to 30 Nov')
    expect(field.getAttribute('aria-label')).toBe('Date range, 2 to 30 November 2026')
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
    expect(dialog.querySelector('[data-slot="picker-custom-status"]')?.textContent).toBe('29 days')

    const day10 = dialog.querySelector<HTMLButtonElement>('button[data-day="2026-11-10"]')
    if (!day10) throw new Error('No 2026-11-10 day button')
    await click(day10)
    expect(dialog.querySelector('[data-slot="picker-custom-status"]')?.textContent).toBe(
      'Pick an end day.',
    )

    await click(day10)
    expect(dialog.querySelector('[data-slot="picker-custom-status"]')?.textContent).toBe('1 day')
    expect(vi.mocked(track).mock.calls).toEqual([])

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
    const api = pickerApi()
    rendered = await renderApp('?window=last90')
    vi.mocked(track).mockClear()
    const readsBefore = api.requests.length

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

    await click(requirePickerField())
    dialog = requirePickerDialog()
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

  test.each(['Close date range', 'Back to date ranges'])(
    '"%s" drops a day picked and not applied, and its error',
    async (leave) => {
      readerLocale('en-GB')
      pickerApi()
      rendered = await renderApp('?window=custom&from=2026-11-02&to=2026-11-30')
      await click(requirePickerField())
      await click(buttonByLabel(requirePickerDialog(), 'Custom range'))
      const statusText = () =>
        requirePickerDialog().querySelector('[data-slot="picker-custom-status"]')?.textContent
      const errorText = () =>
        requirePickerDialog().querySelector('[role="alert"]')?.textContent ?? ''
      expect(statusText()).toBe('29 days')

      const day10 = requirePickerDialog().querySelector<HTMLButtonElement>(
        'button[data-day="2026-11-10"]',
      )
      if (!day10) throw new Error('No 2026-11-10 day button')
      await click(day10)
      expect(statusText()).toBe('Pick an end day.')
      await click(buttonByLabel(requirePickerDialog(), 'Apply'))
      expect(errorText()).toBeTruthy()
      await click(buttonByLabel(requirePickerDialog(), leave))
      if (!pickerDialog()) await click(requirePickerField())
      await click(buttonByLabel(requirePickerDialog(), 'Custom range'))

      expect({ status: statusText(), error: errorText() }).toEqual({ status: '29 days', error: '' })
    },
  )

  test('pressing the field a second time closes the desktop panel without reopening it', async () => {
    readerLocale('en-GB')
    const api = pickerApi()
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
    pickerApi()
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
    pickerApi()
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
    pickerApi()
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const panel = document.querySelector<HTMLElement>('[data-slot="date-range-panel"]')
    expect(panel).not.toBeNull()
    expect(
      rendered.container.querySelector('.controls-bar')?.closest('[aria-hidden="true"]'),
    ).toBeNull()
  })

  test('on a short screen, 720 by 450, the picker opens its modal sheet (stillstats#608)', async () => {
    readerLocale('en-GB')
    setViewport({ width: 720, height: 450 })
    pickerApi()
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="date-range-panel"]')).toBeNull()
  })

  test('a phone turned sideways opens the sheet, and a 1280 by 720 window then opens the panel (stillstats#608)', async () => {
    readerLocale('en-GB')
    setViewport({ width: 844, height: 390 })
    pickerApi()
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
    await click(buttonByLabel(requirePickerDialog(), 'Close date range'))
    expect(pickerDialog()).toBeNull()
    await act(async () => setViewport({ width: 1280, height: 720 }))
    await settle()
    await click(requirePickerField())
    expect(document.querySelector('[data-slot="date-range-panel"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="date-range-sheet"]')).toBeNull()
  })

  test('a screen made short while the picker is closed opens the sheet on the next press (stillstats#608)', async () => {
    readerLocale('en-GB')
    setViewport({ width: 1440, height: 900 })
    pickerApi()
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    expect(document.querySelector('[data-slot="date-range-panel"]')).not.toBeNull()
    await click(buttonByLabel(requirePickerDialog(), 'Close date range'))
    expect(pickerDialog()).toBeNull()
    await act(async () => setViewport({ width: 720, height: 450 }))
    await settle()
    await click(requirePickerField())
    expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="date-range-panel"]')).toBeNull()
  })

  test('the closed date range field keeps focus when the screen crosses 40rem tall in either direction (stillstats#608)', async () => {
    readerLocale('en-GB')
    setViewport({ width: 1440, height: 900 })
    pickerApi()
    rendered = await renderApp('?window=last28')

    const initial = requirePickerField()
    await act(async () => {
      initial.focus()
    })
    expect(document.activeElement).toBe(initial)

    await act(async () => {
      setViewport({ width: 1441, height: 900 })
    })
    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    const short = requirePickerField()
    expect(short).not.toBe(initial)
    expect(document.activeElement).toBe(short)

    await act(async () => {
      setViewport({ width: 1440, height: 900 })
    })
    const tall = requirePickerField()
    expect(tall).not.toBe(short)
    expect(document.activeElement).toBe(tall)
  })

  test('a screen crossing 40rem tall leaves focus on another control where it is (stillstats#608)', async () => {
    readerLocale('en-GB')
    setViewport({ width: 1440, height: 900 })
    pickerApi()
    rendered = await renderApp('?window=last28')

    const other = [
      ...rendered.container.querySelectorAll<HTMLElement>(
        '.controls-bar button, .controls-bar [tabindex="0"]',
      ),
    ].find((element) => element.closest('.date-picker-field') === null)
    if (!other) throw new Error('Expected a focusable control beside the date range field')
    await act(async () => {
      other.focus()
    })
    expect(document.activeElement).toBe(other)

    await act(async () => {
      setViewport({ width: 1441, height: 900 })
    })
    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    expect(document.activeElement).toBe(other)

    await act(async () => {
      setViewport({ width: 1440, height: 900 })
    })
    expect(document.activeElement).toBe(other)
  })

  test('a young channel clips Recent previews to its creation day', async () => {
    readerLocale('en-GB')
    pickerApi({ lastProcessedDay: '2026-12-12', creationDay: '2026-05-03' })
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
    pickerApi({ lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' })
    rendered = await renderApp('?window=last28')
    await click(requirePickerField())
    const dialog = requirePickerDialog()
    expect(dialog.querySelector('[data-slot="picker-row-dates"]')).toBeNull()
  })

  test('rolling previews that cross a calendar year include the year on both ends', async () => {
    readerLocale('en-GB')
    pickerApi({ lastProcessedDay: '2026-01-10', creationDay: '2019-02-28' })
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
