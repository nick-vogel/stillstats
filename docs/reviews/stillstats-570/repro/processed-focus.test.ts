// @vitest-environment happy-dom
// Break for stillstats#570: the Data through info button keeps focus across a resize at 40rem.
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import {
  pickerApi,
  type RenderedApp,
  readerLocale,
  renderApp,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null
const setViewport = (size: { width: number; height: number }) =>
  (window as unknown as { happyDOM: { setViewport: (s: object) => void } }).happyDOM.setViewport(
    size,
  )

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
})

test('the Data through info button keeps focus when the window narrows across 40rem with release_phone_controls on', async () => {
  readerLocale('en-GB')
  setViewport({ width: 720, height: 450 })
  const api = pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2019-02-28' })
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: true },
  }
  rendered = await renderApp('?window=last28')
  const info = () =>
    document.querySelector<HTMLButtonElement>('.controls-bar .processed-line button')
  await act(async () => info()?.focus())
  expect(document.activeElement).toBe(info())
  await act(async () => setViewport({ width: 721, height: 450 }))
  await act(async () => setViewport({ width: 375, height: 812 }))
  expect(document.querySelector('.controls-bar-phone')).not.toBeNull()
  expect(document.activeElement).toBe(info())
})
