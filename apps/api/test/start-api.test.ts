// Limits: startApi starts the fake Google server beside the API, so these tests cannot show
// Google's real sign-in, consent screen or quota; the human step is Nick signing in on the
// deployed product and loading /app/. The origin test reads the address the server bound, so it
// catches any bind off 127.0.0.1 on macOS and Linux alike.
import { test } from '@creator-analytics/database/testing'
import { describe, expect } from 'vitest'
import { startApi } from './start-api.ts'

describe('test API loopback binding', () => {
  test('the test API binds 127.0.0.1 and advertises that loopback address, never localhost', async ({
    web,
  }) => {
    const { origin } = await startApi(web)

    expect(new URL(origin).hostname).toBe('127.0.0.1')
    const response = await fetch(`${origin}/health`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok' })
  })
})
