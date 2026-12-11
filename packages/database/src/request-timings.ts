import type { RequestRead } from '@creator-analytics/reporter'
import { sql } from 'drizzle-orm'
import {
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { inScope, olderThan, webRole, workerScopePolicy } from './access.ts'

/**
 * One finished request under /api/: when it finished, method, matched route pattern (never its
 * path), status, total ms, and each gateway read's name, cache result, Google ms and database ms.
 * Holds no channel, video or user id. The API writes it in the anonymous scope, which may only
 * insert; the admin scope reads it; and the system scope deletes rows older than 30 days.
 */
export const requestTimings = pgTable(
  'request_timings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    finishedAt: timestamp('finished_at', { withTimezone: true }).notNull(),
    method: text('method').notNull(),
    route: text('route').notNull(),
    status: integer('status').notNull(),
    totalMs: doublePrecision('total_ms').notNull(),
    reads: jsonb('reads').$type<RequestRead[]>().notNull(),
  },
  (t) => [
    check('request_timings_total_ms', sql`${t.totalMs} >= 0`),
    check('request_timings_reads', sql`jsonb_typeof(${t.reads}) = 'array'`),
    index('request_timings_finished_at_idx').on(t.finishedAt),
    pgPolicy('request_timings_anonymous_insert', {
      for: 'insert',
      to: webRole,
      withCheck: inScope('anonymous'),
    }),
    pgPolicy('request_timings_admin_select', {
      for: 'select',
      to: webRole,
      using: inScope('admin'),
    }),
    workerScopePolicy('request_timings', 'system', 'delete', olderThan(t.finishedAt, '30 days')),
  ],
)
