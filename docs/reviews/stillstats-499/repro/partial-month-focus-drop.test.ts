// @vitest-environment happy-dom
// Finding 2 of pre-pr-review-1.md: focusing a partial month button drops focus to document.body
// when bounds.lastProcessedDay advances while the picker stays open, because month cells are keyed
// by `month.name`.
//
//   pnpm exec vitest run --config docs/reviews/stillstats-499/repro/vitest.config.ts --root .
import { afterEach, expect, test, vi } from 'vitest'
import {
  click,
  pickerApi,
  type RenderedApp,
  readerLocale,
  renderApp,
  requirePickerDialog,
  requirePickerField,
  settle,
} from '../../../../apps/web/src/fake-api.ts'

vi.mock('../../../../apps/web/src/analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.restoreAllMocks()
  localStorage.clear()
})

function decButton(): HTMLButtonElement {
  const dialog = requirePickerDialog()
  const found = [
    ...dialog.querySelectorAll<HTMLButtonElement>('[data-slot="picker-months"] button'),
  ].find(
    (button) => button.querySelector('[data-slot="picker-month-label"]')?.textContent === 'Dec',
  )
  if (!found) throw new Error('No Dec month button')
  return found
}

test('a partial month cell keeps its element and focus when lastProcessedDay advances while open', async () => {
  readerLocale('en-GB')
  const api = pickerApi(true, { lastProcessedDay: '2026-12-12', creationDay: '2022-05-03' })
  const summaryHold = api.hold('GET /api/channels/c-1/summary')
  rendered = await renderApp('?window=last28')
  await click(requirePickerField())

  const before = decButton()
  before.focus()
  expect(before.getAttribute('aria-label')).toBe('1 to 12 December 2026')
  expect(document.activeElement).toBe(before)

  api.lastProcessedDay = '2026-12-13'
  summaryHold.release()
  await settle()

  const after = decButton()
  expect(after.getAttribute('aria-label')).toBe('1 to 13 December 2026')
  expect(after).toBe(before)
  expect(document.activeElement).toBe(after)
})
