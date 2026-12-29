// @vitest-environment happy-dom
// Limits: a held import stands in for a slow download. Chrome checks pointer targeting and Tab.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { renderPhoneFilters, settle, setViewport } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
const download = vi.hoisted(() => Promise.withResolvers<void>())
vi.mock(import('./VideoSheets.tsx'), async (original) => {
  await download.promise
  return original()
})

test('the first press blocks other openers immediately and can be dismissed while the sheet downloads', async () => {
  const { app, filters: opener } = await renderPhoneFilters()
  try {
    await act(async () => opener.click())
    await settle()
    const pending = document.querySelector('[role="dialog"][aria-modal="true"]')
    expect(pending?.contains(document.activeElement)).toBe(true)
    await act(async () => pending?.querySelector<HTMLButtonElement>('.options-sheet-done')?.click())
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(opener)

    await act(async () => opener.click())
    await act(async () => download.resolve())
    await vi.waitFor(async () => {
      await settle()
      const source = document.querySelector('.video-filters select')
      expect(source).not.toBeNull()
      expect(document.activeElement).toBe(source)
      expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    })
  } finally {
    download.resolve()
    app.unmount()
    setViewport({ width: 1024, height: 768 })
  }
})
