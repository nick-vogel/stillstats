import { deploymentOf, packageContentRoot, readReleaseContent } from '@creator-analytics/releases'
import { tracesSampleRateOf } from '@creator-analytics/reporter'
import { billingSettingsOf } from './billing.ts'
import { cloudflareAccessSettingsOf } from './cloudflare-access.ts'
import { flagsOfEnvironment } from './flags.ts'
import { emailSettingsOf } from './notification-email.ts'
import { supportSettingsOf } from './support.ts'

export function requiredEnv(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
): string {
  const value = env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/**
 * Reads and validates every startup setting that must hold before the API opens the database.
 * Kept pure so unit tests can verify every combination in-process without spawning Node.
 */
export function readApiStartupConfig(env: Readonly<Record<string, string | undefined>>) {
  const { releases } = readReleaseContent(env.RELEASE_CONTENT_ROOT || packageContentRoot)
  const deployment = deploymentOf(env, releases)
  const appVersions = new Set(
    releases.filter(({ product }) => product === 'app').map(({ version }) => version),
  )
  const tracesSampleRate = tracesSampleRateOf(env)
  const support = supportSettingsOf(env)
  const billingSettings = billingSettingsOf(env)
  const email = emailSettingsOf(env)
  const flags = flagsOfEnvironment(deployment.environment)
  const accessSettings = cloudflareAccessSettingsOf(env, deployment.environment)
  return {
    deployment,
    appVersions,
    tracesSampleRate,
    support,
    billingSettings,
    email,
    flags,
    accessSettings,
  }
}
