// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. The fake API never reads an earlier range, so the dates under
// the switch are held to the rows the API's own tests hold its earlier read to
// (`earlierRangeExamples` and `monthWindowExamples`, `apps/api/src/channel-summary.test.ts`).
// happy-dom lays nothing out, so no test here sees where the dates sit under the switch's name or
// that they fit the controls bar: Nick's check of the summary at 1440 and 375 pixels with the flag
// on in staging covers those.

import {
  earlierDatesCreationDay,
  earlierRangeExamples,
  monthWindowExamples,
} from '@creator-analytics/api-types/testing'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  withDateRangePicker,
} from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.restoreAllMocks()
  localStorage.clear()
})

/**
 * Reads dates in `locale` wherever the app gives none, as a reader whose browser runs in that
 * locale does. Node's own default is en-US.
 */
function readerLocale(locale: string): void {
  const NativeDateTimeFormat = Intl.DateTimeFormat
  // A class, as the app builds a format with `new`.
  class ReaderDateTimeFormat extends NativeDateTimeFormat {
    constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      super(locales ?? locale, options)
    }
  }
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    ReaderDateTimeFormat as unknown as typeof Intl.DateTimeFormat,
  )
}

/** The summary's API, with the cards' Change on and the date range picker flag as `picker`. */
function switchApi(
  picker: boolean,
  bounds: { lastProcessedDay: string; creationDay: string },
  compareToEarlierRange = true,
): FakeApi {
  const api = installFakeApi({ compareToEarlierRange })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_card_comparison: true },
  }
  api.lastProcessedDay = bounds.lastProcessedDay
  api.creationDay = bounds.creationDay
  return withDateRangePicker(api, picker)
}

function addressOf(query: { window: string; from?: string; to?: string }): string {
  return `?${new URLSearchParams(query)}`
}

function changeSwitch(): HTMLInputElement {
  const input = rendered?.container.querySelector<HTMLInputElement>(
    '.controls-bar input[role="switch"]',
  )
  if (!input) throw new Error('No Change switch')
  return input
}

/** The switch's accessible description: the text of the elements its aria-describedby names. */
function descriptionOf(input: HTMLElement): string {
  const ids = input.getAttribute('aria-describedby')?.split(/\s+/).filter(Boolean) ?? []
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
}

/** The controls bar's text, which the reader sees. */
function barText(): string {
  return rendered?.container.querySelector('.controls-bar')?.textContent ?? ''
}

/** A row of the switch's dates: the summary's address and bounds, and its description in en-GB. */
interface SwitchDatesExample {
  /** What the row shows, for the test's title. */
  name: string
  query: { window: string; from?: string; to?: string }
  lastProcessedDay: string
  /** The channel's creation day, in Pacific Time. */
  creationDay: string
  enGB: string
}

/**
 * The dates under the switch for each window: the rows the API's tests hold its earlier read to
 * (`earlierRangeExamples`, `monthWindowExamples`), so the description and the earlier read are one
 * table's, and beside them the epic's own examples (stillstats#493, Decisions, items 1 and 3, with
 * the data through 12 December 2026) and Last 365 days across a leap day, which only the switch
 * gives.
 */
