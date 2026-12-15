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

/**
 * Reads and validates every startup setting that must hold before the worker opens the database.
 * Kept pure so unit tests can verify every combination in-process without spawning Node.
 */
export function readWorkerStartupConfig(env: Readonly<Record<string, string | undefined>>) {
  const { environment, version } = deploymentOf(env)
  const tracesSampleRate = tracesSampleRateOf(env)
  const stripeSecretKey = stripeSecretKeyOf(env)
  return { environment, version, tracesSampleRate, stripeSecretKey }
}
