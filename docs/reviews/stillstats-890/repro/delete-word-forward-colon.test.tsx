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

const edit = (inputType: string, start: number, end: number, text = '') =>
  act(() => {
    const field = fieldShown()
    field.focus()
    const next = field.value.slice(0, start) + text + field.value.slice(end)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, next)
    field.setSelectionRange(start + text.length, start + text.length)
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }))
  })

test('Option+Delete (deleteWordForward) steps past a colon rather than sticking on it', () => {
  for (const key of '1234') {
    const pos = fieldShown().selectionStart ?? 0
    edit('insertText', pos, pos, key)
  }
  expect(fieldShown().value).toBe('12:34')

  // Caret immediately before the colon (`12|:34`). Blink treats `:` as a word token, so
  // `deleteWordForward` deletes only the colon.
  fieldShown().setSelectionRange(2, 2)
  edit('deleteWordForward', 2, 3)

  expect(fieldShown().value).toBe('12:34')
  expect(fieldShown().selectionStart).toBe(3)
})
