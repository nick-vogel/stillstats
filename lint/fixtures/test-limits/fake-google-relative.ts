import { test } from 'vitest'
import { startFakeGoogle } from './index.ts'

test('answers a channel read', async () => {
  await startFakeGoogle()
})
