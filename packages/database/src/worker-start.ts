import { sql } from 'drizzle-orm'
import { boolean, check, pgPolicy, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { migrationRole, workerScopePolicy } from './access.ts'
import type { Scoped } from './scopes.ts'

/**
 * The newest start of the job worker: the app version it runs, and when it started. One row, which
 * each start replaces. The worker answers nothing over HTTP, so a release and a rollback read here,
 * as the migration role, whether the worker they deployed started (worker-start-check-cli.ts).
 */
export const workerStart = pgTable(
  'worker_start',
  {
    onlyRow: boolean('only_row').primaryKey().default(true),
    version: text('version').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('worker_start_only_row', sql`${t.onlyRow}`),
    // Postgres reads the row an upsert conflicts with, so the write needs all three.
    workerScopePolicy('worker_start', 'system', 'select'),
    workerScopePolicy('worker_start', 'system', 'insert'),
    workerScopePolicy('worker_start', 'system', 'update'),
    pgPolicy('worker_start_migrator_select', {
      for: 'select',
      to: migrationRole,
      using: sql`true`,
    }),
  ],
)

/** Records that a worker of `version` started, in place of the start before it. */
export async function recordWorkerStart(scope: Scoped<'system'>, version: string): Promise<void> {
  const start = { version, startedAt: scope.now }
  await scope.sql
    .insert(workerStart)
    .values(start)
    .onConflictDoUpdate({ target: workerStart.onlyRow, set: start })
}
