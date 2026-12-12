import type { AdminRequestTimingsAnswer, ErrorAnswer } from '@creator-analytics/api-types'
import type { Hono } from 'hono'
import { listRequestTimings, requestTimingsRangeOf } from '../admin-request-timings.ts'
import type { ApiDependencies } from '../app.ts'
import { singleQueryOf } from '../single-query.ts'
import { type Admin, asAdmin } from './admin.ts'

const repeatedQueryRefusals = {
  from: 'invalid_query',
  to: 'invalid_query',
} as const

// Gives buffered rows time to flush before a window can be read, so repeated reads see the same rows.
export const windowCloseAllowanceMs = 60_000

/**
 * The admin route for request timings (stillstats#392), on the admin router (`adminRoute`), behind
 * its allowlist. GET /api/admin/request-timings?from=<iso>&to=<iso> answers the rows in the
 * half-open range `[from, to)` (`from <= finishedAt < to`), oldest first, in the admin scope, so
 * back-to-back windows never return a boundary row twice. Bounds must be ISO 8601 timestamps with a
 * timezone, at most millisecond precision, and UTC instants in years 0001 to 9999, or the route
 * answers 400 `invalid_query`. A `to` later than one minute before now answers 400 `window_open`,
 * since rows land up to one flush interval after `finished_at`. A deploy or restart loses at most
 * the rows buffered since the last flush (one flush interval).
 */
export function adminRequestTimingsRoutes(
  admin: Hono<Admin>,
  { database, clock = () => new Date() }: Pick<ApiDependencies, 'database' | 'clock'>,
): void {
  admin.get('/request-timings', async (c) => {
    const single = singleQueryOf(c.req.queries(), repeatedQueryRefusals)
    if (!single.ok) return c.json({ error: single.error } satisfies ErrorAnswer, 400)
    const range = requestTimingsRangeOf(single.query.from, single.query.to)
    if (!range) return c.json({ error: 'invalid_query' } satisfies ErrorAnswer, 400)
    if (range.to.getTime() > clock().getTime() - windowCloseAllowanceMs) {
      return c.json({ error: 'window_open' } satisfies ErrorAnswer, 400)
    }
    const answer = await asAdmin(database, c, (scope) => listRequestTimings(scope, range))
    return c.json(answer satisfies AdminRequestTimingsAnswer)
  })
}
