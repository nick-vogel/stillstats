// Limits: startup config validation runs in-process through `readWorkerStartupConfig`, plus one
// thin child-process smoke test of `worker.ts` that verifies entry wiring and GlitchTip reporting
// before `DATABASE_URL`. The image's smoke run in CI covers a running worker against Postgres.
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { fixtureContentRoot } from '@creator-analytics/releases/testing'
import { startFakeGlitchTip } from '@creator-analytics/reporter/testing'
import { describe, expect, onTestFinished, test } from 'vitest'
import { readWorkerStartupConfig, requiredEnv } from '../src/worker-config.ts'

const entry = fileURLToPath(new URL('../src/worker.ts', import.meta.url))

/** Starts the worker's entry script with `env` and nothing else but PATH, and waits for its exit. */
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
  const config = readWorkerStartupConfig(env)
  requiredEnv(env, 'DATABASE_URL')
  return config
}

describe('the worker at start', () => {
  test.for([
    ['unset', {}],
    ['unknown', { STILLSTATS_ENVIRONMENT: 'preview' }],
  ] as const)('refuses to start with the environment %s, before the database', ([, env]) => {
    expect(() => startConfigWith({ RELEASE_CONTENT_ROOT: fixtureContentRoot, ...env })).toThrow(
      /STILLSTATS_ENVIRONMENT/,
    )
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
})
