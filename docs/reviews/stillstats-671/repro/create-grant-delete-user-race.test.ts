import { randomUUID } from 'node:crypto'
import { type JobQueue, openWebDatabase } from '@creator-analytics/database'
import { migrationDatabase } from '@creator-analytics/database/testing'
import { createProGrant, requestAccountCancellation } from '@creator-analytics/entitlements'
import { sql } from 'drizzle-orm'
import { describe, expect, test, vi } from 'vitest'

const jobs: JobQueue = { send: async () => randomUUID(), count: async () => 0 }
const now = new Date('2027-01-01T12:00:00.000Z')

describe('repro: create_pro_grant waiting behind account deletion crashes with foreign_key_violation', () => {
  test('a grant that waits on requestAccountCancellation lock returns no_user after the user row goes', async () => {
    const db = await migrationDatabase('repro_grant_delete_race')
    try {
      const userId = `repro-grant-del-${randomUUID()}`
      await db.asAdmin((setup) =>
        setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
          userId,
          `${userId}@example.com`,
        ]),
      )

      await db.asApp(async (pool) => {
        const web = await openWebDatabase(pool, { jobs, clock: () => now })
        const locked = Promise.withResolvers<void>()
        const release = Promise.withResolvers<void>()

        const delTx = web.asUser(userId, async (tx) => {
          await requestAccountCancellation(tx)
          locked.resolve()
          await release.promise
          await tx.sql.execute(sql`delete from users where id = ${userId}`)
        })

        await locked.promise
        const granting = web.asAdmin('repro-admin', (tx) =>
          createProGrant(tx, { email: `${userId}@example.com`, blocks: 1, endsAt: null }),
        )
        granting.catch(() => {})

        await vi.waitFor(
          async () => {
            const { rows } = await pool.query(
              `select 1 from pg_stat_activity
                where datname = current_database() and pid <> pg_backend_pid()
                  and wait_event_type = 'Lock' and query like '%create_pro_grant(%'`,
            )
            expect(rows.length).toBeGreaterThan(0)
          },
          { timeout: 5_000 },
        )

        release.resolve()
        await delTx
        await expect(granting).resolves.toEqual({ ok: false, refusal: 'no_user' })
      })
    } finally {
      await db.drop()
    }
  }, 60_000)
})
