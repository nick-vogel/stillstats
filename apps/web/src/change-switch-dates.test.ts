// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose answers
// carry the bounds each test sets. The fake API never reads an earlier range, so the dates under
// the switch are held to the table the API's own tests hold its earlier read to
// (`earlierDatesExamples`, `apps/api/src/channel-summary.test.ts`). happy-dom lays nothing out, so
// no test here sees where the dates sit under the switch's name or that they fit the controls bar:
// Nick's check of the summary at 1440 and 375 pixels with the flag on in staging covers those.

import { earlierDatesExamples } from '@creator-analytics/api-types/testing'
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

describe('the Change switch gives its earlier dates (stillstats#497)', () => {
  test.for(earlierDatesExamples)(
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

  test.for(earlierDatesExamples.filter(({ tooNew }) => !tooNew))(
    'with the flag off, $name gives the switch no description and no dates, as at the tip',
    async ({ query, lastProcessedDay, creationDay, enGB }) => {
      readerLocale('en-GB')
      switchApi(false, { lastProcessedDay, creationDay })
      // The month windows fall back to Last 28 days with the flag off, so they read last28 here.
      rendered = await renderApp(addressOf(query))

      const input = changeSwitch()
      expect(input.getAttribute('aria-describedby')).toBeNull()
      expect(input.closest('label')?.parentElement?.classList.contains('controls-bar')).toBe(true)
      expect(input.closest('label')?.textContent).toMatch(
        /^Compare to the previous (\d[\d,]* days|day)$/,
      )
      expect(barText()).not.toContain(enGB)
    },
  )
})
