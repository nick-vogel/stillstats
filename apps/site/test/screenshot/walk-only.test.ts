import { describe, expect, test } from 'vitest'
import { onlyOf, picksStep, textsWithNoStep } from './walk-only.ts'

const menu = 'state: account menu open'
const menuInDark = 'state: account menu open in dark mode'
const settings = 'route: /app/settings'

describe('the steps a browser walk runs', () => {
  test('with no --only, every step runs', () => {
    const only = onlyOf([])
    expect(only).toEqual([])
    expect(picksStep(only, menu)).toBe(true)
  })

  test('--only runs each step whose name holds one of the texts, in any case', () => {
    const only = onlyOf(['--only', 'Account Menu', '--only', '/app/settings'])
    expect(
      [menu, menuInDark, settings, 'state: toast shown'].map((n) => picksStep(only, n)),
    ).toEqual([true, true, true, false])
  })

  test('names each text that no step holds', () => {
    expect(textsWithNoStep(['account menu', 'acount menu'], [menu])).toEqual(['acount menu'])
  })

  test.each([
    ['an empty text, which every name holds', ['--only', '']],
    ['a text of spaces alone', ['--only', '  ']],
    ['--only with no text', ['--only']],
    ['a text with no --only', ['account menu']],
    ['an unknown flag', ['--onyl', 'account menu']],
  ])('refuses %s, so it never walks another set of steps than asked', (_, argv) => {
    expect(() => onlyOf(argv)).toThrow()
  })
})
