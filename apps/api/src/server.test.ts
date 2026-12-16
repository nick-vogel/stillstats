// Limits: startup config validation runs in-process through `readApiBootConfig` and
// `readApiRuntimeConfig`, plus thin child-process smoke tests of `server.ts` verifying entry
// wiring and GlitchTip reporting before `DATABASE_URL`. The image's smoke run in CI covers a running API against Postgres.
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { fixtureContentRoot } from '@creator-analytics/releases/testing'
import { startFakeGlitchTip } from '@creator-analytics/reporter/testing'
import { describe, expect, onTestFinished, test } from 'vitest'
import { readApiBootConfig, readApiRuntimeConfig, requiredEnv } from './server-config.ts'

const entry = fileURLToPath(new URL('./server.ts', import.meta.url))

/** Starts the API's entry script with `env` and nothing else but PATH, and waits for its exit. */
async function startWith(env: Record<string, string>): Promise<{ code: number; stderr: string }> {
  try {
    await promisify(execFile)(process.execPath, [entry], {
      env: { PATH: process.env.PATH ?? '', ...env },
      timeout: 30_000,
    })
    return { code: 0, stderr: '' }
  } catch (error) {
    const { code, stderr } = error as { code: number; stderr: string }
    return { code, stderr }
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

  test('entry process reports an error with its environment and version as the release', async () => {
    const glitchTip = await startFakeGlitchTip()
    onTestFinished(() => glitchTip.close())

    const { code } = await startWith({
      STILLSTATS_ENVIRONMENT: 'staging',
      RELEASE_CONTENT_ROOT: fixtureContentRoot,
      ...stagingAccess,
      GLITCHTIP_DSN: glitchTip.dsn,
    })

    expect(code).not.toBe(0)
    const [event] = glitchTip.events()
    expect(event?.exception?.values?.map(({ value }) => value)).toContain('DATABASE_URL is not set')
    expect({ environment: event?.environment, release: event?.release }).toEqual({
      environment: 'staging',
      release: '2026.11.9.1',
    })
  })

  test('entry process reports a post-init runtime config error to GlitchTip', async () => {
    const glitchTip = await startFakeGlitchTip()
    onTestFinished(() => glitchTip.close())

    const { code } = await startWith({
      STILLSTATS_ENVIRONMENT: 'production',
      RELEASE_CONTENT_ROOT: fixtureContentRoot,
      STRIPE_SECRET_KEY: 'sk_test_only_key_missing_prices',
      GLITCHTIP_DSN: glitchTip.dsn,
    })

    expect(code).not.toBe(0)
    const [event] = glitchTip.events()
    expect(event?.exception?.values?.map(({ value }) => value)).toContain(
      'Set all three of STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL, or none',
    )
    expect({ environment: event?.environment, release: event?.release }).toEqual({
      environment: 'production',
      release: '2026.11.9.1',
    })
  })
})
