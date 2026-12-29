import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ThumbnailTool } from '../../../../packages/thumbnail-preview/src/index.ts'

let host: HTMLElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(createElement(ThumbnailTool, { onEvent: () => {} })))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const fieldShown = () => {
  const label = [...host.querySelectorAll('label')].find(
    ({ textContent }) => textContent === 'Video length',
  )
  const field = label ? host.querySelector<HTMLInputElement>(`[id="${label.htmlFor}"]`) : null
  if (!field) throw new Error('No "Video length" field')
  return field
}

// A synthetic paste exercises the same missing data as the whole-time test in the site suite.
// It cannot show which browsers omit the text. Check a native paste before the colon for that.
test('a partial paste with no event data keeps a generated colon on the digit path', () => {
  const field = fieldShown()
  const insert = (inputType: string, text: string, data: string | null) =>
    act(() => {
      field.focus()
      const start = field.selectionStart ?? 0
      const end = field.selectionEnd ?? start
      const raw = field.value.slice(0, start) + text + field.value.slice(end)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, raw)
      field.setSelectionRange(start + text.length, start + text.length)
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data }))
    })

  for (const digit of '1234') insert('insertText', digit, digit)
  expect(field.value).toBe('12:34')
  field.setSelectionRange(2, 2)
  insert('insertFromPaste', '5', null)
  expect(field.value).toBe('1:25:34')
})
