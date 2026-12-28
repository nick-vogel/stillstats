import { clearReleasedRemoval } from '@creator-analytics/entitlements'
import type { ApiDependencies } from './app.ts'

/**
 * Clears the block removal of a schedule Stripe says was released with its blocks whole, and
 * answers whether it was (stillstats#57). A removal made since, under another schedule, is left, and
 * one of this schedule not recorded yet never is. It asks Stripe first, outside a transaction, and throws when Stripe cannot say.
 */
export async function clearIfReleased(
  schedule: string,
  billing: NonNullable<ApiDependencies['billing']>,
  database: ApiDependencies['database'],
): Promise<boolean> {
  const released = await billing.releasedRemovalOf(schedule)
  if (!released) return false
  await database.asAnonymous((tx) => clearReleasedRemoval(tx, released))
  return true
}
