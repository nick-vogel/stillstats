// The deploy runs this step against Dokploy's API with a key that reads every secret of the
// application. These tests hold what reaches Dokploy, and that no secret of the application
// reaches an error or the output, against a fake Dokploy server: they cannot prove that the real
// Dokploy takes the write, which the first deploy after a change of the values file shows.

import { once } from 'node:events'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, onTestFinished, test } from 'vitest'
import { applyFlagEnv } from './dokploy-flag-env.ts'

const secret = 'a-secret-only-dokploy-holds'

interface Application {
  env: string | null
  buildArgs: string | null
  buildSecrets: string | null
  createEnvFile: boolean
}

interface FakeDokploy {
  origin: string
  application: Application
  requests: { method: string; path: string; apiKey: string | undefined; body: unknown }[]
  failWith: number | null
  /** When set, application.one answers this text instead of the application. */
  readBody: string | null
}

async function bodyOf(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString('utf8')
  return text === '' ? undefined : JSON.parse(text)
}

/** Dokploy's application.one and application.saveEnvironment, for one application. */
async function startFakeDokploy(application: Application): Promise<FakeDokploy> {
  const fake: FakeDokploy = {
    origin: '',
    application,
    requests: [],
    failWith: null,
    readBody: null,
  }
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://fake')
    const body = await bodyOf(request)
    fake.requests.push({
      method: request.method ?? '',
      path: `${url.pathname}${url.search}`,
      apiKey: request.headers['x-api-key'] as string | undefined,
      body,
    })
    response.setHeader('content-type', 'application/json')
    if (url.pathname === '/sign-in') {
      response.setHeader('content-type', 'text/html')
      response.end('<!doctype html><title>Sign in</title>')
      return
    }
    if (fake.failWith !== null) {
      response.statusCode = fake.failWith
      if (fake.failWith === 302) response.setHeader('location', `${fake.origin}/sign-in`)
      response.end(JSON.stringify({ message: `refused, ${secret}` }))
      return
    }
    if (request.method === 'GET' && url.pathname === '/api/application.one') {
      if (fake.readBody !== null) {
        response.end(fake.readBody)
        return
      }
      response.end(
        JSON.stringify({ applicationId: 'app-1', password: secret, ...fake.application }),
      )
      return
    }
    if (request.method === 'POST' && url.pathname === '/api/application.saveEnvironment') {
      const { applicationId: _, ...fields } = body as Application & { applicationId: string }
      fake.application = fields
      response.end('true')
      return
    }
    response.statusCode = 404
    response.end('{}')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  onTestFinished(() => new Promise<void>((resolve) => server.close(() => resolve())))
  fake.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return fake
}

const application: Application = {
  env: `DATABASE_URL=postgres://web:${secret}@db/app\nFLAG_RELEASE_GONE=true\n`,
  buildArgs: 'A_BUILD_ARG=1',
  buildSecrets: `A_BUILD_SECRET=${secret}`,
  createEnvFile: false,
}

const flagEnv = { FLAG_RELEASE_NEW_CHART: 'true' }

describe('the flag step of a deploy', () => {
  test('reads the application with the key, and writes its env with the FLAG_ vars laid on', async () => {
    const dokploy = await startFakeDokploy(application)
    const result = await applyFlagEnv(
      { url: dokploy.origin, apiKey: 'the-key', applicationId: 'app-1' },
      flagEnv,
    )

    expect(dokploy.requests.map(({ method, path, apiKey }) => ({ method, path, apiKey }))).toEqual([
      { method: 'GET', path: '/api/application.one?applicationId=app-1', apiKey: 'the-key' },
      { method: 'POST', path: '/api/application.saveEnvironment', apiKey: 'the-key' },
    ])
    expect(dokploy.requests[1]?.body).toEqual({
      applicationId: 'app-1',
      env: `DATABASE_URL=postgres://web:${secret}@db/app\nFLAG_RELEASE_NEW_CHART=true\n`,
      buildArgs: application.buildArgs,
      buildSecrets: application.buildSecrets,
      createEnvFile: application.createEnvFile,
    })
    expect(result.sort()).toEqual(['FLAG_RELEASE_GONE', 'FLAG_RELEASE_NEW_CHART'])
  })

  test('writes nothing when the env already holds every FLAG_ var', async () => {
    const dokploy = await startFakeDokploy({ ...application, env: 'FLAG_RELEASE_NEW_CHART=true\n' })
    const result = await applyFlagEnv(
      { url: `${dokploy.origin}/`, apiKey: 'the-key', applicationId: 'app-1' },
      flagEnv,
    )
    expect(dokploy.requests.map(({ method }) => method)).toEqual(['GET'])
    expect(result).toEqual([])
  })

  test('writes to an application whose env is empty', async () => {
    const dokploy = await startFakeDokploy({ ...application, env: null })
    await applyFlagEnv({ url: dokploy.origin, apiKey: 'the-key', applicationId: 'app-1' }, flagEnv)
    expect(dokploy.application.env).toBe('FLAG_RELEASE_NEW_CHART=true\n')
  })

  test('fails on an answer it cannot write back whole, and writes nothing', async () => {
    const { createEnvFile: _, ...withoutCreateEnvFile } = application
    const dokploy = await startFakeDokploy(withoutCreateEnvFile as Application)
    await expect(
      applyFlagEnv({ url: dokploy.origin, apiKey: 'the-key', applicationId: 'app-1' }, flagEnv),
    ).rejects.toThrow(/application\.one/)
    expect(dokploy.requests.map(({ method }) => method)).toEqual(['GET'])
  })

  test.each([401, 403, 500])(
    'fails on HTTP %i, naming the procedure and the status and no part of the answer',
    async (status) => {
      const dokploy = await startFakeDokploy(application)
      dokploy.failWith = status
      const failure = await applyFlagEnv(
        { url: dokploy.origin, apiKey: 'the-key', applicationId: 'app-1' },
        flagEnv,
      ).catch((error: Error) => error)
      expect(failure).toBeInstanceOf(Error)
      expect((failure as Error).message).toMatch(new RegExp(`application\\.one.*${status}`))
      expect((failure as Error).message).not.toContain(secret)
    },
  )

  test('fails on a redirect, as a sign-in page in front of Dokploy answers, without following it', async () => {
    const dokploy = await startFakeDokploy(application)
    dokploy.failWith = 302
    await expect(
      applyFlagEnv({ url: dokploy.origin, apiKey: 'the-key', applicationId: 'app-1' }, flagEnv),
    ).rejects.toThrow(/302/)
    expect(dokploy.requests).toHaveLength(1)
  })

  test('fails on an answer that is not JSON, and writes nothing', async () => {
    const dokploy = await startFakeDokploy(application)
    dokploy.readBody = `<html>${secret}</html>`
    const failure = await applyFlagEnv(
      { url: dokploy.origin, apiKey: 'the-key', applicationId: 'app-1' },
      flagEnv,
    ).catch((error: Error) => error)
    expect((failure as Error).message).toMatch(/application\.one.*not JSON/)
    expect((failure as Error).message).not.toContain(secret)
    expect(dokploy.requests.map(({ method }) => method)).toEqual(['GET'])
  })

  test('fails, naming the procedure, when Dokploy cannot be reached', async () => {
    const dokploy = await startFakeDokploy(application)
    const closed = dokploy.origin.replace(/:\d+$/, ':9')
    await expect(
      applyFlagEnv({ url: closed, apiKey: 'the-key', applicationId: 'app-1' }, flagEnv),
    ).rejects.toThrow(/application\.one/)
  })
})
