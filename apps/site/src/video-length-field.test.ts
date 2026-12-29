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

const type = (text: string) =>
  act(() => {
    const field = fieldShown()
    field.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })

/** Whether the field is marked invalid and described by a hint that is on the page. */
const refused = () => {
  const field = fieldShown()
  const hint = document.getElementById(field.getAttribute('aria-describedby') ?? '')
  return field.getAttribute('aria-invalid') === 'true' && Boolean(hint?.textContent)
}

test('a refused length stays refused when the creator comes back to it, until they type', () => {
  type('soon')
  expect(refused()).toBe(false)
  act(() => fieldShown().blur())
  expect(refused()).toBe(true)

  act(() => fieldShown().focus())
  expect(refused()).toBe(true)

  type('8:3')
  expect(refused()).toBe(false)
  type('8:30')
  act(() => fieldShown().blur())
  expect(refused()).toBe(false)
})
