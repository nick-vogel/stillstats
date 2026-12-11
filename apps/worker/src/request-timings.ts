import { requestTimings, type Scoped } from '@creator-analytics/database'

/**
 * The daily job: deletes request timings finished more than 30 days ago by the scope's clock, and
 * returns how many. No WHERE clause, as for the other retention deletes: the system scope's delete
 * policy on the table admits exactly those rows, so the 30-day rule is stated in the database only.
 */
export async function pruneRequestTimings(tx: Scoped<'system'>): Promise<number> {
  const result = await tx.sql.delete(requestTimings)
  return result.rowCount ?? 0
}
