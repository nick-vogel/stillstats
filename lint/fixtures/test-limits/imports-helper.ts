import { expect, test } from 'vitest'
import { ready } from './testing.ts'

test('is ready', () => {
  expect(ready).toBe(true)
})
