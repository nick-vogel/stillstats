// Limits: startup config validation runs in-process through `readApiBootConfig` and
// `readApiRuntimeConfig`, plus thin child-process smoke tests of `server.ts` verifying entry
// wiring and GlitchTip reporting before `DATABASE_URL`. The image's smoke run in CI covers a running API against Postgres.
import { type ChildProcess, execFile } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { fixtureContentRoot } from '@creator-analytics/releases/testing'
import { startFakeGlitchTip } from '@creator-analytics/reporter/testing'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { readApiBootConfig, readApiRuntimeConfig, requiredEnv } from './server-config.ts'

const entry = fileURLToPath(new URL('./server.ts', import.meta.url))

/** The server `startWith` started last. */
let server: ChildProcess | undefined

/**
 * Starts the API's entry script with `env` and nothing else but PATH, and waits for its exit.
 * The server is killed when `signal` aborts, since nothing would wait for its exit any more. A test
 * gives its own signal, which Vitest aborts when the test times out or the run is cancelled.
 */
async function startWith(
  signal: AbortSignal,
  env: Record<string, string>,
): Promise<{ code: number; stderr: string }> {
  signal.throwIfAborted()
  try {
    const exit = promisify(execFile)(process.execPath, [entry], {
      env: { PATH: process.env.PATH ?? '', ...env },
    })
    const { child } = exit
    server = child
    // execFile's own `signal` option stops the child with SIGTERM, which a server can outlive.
    signal.addEventListener('abort', () => child.kill('SIGKILL'))
    await exit
    return { code: 0, stderr: '' }
  } catch (error) {
    const { code, stderr } = error as { code: number; stderr: string }
    return { code, stderr }
  }
}

/** Starts the API with `env`, and gives its exit code and the first event it sent to GlitchTip. */
async function reportOf(signal: AbortSignal, env: Record<string, string>) {
  const glitchTip = await startFakeGlitchTip()
  try {
    const { code } = await startWith(signal, { ...env, GLITCHTIP_DSN: glitchTip.dsn })
    return { code, event: glitchTip.events()[0] }
  } finally {
    await glitchTip.close()
  }
}

function startConfigWith(env: Record<string, string>) {
  const boot = readApiBootConfig(env)
  const runtime = readApiRuntimeConfig(env, boot.deployment.environment)
  requiredEnv(env, 'DATABASE_URL')
  return { ...boot, ...runtime }
}

const emailSettings = {
  CLOUDFLARE_EMAIL_ACCOUNT_ID: 'a-test-account-id',
  CLOUDFLARE_EMAIL_API_TOKEN: 'a-test-api-token',
  FEEDBACK_EMAIL_FROM: 'feedback@stillstats.com',
  FEEDBACK_EMAIL_TO: 'nick@example.com',
}

const stagingAccess = {
  CLOUDFLARE_ACCESS_TEAM_DOMAIN: 'example.cloudflareaccess.com',
  CLOUDFLARE_ACCESS_AUD: 'a-test-application-aud-tag',
}

