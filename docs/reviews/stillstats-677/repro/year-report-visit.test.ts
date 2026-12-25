// @vitest-environment happy-dom
// Limits: App in happy-dom against the fake API; nothing here observes YouTube or OpenPanel.

import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { track } from '../../../../apps/web/src/analytics.ts'
import {
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

beforeEach(() => {
  vi.mocked(track).mockClear()
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

function apiWithReport() {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_year_report: true },
  }
  return api
}

test('a switch of channel on the Year report opens it for that channel, and sends the event again', async () => {
  const api = apiWithReport()
  api.channels = [fakeChannel, { ...fakeChannel, id: 'c-2', title: 'Second channel' }]
  rendered = await renderApp('year-report')
  const { container, address } = rendered
  const trigger = container.querySelector<HTMLButtonElement>('.sidebar-picker')
  if (!trigger) throw new Error('No channel picker')
  await act(async () => trigger.click())
  await settle()
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((each) =>
    each.textContent?.includes('Second channel'),
  )
  if (!option) throw new Error('No second channel in the picker')
  await act(async () => {
    option.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    option.click()
  })
  await settle()

  expect(address()).toBe('year-report?channel=c-2')
  expect(
    vi.mocked(track).mock.calls.filter(([{ name }]) => name === 'year_report_opened'),
  ).toHaveLength(2)
})
