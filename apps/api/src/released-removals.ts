import { clearReleasedRemoval } from '@creator-analytics/entitlements'
import type { ApiDependencies } from './app.ts'

/**
 * Clears the block removal of a schedule Stripe says was released with its blocks whole, and
 * answers whether it was (stillstats#57). A removal made since, under another schedule, is left.
 * It asks Stripe first, outside a transaction, and throws when Stripe cannot say.
 */
export async function clearIfReleased(
  schedule: string,
  billing: NonNullable<ApiDependencies['billing']>,
  database: ApiDependencies['database'],
): Promise<boolean> {
  if (!(await billing.isRemovalReleased(schedule))) return false
  await database.asAnonymous((tx) => clearReleasedRemoval(tx, schedule))
  return true
}
