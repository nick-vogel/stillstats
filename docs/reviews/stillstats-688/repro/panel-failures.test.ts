// @vitest-environment happy-dom
// Limits: App in happy-dom against the fake API, with a stand-in for the drawing and for the share
// sheet. How often a phone's own share sheet answers InvalidStateError is not observed here.

import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { track } from '../../../../apps/web/src/analytics.ts'
import { click, installFakeApi, renderApp, settle } from '../../../../apps/web/src/fake-api.ts'
import { drawYearImage } from '../../../../apps/web/src/year-image-draw.ts'
import { totals } from '../../../../apps/web/src/year-image-fixture.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))
vi.mock('../../../../apps/web/src/year-image-draw.ts', () => ({ drawYearImage: vi.fn() }))

const picture = {
  blob: new Blob(['picture'], { type: 'image/png' }),
  url: 'data:image/png,picture',
  width: 1650,
  height: 1050,
}
const desk = { width: window.innerWidth, height: window.innerHeight }
let unmount = () => {}

function setWindow(size: { width: number; height: number }): void {
  const { happyDOM } = window as unknown as { happyDOM: { setViewport(size: object): void } }
  happyDOM.setViewport(size)
}

function setNavigator(name: string, value: unknown): void {
  Object.defineProperty(navigator, name, { configurable: true, value })
}

beforeEach(async () => {
  vi.mocked(track).mockClear()
  vi.mocked(drawYearImage).mockReset().mockResolvedValue(picture)
  const api = installFakeApi()
  const { flags } = api.clientSettings
  api.clientSettings = { ...api.clientSettings, flags: { ...flags, release_year_report: true } }
  api.creationDay = '2023-05-12'
  api.lastProcessedDay = '2026-12-28'
  api.yearTotals = { 2026: totals(12), 2025: totals(15), 2024: totals(6), 2023: totals(3) }
})

afterEach(() => {
  unmount()
  setWindow(desk)
  for (const name of ['share', 'canShare', 'clipboard']) setNavigator(name, undefined)
  vi.restoreAllMocks()
})

function buttonNamed(name: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    ({ textContent }) => textContent === name,
  )
}

async function pressButton(name: string): Promise<void> {
  const button = buttonNamed(name)
  if (!button) throw new Error(`No button "${name}"`)
  await click(button)
  await settle()
}

const panel = () => document.querySelector('[role="dialog"].year-image')

test('a share that never opens says so and offers the file', async () => {
  setWindow({ width: 390, height: 844 })
  setNavigator('canShare', () => true)
  setNavigator('share', () =>
    Promise.reject(new DOMException('An earlier share has not yet completed', 'InvalidStateError')),
  )
  ;({ unmount } = await renderApp('year-report'))
  await pressButton('Share image')
  await vi.waitFor(() => expect(panel()).not.toBeNull())
  await settle()
  await pressButton('Share')
  await pressButton('Share')
  expect(document.querySelector('.year-image [role="status"]')?.textContent).not.toBe('')
  expect(buttonNamed('Save image')).toBeDefined()
})

test('after a drawing that failed, another year opens the panel again', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(drawYearImage).mockRejectedValue(new Error('No canvas'))
  ;({ unmount } = await renderApp('year-report'))
  await pressButton('Share image')
  await vi.waitFor(() =>
    expect(document.querySelector('.year-actions .chunk-error')).not.toBeNull(),
  )
  vi.mocked(drawYearImage).mockResolvedValue(picture)
  await act(async () => {
    window.history.pushState(null, '', '/year-report?year=2024')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
  const opened = () =>
    vi.mocked(track).mock.calls.filter(([{ name }]) => name === 'year_report_image_opened').length
  const before = opened()
  await pressButton('Share image')
  expect({ open: panel() !== null, sent: opened() - before }).toEqual({ open: true, sent: 1 })
})
