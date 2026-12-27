// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. happy-dom lays nothing out and evaluates no stylesheet rules, so
// shared-row geometry at 375px and 360px, long-date wrapping, tapping the Change switch name,
// scroll-away behaviour, hit testing of popups and sheets, and unchanged desktop/flag-off boxes
// are checked in the headless Chrome walk, and VoiceOver on iOS is Nick's check.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { controlsBarBottom } from '@/components/ui/popup-layer.ts'
import { track } from './analytics.ts'
import { phoneControlsBarClass } from './controls-bar.ts'
import { pickerApi, type RenderedApp, readerLocale, renderApp, settle } from './fake-api.ts'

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
  bounds: { lastProcessedDay: string; creationDay: string | null } = {
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
  },
) {
  const api = pickerApi(bounds)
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

function radioNamed(group: HTMLElement | null, name: string): HTMLElement | null {
  return (
    [...(group?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].find(
      (radio) => radio.textContent?.trim() === name,
    ) ?? null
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
  test('below 40rem with release_phone_controls on, renders a labelled Format select, Change switch, and own-line Data through in DOM order', async () => {
    readerLocale('en-GB')
    setViewport({ width: 1440, height: 900 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')
    const desktopRadioLabels = [
      ...(formatRadioGroupIn(controlsBar())?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []),
    ].map((radio) => radio.textContent?.trim())
    rendered.unmount()
    rendered = null

    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')

    const bar = controlsBar()
    expect(bar.classList.contains(phoneControlsBarClass)).toBe(true)

    const formatSelect = formatSelectIn(bar)
    expect(formatSelect).not.toBeNull()
    expect(formatRadioGroupIn(bar)).toBeNull()
    expect([...(formatSelect?.options ?? [])].map((option) => option.value)).toEqual([
      'all',
      'video',
      'short',
      'live',
    ])
    expect([...(formatSelect?.options ?? [])].map((option) => option.text)).toEqual(
      desktopRadioLabels,
    )

    const range = bar.querySelector('.controls-bar-range')
    const formatLabel = formatSelect?.closest('label')
    const changeSwitch = bar.querySelector('.hinted-switch')
    const processedLine = bar.querySelector('.processed-line')
    expect(range).not.toBeNull()
    expect(formatLabel).not.toBeNull()
    expect(changeSwitch).not.toBeNull()
    expect(processedLine).not.toBeNull()
    expect([...bar.children]).toEqual([range, formatLabel, changeSwitch, processedLine])
  })

  test('below 40rem with release_phone_controls on, Audience renders a Format select that updates the route without sending an event', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('audience?window=last28')

    const audienceBar = controlsBar()
    expect(audienceBar.classList.contains(phoneControlsBarClass)).toBe(true)
    const audienceFormat = formatSelectIn(audienceBar)
    expect(audienceFormat).not.toBeNull()
    expect(formatRadioGroupIn(audienceBar)).toBeNull()

    vi.mocked(track).mockClear()
    if (!audienceFormat) throw new Error('Expected Format select on Audience')
    await chooseSelect(audienceFormat, 'video')
    expect(rendered.address()).toContain('format=video')
    expect(track).not.toHaveBeenCalled()
  })

  test('below 40rem with release_phone_controls on, one video renders own-line Data through and no Format', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('videos/video-1?window=last28')

    const detailBar = controlsBar()
    expect(detailBar.classList.contains(phoneControlsBarClass)).toBe(true)
    expect(formatSelectIn(detailBar)).toBeNull()
    expect(formatRadioGroupIn(detailBar)).toBeNull()
    expect(detailBar.querySelector('.processed-line')?.parentElement).toBe(detailBar)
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

  test('release_phone_controls applies below 40rem alone and leaves 40rem up and flag-off unchanged', async () => {
    readerLocale('en-GB')
    setViewport({ width: 375, height: 812 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')
    expect(controlsBar().classList.contains(phoneControlsBarClass)).toBe(true)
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
      expect(bar.classList.contains(phoneControlsBarClass)).toBe(false)
      expect(formatSelectIn(bar)).toBeNull()
      expect(formatRadioGroupIn(bar)).not.toBeNull()
      const processedLine = bar.querySelector('.processed-line')
      expect(processedLine?.parentElement).toBe(bar.querySelector('.controls-bar-range'))

      rendered.unmount()
      rendered = null
    }
  })

  test('across a resize at 40rem, Format keeps its value and focus when focused, and leaves focus on the Change switch otherwise', async () => {
    readerLocale('en-GB')
    setViewport({ width: 720, height: 450 })
    phoneApi(true)
    rendered = await renderApp('?window=last28&format=short')

    const shortsRadio = radioNamed(formatRadioGroupIn(controlsBar()), 'Shorts')
    if (!shortsRadio) throw new Error('Expected Shorts radio segment')
    expect(shortsRadio.getAttribute('aria-checked')).toBe('true')

    await act(async () => {
      shortsRadio.focus()
    })
    expect(document.activeElement).toBe(shortsRadio)

    // happy-dom's MediaQueryList starts each listener as not matching, so a wide resize first
    // brings it in step with the window before narrowing across 40rem (same as app-*.test.ts).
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

    const restoredShorts = radioNamed(formatRadioGroupIn(controlsBar()), 'Shorts')
    expect(restoredShorts).not.toBeNull()
    expect(restoredShorts?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(restoredShorts)

    const toggle = controlsBar().querySelector<HTMLInputElement>('input[role="switch"]')
    if (!toggle) throw new Error('Expected Change toggle')
    await act(async () => {
      toggle.focus()
    })
    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })
    expect(controlsBar().querySelector('input[role="switch"]')).toBe(toggle)
    expect(document.activeElement).toBe(toggle)

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    expect(controlsBar().querySelector('input[role="switch"]')).toBe(toggle)
    expect(document.activeElement).toBe(toggle)
  })

  test('the Data through info button keeps focus when the window crosses 40rem in either direction', async () => {
    readerLocale('en-GB')
    setViewport({ width: 720, height: 450 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')

    const infoButton = () =>
      controlsBar().querySelector<HTMLButtonElement>('.processed-line button')
    const initial = infoButton()
    if (!initial) throw new Error('Expected Data through info button')

    await act(async () => {
      initial.focus()
    })
    expect(document.activeElement).toBe(initial)

    await act(async () => {
      setViewport({ width: 721, height: 450 })
    })
    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })
    expect(controlsBar().classList.contains(phoneControlsBarClass)).toBe(true)
    expect(document.activeElement).toBe(infoButton())

    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    expect(controlsBar().classList.contains(phoneControlsBarClass)).toBe(false)
    expect(document.activeElement).toBe(infoButton())
  })

  test('focus in the open Data through toggletip goes to its info button when the window crosses 40rem in either direction', async () => {
    readerLocale('en-GB')
    setViewport({ width: 720, height: 450 })
    phoneApi(true)
    rendered = await renderApp('?window=last28')

    const infoButton = () =>
      controlsBar().querySelector<HTMLButtonElement>('.processed-line button')
    const openToggletip = async () => {
      await act(async () => infoButton()?.click())
      await settle()
      expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull()
    }

    // A wide resize first, as in the tests above.
    await act(async () => {
      setViewport({ width: 721, height: 450 })
    })
    await openToggletip()
    await act(async () => {
      setViewport({ width: 375, height: 812 })
    })
    await settle()
    expect(controlsBar().classList.contains(phoneControlsBarClass)).toBe(true)
    expect.soft(document.activeElement).toBe(infoButton())

    await openToggletip()
    await act(async () => {
      setViewport({ width: 720, height: 450 })
    })
    await settle()
    expect(controlsBar().classList.contains(phoneControlsBarClass)).toBe(false)
    expect.soft(document.activeElement).toBe(infoButton())
  })

  describe('while the bounds are read (stillstats#687)', () => {
    const linePlace = () => controlsBar().querySelector('.placeholder')
    const line = () => controlsBar().querySelector('.processed-line')

    /** Loads `address` on a phone with the reads that bring the bounds held. */
    async function loadHeld(address: string, wide = false) {
      readerLocale('en-GB')
      setViewport(wide ? { width: 1440, height: 900 } : { width: 375, height: 812 })
      const api = phoneApi(true)
      const channel = `/api/channels/${api.channels[0]?.id}`
      // StrictMode sends each read twice.
      const reads = ['videos/video-1', 'videos', 'summary'].flatMap((path) => [
        api.hold(`GET ${channel}/${path}`),
        api.hold(`GET ${channel}/${path}`),
      ])
      rendered = await renderApp(address)
      return async (failed = false) => {
        await act(async () => {
          for (const read of reads) failed ? read.fail() : read.release()
        })
        await settle()
      }
    }

    test.each(['videos/video-1?window=last28', '?window=last28', '?window=lifetime'])(
      'at %s the bar holds one place for Data through, and the line takes it',
      async (address) => {
        const land = await loadHeld(address)
        expect(linePlace()?.getAttribute('aria-hidden')).toBe('true')
        expect(line()).toBeNull()

        await land()

        expect(linePlace()).toBeNull()
        expect(line()?.textContent).toContain('12 December 2026')
      },
    )

    test.each([
      'videos/video-1?window=custom&from=2025-01-01&to=2025-12-31',
      // An older video lands without the line, and the page does not know its publish day yet.
      'videos/video-1?window=first7',
      '?window=custom&from=2025-01-01&to=2025-12-31',
    ])('at %s the bar holds no place for a line that is not expected', async (address) => {
      await loadHeld(address)
      expect(linePlace()).toBeNull()
    })

    test.each(['videos/video-1?window=last28', '?window=last28'])(
      'at %s a failed read leaves no empty row',
      async (address) => {
        const land = await loadHeld(address)
        expect(linePlace()).not.toBeNull()

        await land(true)

        expect(linePlace()).toBeNull()
        expect(line()).toBeNull()
        expect(controlsBar().querySelector('.placeholder')).toBeNull()
      },
    )

    test('over 12 months, whose name waits for the bounds, an empty box holds the switch’s place until they land', async () => {
      const land = await loadHeld('?window=last12months')
      const place = controlsBar().querySelector('.hinted-switch')
      expect(place?.childElementCount).toBe(0)

      await land()

      expect(controlsBar().querySelectorAll('.hinted-switch')).toHaveLength(1)
      expect(
        controlsBar().querySelector<HTMLInputElement>('input[role="switch"]')?.labels?.[0]
          ?.textContent,
      ).toBe('Compare to the previous 12 months')
    })

    test('over 12 months a failed read leaves no empty switch', async () => {
      const land = await loadHeld('?window=last12months')
      await land(true)
      expect(controlsBar().querySelector('.hinted-switch')).toBeNull()
    })

    test('from 40rem up the bar holds no row for Data through, which shares the date range’s', async () => {
      await loadHeld('?window=last28', true)
      expect(linePlace()).toBeNull()
    })
  })

  test('popup collision padding ignores the bar when it scrolls away on a phone', () => {
    const bar = document.createElement('div')
    bar.className = 'controls-bar'
    bar.getBoundingClientRect = () => ({ bottom: 160 }) as DOMRect
    document.body.append(bar)
    try {
      expect(controlsBarBottom()).toBe(160)
      bar.classList.add(phoneControlsBarClass)
      expect(controlsBarBottom()).toBe(0)
    } finally {
      bar.remove()
    }
  })
})
