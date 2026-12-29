// @vitest-environment happy-dom
import { ThumbnailTool } from '@creator-analytics/thumbnail-preview'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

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

const button = (name: string) => {
  const found = [...host.querySelectorAll('button')].find(({ textContent }) => textContent === name)
  if (!found) throw new Error(`No button named "${name}"`)
  return found
}

const lengthField = () => {
  const label = [...host.querySelectorAll('label')].find(
    ({ textContent }) => textContent === 'Video length',
  )
  return label ? host.querySelector<HTMLInputElement>(`[id="${label.htmlFor}"]`) : null
}

const fieldShown = () => {
  const field = lengthField()
  if (!field) throw new Error('No "Video length" field')
  return field
}

/** One edit at the caret, as the browser makes it: the field's text and caret, then the event. */
const edit = (inputType: string, start: number, end: number, text = '', data = text || null) =>
  act(() => {
    const field = fieldShown()
    field.focus()
    const next = field.value.slice(0, start) + text + field.value.slice(end)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, next)
    field.setSelectionRange(start + text.length, start + text.length)
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data }))
  })

const caret = () => fieldShown().selectionStart ?? 0
const typeKeys = (keys: string) => {
  for (const key of keys) edit('insertText', caret(), caret(), key)
}
const backspace = () => edit('deleteContentBackward', caret() - 1, caret())
const forwardDelete = () => edit('deleteContentForward', caret(), caret() + 1)
const caretAt = (position: number) => fieldShown().setSelectionRange(position, position)

test('digits alone make the time, and leaving the field carries seconds past 59', () => {
  typeKeys('1234')
  expect(fieldShown().value).toBe('12:34')
  for (let i = 0; i < 4; i++) backspace()
  expect(fieldShown().value).toBe('')

  typeKeys('90')
  expect(fieldShown().value).toBe('0:90')
  act(() => fieldShown().blur())
  expect(fieldShown().value).toBe('1:30')
})

test('an edit in the middle of the time keeps the caret where the creator is working', () => {
  typeKeys('10225')
  caretAt('1:02'.length)
  backspace()
  backspace()
  typeKeys('15')
  expect(fieldShown().value).toBe('1:15:25')
})

test('the hour can be replaced without moving the minutes and seconds after it', () => {
  typeKeys('10225')
  caretAt('1'.length)
  backspace()
  typeKeys('2')
  expect(fieldShown().value).toBe('2:02:25')

  caretAt('2'.length)
  backspace()
  act(() => fieldShown().blur())
  expect(fieldShown().value).toBe('2:25')
})

test('the minutes can be replaced when the seconds are zero, and no time at all empties the field', () => {
  typeKeys('100')
  caretAt('1'.length)
  backspace()
  typeKeys('2')
  expect(fieldShown().value).toBe('2:00')

  caretAt('2'.length)
  backspace()
  act(() => fieldShown().blur())
  expect(fieldShown().value).toBe('')
})

const paste = (text: string, start = 0, end = fieldShown().value.length) =>
  edit('insertFromPaste', start, end, text)

test('a pasted time in minutes alone is that many minutes', () => {
  paste('120:00')
  expect(fieldShown().value).toBe('2:00:00')
  paste(' 090:30\n')
  expect(fieldShown().value).toBe('1:30:30')
  edit('insertFromPaste', 0, fieldShown().value.length, '100:00', null)
  expect(fieldShown().value).toBe('1:40:00')
})

test('three digits before a colon that the field put in are not minutes alone', () => {
  typeKeys('1234')
  caretAt('12'.length)
  typeKeys('5')
  expect(fieldShown().value).toBe('1:25:34')

  caretAt('1:'.length)
  backspace()
  expect(fieldShown().value).toBe('1:25:34')

  paste('12000')
  expect(fieldShown().value).toBe('1:20:00')
  paste('3', 0, 0)
  expect(fieldShown().value).toBe('31:20:00')
})

test('Backspace and Delete step over a colon rather than stick on it', () => {
  typeKeys('1234')
  caretAt('12:'.length)
  backspace()
  backspace()
  expect(fieldShown().value).toBe('1:34')

  typeKeys('2')
  caretAt('12'.length)
  forwardDelete()
  forwardDelete()
  expect(fieldShown().value).toBe('1:24')
})

test('a digit past hh:mm:ss changes nothing', () => {
  typeKeys('100225')
  caretAt('10'.length)
  typeKeys('5')
  expect(fieldShown().value).toBe('10:02:25')
  expect(caret()).toBe('10'.length)
})

test('a length left half typed when a portrait image switches to Shorts is carried over back in Landscape', () => {
  const probes: { onload?: () => void }[] = []
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 1080
      naturalHeight = 1920
      onload?: () => void
      constructor() {
        probes.push(this)
      }
    },
  )
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:portrait')
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue()

  const picker = host.querySelector<HTMLInputElement>('input[type="file"]')
  if (!picker) throw new Error('No file input')
  Object.defineProperty(picker, 'files', {
    value: [new File(['x'], 'short.png', { type: 'image/png' })],
  })
  act(() => {
    picker.dispatchEvent(new Event('change', { bubbles: true }))
  })
  typeKeys('90')
  act(() => probes[0]?.onload?.())
  expect(lengthField()).toBeNull()

  act(() => button('Landscape').click())
  expect(fieldShown().value).toBe('1:30')
})
