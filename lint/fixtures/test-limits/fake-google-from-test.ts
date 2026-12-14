import { test } from 'vitest'
import { startFakeGoogle } from '../src/index.ts'

test('answers a channel read', async () => {
  await startFakeGoogle()
})
