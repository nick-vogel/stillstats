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

export function readApiBootConfig(env: Readonly<Record<string, string | undefined>>) {
  const { releases } = readReleaseContent(env.RELEASE_CONTENT_ROOT || packageContentRoot)
  const deployment = deploymentOf(env, releases)
  const appVersions = new Set(
    releases.filter(({ product }) => product === 'app').map(({ version }) => version),
  )
  const tracesSampleRate = tracesSampleRateOf(env)
  return { deployment, appVersions, tracesSampleRate }
}

export function readApiRuntimeConfig(
  env: Readonly<Record<string, string | undefined>>,
  environment: ReturnType<typeof deploymentOf>['environment'],
) {
  const support = supportSettingsOf(env)
  const billingSettings = billingSettingsOf(env)
  const email = emailSettingsOf(env)
  const flags = flagsOfEnvironment(environment)
  const accessSettings = cloudflareAccessSettingsOf(env, environment)
  return {
    support,
    billingSettings,
    email,
    flags,
    accessSettings,
  }
}
