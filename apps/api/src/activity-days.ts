import { utcDayOf } from '@creator-analytics/api-types'
import { activityDays, type WebDatabase } from '@creator-analytics/database'
import { createMiddleware } from 'hono/factory'
import type { SignedIn } from './signed-in.ts'

/**
 * Records that the signed-in user read a channel's numbers on the scope clock's UTC day, beside the
 * read and in its own transaction, so a read the route refuses still counts. A second read on the
 * same day writes nothing.
 */
export function recordActivityDay(database: WebDatabase) {
  return createMiddleware<SignedIn>(async (c, next) => {
    const userId = c.get('user').id
    // Run the idempotent upsert concurrently with the route handler so it stays off the critical
    // path while still committing before the response finishes (even on refusals or errors, and on a
    // rejection that passes the error handler by).
    // Attach the rejection handler immediately so a DB error while `next()` is pending can never
    // become an unhandled rejection.
    const recorded = database
      .asUser(userId, (scope) =>
        scope.sql
          .insert(activityDays)
          .values({ userId, day: utcDayOf(scope.now) })
          .onConflictDoNothing(),
      )
      .then(
        () => ({ ok: true as const }),
        (error: unknown) => ({ ok: false as const, error }),
      )
    let outcome: Awaited<typeof recorded>
    try {
      await next()
    } finally {
      outcome = await recorded
    }
    if (!outcome.ok) throw outcome.error
  })
}
