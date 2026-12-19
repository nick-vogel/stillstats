// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom lays nothing out and evaluates no stylesheet rules, so
// shared-row geometry at 375px and 360px, long-date wrapping, scroll-away behaviour, hit testing of
// popups and sheets and unchanged desktop/flag-off boxes are checked in the headless Chrome walk,
// and VoiceOver on iOS is Nick's check.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { controlsBarBottom } from '@/components/ui/popup-layer.ts'
import { track } from './analytics.ts'
import {
  click,
  pickerApi,
  type RenderedApp,
  readerLocale,
  renderApp,
  requirePickerField,
  settle,
} from './fake-api.ts'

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
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

function phoneApi(
  phoneControls: boolean,
  dateRangePicker = true,
  bounds: { lastProcessedDay: string; creationDay: string | null } = {
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
  },
) {
  const api = pickerApi(dateRangePicker, bounds)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: phoneControls },
  }
  return api
}

function controlsBar(): HTMLElement {
  const bar = rendered?.container.querySelector<HTMLElement>('.controls-bar')
  if (!bar) throw new Error('No .controls-bar rendered')
  return bar
}

function formatSelectIn(root: ParentNode): HTMLSelectElement | null {
  return (
    [...root.querySelectorAll<HTMLSelectElement>('select')].find(
      (select) =>
        select.labels?.[0]?.textContent?.replace(/\s+/g, ' ').trim().startsWith('Format') ?? false,
    ) ?? null
  )
}

function formatRadioGroupIn(root: ParentNode): HTMLElement | null {
  return (
    [...root.querySelectorAll<HTMLElement>('[role="radiogroup"]')].find((group) => {
      const labelId = group.getAttribute('aria-labelledby')
      const label = labelId ? document.getElementById(labelId)?.textContent?.trim() : null
      return label === 'Format'
    }) ?? null
  )
}

async function chooseSelect(select: HTMLSelectElement, value: string): Promise<void> {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}

