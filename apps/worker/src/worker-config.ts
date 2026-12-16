import { deploymentOf } from '@creator-analytics/releases'
import { tracesSampleRateOf } from '@creator-analytics/reporter'
import { stripeSecretKeyOf } from '@creator-analytics/retention-engine'

export function requiredEnv(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
): string {
  const value = env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

export function readWorkerBootConfig(env: Readonly<Record<string, string | undefined>>) {
  const { environment, version } = deploymentOf(env)
  const tracesSampleRate = tracesSampleRateOf(env)
  return { environment, version, tracesSampleRate }
}

export function readWorkerRuntimeConfig(env: Readonly<Record<string, string | undefined>>) {
  const stripeSecretKey = stripeSecretKeyOf(env)
  return { stripeSecretKey }
}
