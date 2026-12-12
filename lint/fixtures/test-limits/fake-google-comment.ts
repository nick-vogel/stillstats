// Unlike the tests that import from '@creator-analytics/fake-google', this one runs on no stand-in.
import { expect, test } from 'vitest'

test('adds', () => {
  expect(1 + 1).toBe(2)
})
