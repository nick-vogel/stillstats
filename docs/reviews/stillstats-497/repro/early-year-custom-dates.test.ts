// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API for hand-edited pre-AD custom range URLs
// to verify that `changeSwitchDatesOf` does not display truncated negative-year dates.

import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  withDateRangePicker,
} from '../../../../apps/web/src/fake-api.ts'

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

function changeSwitch(): HTMLInputElement {
  const input = rendered?.container.querySelector<HTMLInputElement>(
    '.controls-bar input[role="switch"]',
  )
  if (!input) throw new Error('No Change switch')
  return input
}

describe('early-year custom range URLs in Change switch description (stillstats#497, Issue 3)', () => {
  test.for([
    ['?window=custom&from=0001-01-01&to=2026-12-12'],
    ['?window=custom&from=0000-01-01&to=0000-01-01'],
  ] as const)(
    '%s does not render corrupted pre-AD earlier dates under the Change switch',
    async ([address]) => {
      readerLocale('en-GB')
      const api = installFakeApi({ compareToEarlierRange: true })
      api.clientSettings = {
        ...api.clientSettings,
        flags: { ...api.clientSettings.flags, release_card_comparison: true },
      }
      api.lastProcessedDay = '2026-12-12'
      api.creationDay = '2019-02-28'
      withDateRangePicker(api, true)

      rendered = await renderApp(address)

      expect(changeSwitch().getAttribute('aria-describedby')).toBeNull()
    },
  )
})
