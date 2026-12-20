// @vitest-environment happy-dom
// Limits: a held import stands in for a slow download. Chrome checks pointer targeting and Tab.
import { act } from 'react'
import { expect, test, vi } from 'vitest'
import { pickerApi, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
const download = vi.hoisted(() => Promise.withResolvers<void>())
vi.mock(import('./VideoSheets.tsx'), async (original) => {
  await download.promise
  return original()
})

test('the first press blocks other openers immediately and can be dismissed while the sheet downloads', async () => {
  const api = pickerApi(true)
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_phone_controls: true },
  }
  api.listHistory = { firstDay: '2026-01-01', newestDay: '2026-12-12' }
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport: (size: { width: number; height: number }) => void }
  }
  happyDOM.setViewport({ width: 375, height: 812 })
  const app = await renderApp('?window=last28')
  try {
    const opener = await vi.waitFor(
      async () => {
        await settle()
        const found = app.container.querySelector<HTMLButtonElement>(
          '.video-list [aria-label="Filters"]',
        )
        if (!found) throw new Error('No Filters button')
        return found
      },
      { timeout: 5000 },
    )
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
    happyDOM.setViewport({ width: 1024, height: 768 })
  }
})
