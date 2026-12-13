import type { FakeGoogle } from '@creator-analytics/fake-google'
import { expect, test } from 'vitest'

test('names the stand-in type only', () => {
  const google: FakeGoogle | undefined = undefined
  expect(google).toBeUndefined()
})
