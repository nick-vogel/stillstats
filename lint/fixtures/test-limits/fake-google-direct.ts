import { startFakeGoogle } from '@creator-analytics/fake-google'
import { test } from 'vitest'

test('reads the channel', async () => {
  await startFakeGoogle()
})
