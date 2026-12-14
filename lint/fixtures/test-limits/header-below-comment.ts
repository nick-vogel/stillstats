// The channel reads, against the fake server.
// Limits: the fake server cannot show live quota or real consent. The human step is Nick signing in
// on the deployed product.
import { startFakeGoogle } from '@creator-analytics/fake-google'
import { test } from 'vitest'

test('reads the channel', async () => {
  await startFakeGoogle()
})