const switchDatesExamples: readonly SwitchDatesExample[] = [
  ...[...earlierRangeExamples, ...monthWindowExamples].map((row) => ({
    ...row,
    creationDay: earlierDatesCreationDay,
  })),
  {
    name: 'November 2026',
    query: { window: 'custom', from: '2026-11-01', to: '2026-11-30' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    enGB: '2 to 31 October 2026',
  },
  {
    name: 'Last 28 days through 12 December 2026',
    query: { window: 'last28' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    enGB: '18 October to 14 November 2026',
  },
  {
    name: '2024',
    query: { window: 'custom', from: '2024-01-01', to: '2024-12-31' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    enGB: '31 December 2022 to 31 December 2023',
  },
  {
    name: 'one day',
    query: { window: 'custom', from: '2026-12-12', to: '2026-12-12' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    enGB: '11 December 2026',
  },
  {
    // 365 days, where Last 12 months through the same day holds 366 (`monthWindowExamples`).
    name: 'Last 365 days through 29 February 2024',
    query: { window: 'last365' },
    lastProcessedDay: '2024-02-29',
    creationDay: '2019-02-28',
    enGB: '2 March 2022 to 1 March 2023',
  },
  {
    // The earlier range starts before the channel's creation day, so the cards say "Too new".
    name: 'Last 12 months on a channel created on 3 May 2026',
    query: { window: 'last12months' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2026-05-03',
    enGB: '21 September 2025 to 2 May 2026',
  },
]

describe('the Change switch gives its earlier dates (stillstats#497)', () => {
  test.for(switchDatesExamples)(
    'with the flag on, $name gives the earlier dates under the switch as its description',
    async ({ query, lastProcessedDay, creationDay, enGB }) => {
      readerLocale('en-GB')
      switchApi(true, { lastProcessedDay, creationDay })
      rendered = await renderApp(addressOf(query))

      const input = changeSwitch()
      expect(descriptionOf(input)).toBe(enGB)
      expect(barText()).toContain(enGB)
      // The dates sit beside the switch's name, never inside it.
      expect(input.closest('label')?.textContent).not.toContain(enGB)
    },
  )

  test('with the flag on, the dates show while the switch is off, before the creator turns it on', async () => {
    readerLocale('en-GB')
    switchApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }, false)
    rendered = await renderApp('?window=custom&from=2026-11-01&to=2026-11-30')

    const input = changeSwitch()
    expect(input.checked).toBe(false)
    expect(descriptionOf(input)).toBe('2 to 31 October 2026')
    expect(barText()).toContain('2 to 31 October 2026')
  })

  test('with the flag on, the dates follow the reader locale', async () => {
    readerLocale('en-US')
    switchApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' })
    rendered = await renderApp('?window=last28')

    expect(descriptionOf(changeSwitch())).toBe('October 18 to November 14, 2026')
  })

  test("with the flag on, only the separator between the dates becomes 'to', where the locale's year suffix holds a hyphen too", async () => {
    // Kyrgyz writes the start's year suffix and the separator as one part, '-ж. - '.
    readerLocale('ky')
    switchApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' })
    rendered = await renderApp('?window=custom&from=2024-01-01&to=2024-12-31')

    expect(descriptionOf(changeSwitch())).toBe('31-декабрь 2022-ж. to 31-декабрь 2023-ж.')
  })

  test('with the flag on, an earlier range before the channel existed still gives its dates, and the cards keep "Too new"', async () => {
    readerLocale('en-GB')
    const api = switchApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2026-11-25' })
    api.summaryEarlier = { from: '2026-11-19', to: '2026-11-30', refusal: 'too_new' }
    rendered = await renderApp('?window=custom&from=2026-12-01&to=2026-12-12')

    expect(descriptionOf(changeSwitch())).toBe('19 to 30 November 2026')
    // Each card whose line shows a change shows "Too new" in its place.
    const shown = [...rendered.container.querySelectorAll('.summary-grid .card-change')]
      .map((line) => line.querySelector('[aria-hidden="true"]')?.textContent)
      .filter((text) => text !== undefined)
    expect(shown.length).toBeGreaterThan(0)
    expect(new Set(shown)).toEqual(new Set(['Too new']))
  })

  test('release_date_range_picker gates the earlier dates under the Change switch', async () => {
    readerLocale('en-GB')
    const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' }
    switchApi(true, bounds)
    rendered = await renderApp('?window=last28')
    const on = changeSwitch()
    expect(descriptionOf(on)).toBe('18 October to 14 November 2026')
    expect(barText()).toContain('18 October to 14 November 2026')
    rendered.unmount()
    rendered = null

    switchApi(false, bounds)
    rendered = await renderApp('?window=last28')
    const off = changeSwitch()
    expect(off.getAttribute('aria-describedby')).toBeNull()
    expect(off.closest('label')?.parentElement?.classList.contains('controls-bar')).toBe(true)
    expect(barText()).not.toContain('18 October to 14 November 2026')
  })
})

describe("the Change switch's name counts the days of the dates under it (stillstats#497)", () => {
  test.for([
    {
      name: 'a 10-day-old channel on Last 28 days',
      window: 'last28',
      creationDay: '2026-12-03',
      label: 'Compare to the previous 10 days',
      enGB: '23 November to 2 December 2026',
    },
    {
      name: 'a channel awaiting its first processed day on Last 28 days',
      window: 'last28',
      creationDay: '2026-12-15',
      label: 'Compare to the previous day',
      enGB: '14 December 2026',
    },
    {
      name: 'Last 12 months awaiting first day',
      window: 'last12months',
      creationDay: '2026-12-15',
      label: 'Compare to the previous day',
      enGB: '14 December 2026',
    },
    {
      name: 'Last 24 months awaiting first day',
      window: 'last24months',
      creationDay: '2026-12-15',
      label: 'Compare to the previous day',
      enGB: '14 December 2026',
    },
    {
      name: 'a 30-day-old channel on Last 90 days',
      window: 'last90',
      creationDay: '2026-11-13',
      label: 'Compare to the previous 30 days',
      enGB: '14 October to 12 November 2026',
    },
  ])(
    'with the flag on, $name: the name counts the days the earlier dates under it cover',
    async ({ window, creationDay, label, enGB }) => {
      readerLocale('en-GB')
      switchApi(true, { lastProcessedDay: '2026-12-12', creationDay })
      rendered = await renderApp(addressOf({ window }))

      const input = changeSwitch()
      expect(descriptionOf(input)).toBe(enGB)
      expect(input.closest('label')?.textContent).toBe(label)
    },
  )

  test.for(['last12months', 'last24months'] as const)(
    'release_date_range_picker gates the awaiting-channel switch on %s',
    async (window) => {
      readerLocale('en-GB')
      const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' }
      const onApi = switchApi(true, bounds)
      onApi.summaryEarlier = { from: '2026-12-14', to: '2026-12-14', refusal: 'too_new' }
      rendered = await renderApp(addressOf({ window }))
      const on = changeSwitch()
      expect(on.closest('label')?.textContent).toBe('Compare to the previous day')
      expect(descriptionOf(on)).toBe('14 December 2026')
      expect(rendered.container.textContent).toContain('Too new')
      rendered.unmount()
      rendered = null

      switchApi(false, bounds)
      rendered = await renderApp(addressOf({ window }))
      const off = changeSwitch()
      expect(off.closest('label')?.textContent).toBe('Compare to the previous 28 days')
      expect(off.getAttribute('aria-describedby')).toBeNull()
    },
  )

  test("release_date_range_picker gates the young channel's day count in the switch's name", async () => {
    readerLocale('en-GB')
    const bounds = { lastProcessedDay: '2026-12-12', creationDay: '2026-12-10' }
    switchApi(true, bounds)
    rendered = await renderApp('?window=last7')
    expect(changeSwitch().closest('label')?.textContent).toBe('Compare to the previous 3 days')
    rendered.unmount()
    rendered = null

    switchApi(false, bounds)
    rendered = await renderApp('?window=last7')
    expect(changeSwitch().closest('label')?.textContent).toBe('Compare to the previous 7 days')
  })
})
