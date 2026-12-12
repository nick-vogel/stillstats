import { test } from 'vitest'
import { startApi } from '../test/start-api.ts'

test('serves the app', async () => {
  await startApi()
})
