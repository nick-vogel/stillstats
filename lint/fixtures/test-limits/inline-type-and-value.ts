import { type FakeGoogle, startFakeGoogle } from '@creator-analytics/fake-google'
import { test } from 'vitest'

test('reads the channel', async () => {
  const google: FakeGoogle = await startFakeGoogle()
  google.toString()
})
