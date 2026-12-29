// @vitest-environment happy-dom
// Limits: App in happy-dom against the fake API; no real browser zoom or rotation.

import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import {
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

const viewport = (width: number, height: number) =>
  act(async () => {
    ;(window as unknown as { happyDOM: { setViewport(size: object): void } }).happyDOM.setViewport({
      width,
      height,
    })
  })

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

async function metricsButton(): Promise<HTMLButtonElement> {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_year_report: true },
  }
  await viewport(1440, 900)
  rendered = await renderApp('year-report')
  await settle()
  return button()
}

function button(): HTMLButtonElement {
  const found = document.querySelector<HTMLButtonElement>('[data-slot="year-metrics-trigger"]')
  if (!found) throw new Error('No Metrics button')
  return found
}

async function zoomed(): Promise<void> {
  // happy-dom reports a media query's change only from the second size on.
  await viewport(1441, 900)
  await viewport(720, 450)
  await settle()
}

test('the closed Metrics field keeps focus when the screen crosses 40rem tall', async () => {
  const wide = await metricsButton()
  await act(async () => wide.focus())
  await zoomed()
  expect(document.activeElement).toBe(button())
  await viewport(1440, 900)
  await settle()
  expect(document.activeElement).toBe(button())
})

test('an open checklist that the crossing closes gives focus back to the Metrics button', async () => {
  const wide = await metricsButton()
  await act(async () => wide.focus())
  await act(async () => wide.click())
  await settle()
  expect(document.activeElement?.getAttribute('type')).toBe('checkbox')
  await zoomed()
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(document.activeElement).toBe(button())
})