describe('the API at start', () => {
  test.for([
    ['unset', {}],
    ['unknown', { STILLSTATS_ENVIRONMENT: 'preview' }],
  ] as const)('refuses to start with the environment %s, before the database', ([, env]) => {
    expect(() => startConfigWith({ RELEASE_CONTENT_ROOT: fixtureContentRoot, ...env })).toThrow(
      /STILLSTATS_ENVIRONMENT/,
    )
  })

  test.for(['CLOUDFLARE_ACCESS_TEAM_DOMAIN', 'CLOUDFLARE_ACCESS_AUD'] as const)(
    'on staging, refuses to start without %s, before the database',
    (missing) => {
      const { [missing]: _, ...rest } = stagingAccess
      expect(() =>
        startConfigWith({
          STILLSTATS_ENVIRONMENT: 'staging',
          RELEASE_CONTENT_ROOT: fixtureContentRoot,
          ...rest,
        }),
      ).toThrow(`${missing} is not set`)
    },
  )

  test('on production, reads neither Cloudflare Access setting', () => {
    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
      }),
    ).toThrow('DATABASE_URL is not set')
  })

  test.for(Object.keys(emailSettings) as (keyof typeof emailSettings)[])(
    'refuses to start with every email setting but %s, naming it, before the database',
    (missing) => {
      const { [missing]: _, ...rest } = emailSettings
      expect(() =>
        startConfigWith({
          STILLSTATS_ENVIRONMENT: 'production',
          RELEASE_CONTENT_ROOT: fixtureContentRoot,
          ...rest,
        }),
      ).toThrow(new RegExp(`Missing: ${missing}$`))
    },
  )

  test('needs no email setting, and accepts all four, before the database', () => {
    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
      }),
    ).toThrow('DATABASE_URL is not set')

    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
        ...emailSettings,
      }),
    ).toThrow('DATABASE_URL is not set')
  })

  test('refuses a malformed trace sample rate before the database, and accepts 1.0', () => {
    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
        GLITCHTIP_TRACES_SAMPLE_RATE: '1.5',
      }),
    ).toThrow('GLITCHTIP_TRACES_SAMPLE_RATE must be a number from 0 to 1')

    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
        GLITCHTIP_TRACES_SAMPLE_RATE: '1.0',
      }),
    ).toThrow('DATABASE_URL is not set')
  })

  // Each start takes the better part of a second of CPU, so on a busy machine one can outlast a
  // test's own time limit. The servers start here instead, and the tests read what each reported.
  describe('its entry process', () => {
    const run = new AbortController()
    let withoutDatabase: Awaited<ReturnType<typeof reportOf>>
    let withHalfOfStripe: Awaited<ReturnType<typeof reportOf>>

    beforeAll(async () => {
      ;[withoutDatabase, withHalfOfStripe] = await Promise.all([
        reportOf(run.signal, {
          STILLSTATS_ENVIRONMENT: 'staging',
          RELEASE_CONTENT_ROOT: fixtureContentRoot,
          ...stagingAccess,
        }),
        reportOf(run.signal, {
          STILLSTATS_ENVIRONMENT: 'production',
          RELEASE_CONTENT_ROOT: fixtureContentRoot,
          STRIPE_SECRET_KEY: 'sk_test_only_key_missing_prices',
        }),
      ])
    })
    // Vitest gives a hook no signal, and runs this one after a `beforeAll` that timed out too.
    afterAll(() => run.abort())

    test('reports an error with its environment and version as the release', () => {
      const { code, event } = withoutDatabase
      expect(code).not.toBe(0)
      expect(event?.exception?.values?.map(({ value }) => value)).toContain(
        'DATABASE_URL is not set',
      )
      expect({ environment: event?.environment, release: event?.release }).toEqual({
        environment: 'staging',
        release: '2026.11.9.1',
      })
    })

    test('reports a post-init runtime config error to GlitchTip', () => {
      const { code, event } = withHalfOfStripe
      expect(code).not.toBe(0)
      expect(event?.exception?.values?.map(({ value }) => value)).toContain(
        'Set all three of STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL, or none',
      )
      expect({ environment: event?.environment, release: event?.release }).toEqual({
        environment: 'production',
        release: '2026.11.9.1',
      })
    })
  })
})

// Vitest cannot cancel a test body that times out. The first test stands in for a start-up test on
// a machine too busy to finish it, and the second reads what became of its server.
describe('a start-up test that times out', () => {
  test.fails('ends before its server does', { timeout: 10 }, async ({ signal }) => {
    await startWith(signal, {
      STILLSTATS_ENVIRONMENT: 'production',
      RELEASE_CONTENT_ROOT: fixtureContentRoot,
    })
  })

  test('leaves no server process behind', async () => {
    if (!server) throw new Error('The test before this one started no server')
    if (server.exitCode === null && server.signalCode === null) await once(server, 'exit')
    // Left alone, the server ends on its own with an exit code, as it has no database URL.
    expect({ code: server.exitCode, signal: server.signalCode }).toEqual({
      code: null,
      signal: 'SIGKILL',
    })
  })
})
