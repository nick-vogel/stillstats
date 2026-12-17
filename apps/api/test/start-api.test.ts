// Limits: startApi starts the fake Google server beside the API, so these tests cannot show
// Google's real sign-in, consent screen or quota; the human step is Nick signing in on the
// deployed product and loading /app/. On Linux with default IPV6_V6ONLY=0 a dual-stack bind on a
// held 127.0.0.1 port already fails with EADDRINUSE, whereas on macOS it coexists and only fails
// when a request takes the IPv4 path; both the collision test and the 127.0.0.1 origin test guard
// against regressing to dual-stack localhost binds.
import { once } from 'node:events'
import { createServer, request as httpRequest } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@creator-analytics/database/testing'
import { describe, expect, onTestFinished } from 'vitest'
import { startApi } from './start-api.ts'

async function startIpv4Bystander(): Promise<{ port: number }> {
  const server = createServer((_, res) => {
    res.writeHead(403, { 'content-type': 'text/plain' }).end('invalid localapi request\n')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  onTestFinished(
    () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections()
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  )
  return { port: (server.address() as AddressInfo).port }
}

async function getOverIpv4(url: URL): Promise<{ status: number | undefined; body: string }> {
  const req = httpRequest({
    hostname: url.hostname,
    port: Number(url.port),
    path: `${url.pathname}${url.search}`,
    method: 'GET',
    family: 4,
  })
  req.end()
  const [res] = await once(req, 'response')
  const chunks: Buffer[] = []
  for await (const chunk of res) chunks.push(chunk as Buffer)
  return { status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }
}

describe('test API loopback binding', () => {
  test('the test API cannot share a port with a 127.0.0.1 listener and never routes an IPv4 request to it', async ({
    web,
  }) => {
    const { port } = await startIpv4Bystander()

    const started = await startApi(web, { port }).then(
      (api) => ({ ok: true as const, api }),
      (error: unknown) => ({ ok: false as const, error }),
    )

    if (!started.ok) {
      expect((started.error as NodeJS.ErrnoException).code).toBe('EADDRINUSE')
      return
    }

    const response = await getOverIpv4(new URL('/health', started.api.origin))
    expect(response).toEqual({ status: 200, body: '{"status":"ok"}' })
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
