import { expect, test } from 'vitest'
import { windowOptions } from './windows.ts'

test('the window control offers each window, in order', () => {
  expect(windowOptions.map(({ value }) => value)).toEqual([
    'lifetime',
    'last7',
    'last28',
    'last90',
    'last12months',
    'last24months',
    'last365',
    'custom',
    'first1',
    'first7',
    'first28',
    'first90',
    'first365',
  ])
  expect(
    windowOptions
      .filter(({ value }) => value === 'last12months' || value === 'last24months')
      .map(({ label }) => label),
  ).toEqual(['Last 12 months', 'Last 24 months'])
})
