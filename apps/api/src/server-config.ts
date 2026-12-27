import { openPanelOptionsFrom, openPanelSettingNames } from '@creator-analytics/event-relay'
import { deploymentOf, packageContentRoot, readReleaseContent } from '@creator-analytics/releases'
import { type Reporter, tracesSampleRateOf } from '@creator-analytics/reporter'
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

/**
 * The event relay's settings, or none with a report that names the unset ones. The API starts
 * without them, since missing analytics must not take the product down.
 */
export function readOpenPanelOptions(
  env: Readonly<Record<string, string | undefined>>,
  reporter: Reporter,
) {
  const options = openPanelOptionsFrom(env)
  if (!options) {
    const missing = openPanelSettingNames.filter((name) => !env[name])
    reporter.report({
      message: `The API sends no extension or revenue event to OpenPanel. Not set: ${missing.join(', ')}`,
    })
  }
  return options
}
