// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API with held summary and video-list responses
// to observe focus retention on the Change switch when channel bounds arrive.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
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

function descriptionOf(input: HTMLElement): string {
  const ids = input.getAttribute('aria-describedby')?.split(/\s+/).filter(Boolean) ?? []
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
}

describe('Change switch focus retention when bounds land (stillstats#497, Issue 2)', () => {
  test('with release_date_range_picker on, the Change switch keeps its input node and keyboard focus when bounds arrive', async () => {
    readerLocale('en-GB')
    const api = installFakeApi({ compareToEarlierRange: true })
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_card_comparison: true },
    }
    api.lastProcessedDay = '2026-12-12'
    api.creationDay = '2019-02-28'
    withDateRangePicker(api, true)

    const heldSummary = api.hold(`GET /api/channels/${fakeChannel.id}/summary`)
    const heldVideos = api.hold(`GET /api/channels/${fakeChannel.id}/videos`)

    rendered = await renderApp('?window=last28')
    const before = changeSwitch()
    expect(before.getAttribute('aria-describedby')).toBeNull()

    before.focus()
    expect(document.activeElement).toBe(before)

    await act(async () => {
      heldSummary.release()
      heldVideos.release()
    })
    await settle()

    const after = changeSwitch()
    expect(descriptionOf(after)).toBe('18 October to 14 November 2026')
    expect(after).toBe(before)
    expect(document.activeElement).toBe(after)
  })
})
