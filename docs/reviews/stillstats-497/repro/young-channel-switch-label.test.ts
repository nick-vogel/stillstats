// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API with explicit channel bounds, and checks
// the switch's name against the resolved earlier range from the shared `calendarReadRangeOf` and
// `earlierRangeOf` rules that `apps/api/src/calendar-range.ts` calls.

import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  withDateRangePicker,
} from '../../../../apps/web/src/fake-api.ts'
import { longRangeOf } from '../../../../apps/web/src/processing.ts'
import { calendarReadRangeOf, earlierRangeOf } from '../../../../packages/api-types/src/index.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.restoreAllMocks()
  localStorage.clear()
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
}

function switchApi(bounds: { lastProcessedDay: string; creationDay: string }): FakeApi {
  const api = installFakeApi({ compareToEarlierRange: true })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_card_comparison: true },
  }
  api.lastProcessedDay = bounds.lastProcessedDay
  api.creationDay = bounds.creationDay
  return withDateRangePicker(api, true)
}

function changeSwitch(): HTMLInputElement {
  const input = rendered?.container.querySelector<HTMLInputElement>(
    '.controls-bar input[role="switch"]',
  )
  if (!input) throw new Error('No Change switch')
  return input
}

function descriptionOf(input: HTMLElement): string {
  const ids = input.getAttribute('aria-describedby')?.split(/\s+/).filter(Boolean) ?? []
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
}

describe('young and brand-new channels on day-count calendar windows (stillstats#497, Issue 1)', () => {
  test.for([
    [
      '10-day-old channel on Last 28 days',
      'last28',
      '2026-12-12',
      '2026-12-03',
      'Compare to the previous 10 days',
      '23 November to 2 December 2026',
    ],
    [
      'channel created after lastProcessedDay on Last 28 days',
      'last28',
      '2026-12-12',
      '2026-12-15',
      'Compare to the previous day',
      '14 December 2026',
    ],
    [
      '30-day-old channel on Last 90 days',
      'last90',
      '2026-12-12',
      '2026-11-13',
      'Compare to the previous 30 days',
      '14 October to 12 November 2026',
    ],
  ] as const)(
    '%s: switch label matches the clipped earlier dates shown directly under it',
    async ([_case, window, lastProcessedDay, creationDay, expectedLabel, expectedDates]) => {
      readerLocale('en-GB')
      switchApi({ lastProcessedDay, creationDay })
      rendered = await renderApp(`?window=${window}`)

      const input = changeSwitch()
      const apiEarlier = earlierRangeOf(calendarReadRangeOf(window, lastProcessedDay, creationDay))
      expect(descriptionOf(input)).toBe(expectedDates)
      expect(longRangeOf(apiEarlier, 'en-GB')).toBe(expectedDates)
      expect(input.closest('label')?.textContent).toBe(expectedLabel)
    },
  )
})
