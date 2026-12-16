// Limits: starts server.ts and worker.ts as child processes against the fake GlitchTip receiver
// with no database; proves whether post-initErrorTracking startup config errors reach GlitchTip.
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { describe, expect, onTestFinished, test } from 'vitest'
import { fixtureContentRoot } from '../../../../packages/releases/test/testing.ts'
import { startFakeGlitchTip } from '../../../../packages/reporter/test/testing.ts'

const run = promisify(execFile)
const apiEntry = fileURLToPath(new URL('../../../../apps/api/src/server.ts', import.meta.url))
const workerEntry = fileURLToPath(new URL('../../../../apps/worker/src/worker.ts', import.meta.url))

async function runWithGlitchTip(entry: string, extraEnv: Record<string, string>) {
  const glitchTip = await startFakeGlitchTip()
  onTestFinished(() => glitchTip.close())
  try {
    await run(process.execPath, [entry], {
      env: {
        PATH: process.env.PATH ?? '',
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
        GLITCHTIP_DSN: glitchTip.dsn,
        ...extraEnv,
      },
    })
  } catch {
    // Expected non-zero exit on invalid startup config.
  }
  return glitchTip.events()
}

describe('Finding 1: post-initErrorTracking startup config errors still report to GlitchTip', () => {
  test('API reports half-set billing settings to GlitchTip', async () => {
    const events = await runWithGlitchTip(apiEntry, {
      STRIPE_SECRET_KEY: 'sk_test_only_key_missing_prices',
    })
    expect(events).toHaveLength(1)
    expect(events[0]?.exception?.values?.map(({ value }) => value)).toContain(
      'Set all three of STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL, or none',
    )
  })

  test('API reports half-set email settings to GlitchTip', async () => {
    const events = await runWithGlitchTip(apiEntry, {
      CLOUDFLARE_EMAIL_ACCOUNT_ID: 'only-one-email-var',
    })
    expect(events).toHaveLength(1)
  })

  test('worker reports malformed STRIPE_SECRET_KEY to GlitchTip', async () => {
    const events = await runWithGlitchTip(workerEntry, {
      STRIPE_SECRET_KEY: 'not-a-stripe-key',
    })
    expect(events).toHaveLength(1)
    expect(events[0]?.exception?.values?.map(({ value }) => value)).toContain(
      'STRIPE_SECRET_KEY is not a secret key, sk_, or a restricted key, rk_',
    )
  })
})
