import type { RequestTimingEntry } from '@creator-analytics/reporter'
import { sql } from 'drizzle-orm'
import {
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { adminSelectPolicy, anonymousInsertPolicy, olderThan, workerScopePolicy } from './access.ts'

/**
 * One finished request under /api/: when it finished, method, matched route pattern (never its
 * path), status, total ms, each gateway read's name, cache result, Google ms and database ms, and
 * each stored history read's elapsed ms. Holds no channel, video or user id. The API writes it in
 * the anonymous scope, which may only insert; the admin scope reads it; and the system scope deletes
 * rows older than 30 days.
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
    reads: jsonb('reads').$type<RequestTimingEntry[]>().notNull(),
  },
  (t) => [
    check('request_timings_total_ms', sql`${t.totalMs} >= 0`),
    check('request_timings_reads', sql`jsonb_typeof(${t.reads}) = 'array'`),
    index('request_timings_finished_at_idx').on(t.finishedAt),
    anonymousInsertPolicy('request_timings'),
    adminSelectPolicy('request_timings'),
    workerScopePolicy('request_timings', 'system', 'delete', olderThan(t.finishedAt, '30 days')),
  ],
)