describe('the phone controls bar behind release_phone_controls (stillstats#570)', () => {
  test('below 40rem with release_phone_controls on, renders the phone bar with a labelled Format select, Change switch, and own-line Data through in visual order', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')

    const bar = controlsBar()
    expect(bar.classList.contains('controls-bar-phone')).toBe(true)

    const formatSelect = formatSelectIn(bar)
    expect(formatSelect).not.toBeNull()
    expect(formatRadioGroupIn(bar)).toBeNull()
    expect([...(formatSelect?.options ?? [])].map((option) => [option.value, option.text])).toEqual(
      [
        ['all', 'All'],
        ['video', 'Videos'],
        ['short', 'Shorts'],
        ['live', 'Live'],
      ],
    )

    const range = bar.querySelector('.controls-bar-range')
    const formatLabel = formatSelect?.closest('label')
    const changeSwitch = bar.querySelector('.hinted-switch')
    const processedLine = bar.querySelector('.processed-line')
    expect(range).not.toBeNull()
    expect(formatLabel).not.toBeNull()
    expect(changeSwitch).not.toBeNull()
    expect(processedLine).not.toBeNull()
    // Data through sits on its own line as a direct child of the bar, with its text visible.
    expect(processedLine?.parentElement).toBe(bar)
    expect(
      processedLine?.querySelector('.processed-line-text')?.classList.contains('visually-hidden'),
    ).toBe(false)
    // DOM order matches the phone visual layout: Date range, Format, Change switch, Data through.
    expect([...bar.children]).toEqual([range, formatLabel, changeSwitch, processedLine])
  })

  test('below 40rem with release_phone_controls on, Audience gets the phone bar with a Format select and one video gets the phone bar with own-line Data through and no Format', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('audience?window=last28')

    const audienceBar = controlsBar()
    expect(audienceBar.classList.contains('controls-bar-phone')).toBe(true)
    const audienceFormat = formatSelectIn(audienceBar)
    expect(audienceFormat).not.toBeNull()
    expect(formatRadioGroupIn(audienceBar)).toBeNull()

    vi.mocked(track).mockClear()
    if (!audienceFormat) throw new Error('Expected Format select on Audience')
    await chooseSelect(audienceFormat, 'video')
    expect(rendered.address()).toContain('format=video')
    expect(track).not.toHaveBeenCalled()

    rendered.unmount()
    rendered = null

    phoneApi(true)
    rendered = await renderApp('videos/video-1?window=last28')
    const detailBar = controlsBar()
    expect(detailBar.classList.contains('controls-bar-phone')).toBe(true)
    expect(formatSelectIn(detailBar)).toBeNull()
    expect(formatRadioGroupIn(detailBar)).toBeNull()
    const detailProcessed = detailBar.querySelector('.processed-line')
    expect(detailProcessed?.parentElement).toBe(detailBar)
  })

  test('choosing a format in the phone select navigates to page 1 and sends video_format_changed alone', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28&page=2')
    vi.mocked(track).mockClear()

    const select = formatSelectIn(controlsBar())
    if (!select) throw new Error('Expected Format select')
    await chooseSelect(select, 'short')

    expect(rendered.address()).toContain('format=short')
    expect(rendered.address()).not.toContain('page=2')
    expect(track).toHaveBeenCalledTimes(1)
    expect(track).toHaveBeenCalledWith({ name: 'video_format_changed', format: 'short' })
  })

  test('below 40rem with release_phone_controls on, tapping the Change switch name toggles it and the date picker still opens as its sheet', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')

    expect(controlsBar().classList.contains('controls-bar-phone')).toBe(true)
    expect(formatSelectIn(controlsBar())).not.toBeNull()

    const toggle = controlsBar().querySelector<HTMLInputElement>('input[role="switch"]')
    const toggleName = controlsBar().querySelector<HTMLElement>('.toggle-switch-name')
    if (!toggle || !toggleName) throw new Error('Expected Change toggle and name')
    expect(toggle.checked).toBe(true)
    await click(toggleName)
    expect(toggle.checked).toBe(false)

    await click(requirePickerField())
    const sheet = document.querySelector<HTMLElement>('[data-slot="date-range-sheet"]')
    expect(sheet).not.toBeNull()
    expect(sheet?.getAttribute('aria-modal')).toBe('true')
  })

  test('release_phone_controls applies below 40rem alone and leaves 40rem up and flag-off unchanged', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')
    expect(controlsBar().classList.contains('controls-bar-phone')).toBe(true)
    expect(formatSelectIn(controlsBar())).not.toBeNull()
    expect(formatRadioGroupIn(controlsBar())).toBeNull()
    rendered.unmount()
    rendered = null

    for (const [flagOn, size] of [
      [true, { width: 640, height: 900 }],
      [true, { width: 720, height: 450 }],
      [true, { width: 1440, height: 900 }],
      [false, { width: 375, height: 812 }],
      [false, { width: 1440, height: 900 }],
    ] as const) {
      setViewport(size)
      phoneApi(flagOn)
      rendered = await renderApp('?window=last28')

      const bar = controlsBar()
      expect(bar.classList.contains('controls-bar-phone')).toBe(false)
      expect(formatSelectIn(bar)).toBeNull()
      expect(formatRadioGroupIn(bar)).not.toBeNull()
      const processedLine = bar.querySelector('.processed-line')
      expect(processedLine?.parentElement).toBe(bar.querySelector('.controls-bar-range'))

      rendered.unmount()
      rendered = null
    }
  })

  test('Format keeps its value and focus across a resize at 40rem, from segments to select and back', async () => {
    readerLocale('en-GB')
    setViewport({ width: 720, height: 450 })
    phoneApi(true)
    rendered = await renderApp('?window=last28&format=short')

    const initialGroup = formatRadioGroupIn(controlsBar())
    const shortsRadio = [
      ...(initialGroup?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []),
    ].find((radio) => radio.textContent?.trim() === 'Shorts')
    if (!shortsRadio) throw new Error('Expected Shorts radio segment')
    expect(shortsRadio.getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      shortsRadio.focus()
    })
    expect(document.activeElement).toBe(shortsRadio)

    // happy-dom's MediaQueryList starts each listener as not matching, so a wide resize first
    // brings it in step with the window before narrowing across 40rem (same as app.test.ts).
    await act(async () => {
      setViewport({ width: 721, height: 450 })
    })
    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })

    const select = formatSelectIn(controlsBar())
    expect(select).not.toBeNull()
    expect(select?.value).toBe('short')
    expect(document.activeElement).toBe(select)

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })

    const restoredGroup = formatRadioGroupIn(controlsBar())
    const restoredShorts = [
      ...(restoredGroup?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []),
    ].find((radio) => radio.textContent?.trim() === 'Shorts')
    expect(restoredShorts).not.toBeNull()
    expect(restoredShorts?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(restoredShorts)
  })

  test('resizing across 40rem does not steal focus when Format is not focused, and keeps the Change switch focused', async () => {
    readerLocale('en-GB')
    setViewport({ width: 720, height: 450 })
    phoneApi(true)
    rendered = await renderApp('?window=last28&format=video')

    const toggle = controlsBar().querySelector<HTMLInputElement>('input[role="switch"]')
    if (!toggle) throw new Error('Expected Change toggle')
    await act(async () => {
      toggle.focus()
    })
    expect(document.activeElement).toBe(toggle)

    await act(async () => {
      setViewport({ width: 721, height: 450 })
    })
    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })
    expect(controlsBar().querySelector('input[role="switch"]')).toBe(toggle)
    expect(document.activeElement).toBe(toggle)
    expect(formatSelectIn(controlsBar())?.value).toBe('video')

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    expect(controlsBar().querySelector('input[role="switch"]')).toBe(toggle)
    expect(document.activeElement).toBe(toggle)
  })

  test('popup collision padding ignores the bar when it scrolls away on a phone', () => {
    const bar = document.createElement('div')
    bar.className = 'controls-bar'
    bar.getBoundingClientRect = () => ({ bottom: 160 }) as DOMRect
    document.body.append(bar)
    try {
      expect(controlsBarBottom()).toBe(160)
      bar.classList.add('controls-bar-phone')
      expect(controlsBarBottom()).toBe(0)
    } finally {
      bar.remove()
    }
  })
})
