import { expect, test } from 'vitest'
import { testedSelector } from './tested-selector.ts'

test.each([
  ['.button:hover', '.button'],
  ['.button:focus', '.button'],
  ['.button:focus-visible', '.button'],
  ['ytcp-field:focus-within .label', 'ytcp-field .label'],
  ['.button:focus-visible::before', '.button'],
  ['input::placeholder', 'input'],
  ['input:placeholder-shown', 'input'],
])('%s is matched as %s', (selector, tested) => {
  expect(testedSelector(selector)).toBe(tested)
})
