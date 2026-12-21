// Limits: startApi starts the fake Google server beside the API, so these tests cannot show
// Google's real sign-in, consent screen or quota; the human step is Nick signing in on the
// deployed product and loading /app/. On macOS, a dual-stack or wildcard bind coexists with a held
// 127.0.0.1 port, so the collision test catches both an ignored port and an off-127.0.0.1 bind; on
// Linux those binds also fail with EADDRINUSE, so there the collision test catches an ignored port
// and a bind to one other address (::1, 127.0.0.2), but not a dual-stack or wildcard bind. The
// origin test reads the address the server bound, so it catches any bind off 127.0.0.1 on both
// platforms.
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@creator-analytics/database/testing'
import { describe, expect, onTestFinished } from 'vitest'
import { startApi } from './start-api.ts'

describe('test API loopback binding', () => {
  test('the test API cannot share a port with a 127.0.0.1 listener', async ({ web }) => {
    const bystander = createServer()
    bystander.listen(0, '127.0.0.1')
    await once(bystander, 'listening')
    onTestFinished(
      () =>
        new Promise<void>((resolve, reject) => {
          bystander.closeAllConnections()
          bystander.close((error) => (error ? reject(error) : resolve()))
        }),
    )
    const { port } = bystander.address() as AddressInfo

    await expect(startApi(web, { port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
  })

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
