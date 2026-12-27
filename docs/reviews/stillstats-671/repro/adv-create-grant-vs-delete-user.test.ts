import { randomUUID } from 'node:crypto'
import { openWebDatabase, setting, users, type WebDatabase } from '@creator-analytics/database'
import {
  type MigrationDatabase,
  migrationDatabase,
  noJobs,
  seedUser,
} from '@creator-analytics/database/testing'
import { createProGrant, requestAccountCancellation } from '@creator-analytics/entitlements'
import { eq } from 'drizzle-orm'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const now = new Date('2027-01-01T12:00:00.000Z')
const clock = () => now

async function seenWaiting(pool: pg.Pool, settled: () => boolean, call: string): Promise<boolean> {
  const deadline = Date.now() + 5_000
  while (!settled() && Date.now() < deadline) {
    const { rows } = await pool.query(
      `select 1 from pg_stat_activity
        where datname = current_database() and pid <> pg_backend_pid()
          and wait_event_type = 'Lock' and query like $1`,
      [call],
    )
    if (rows.length > 0) return true
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return false
}

describe('create_pro_grant racing with account deletion', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('adv_grant_delete_race')
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('create_pro_grant waiting on requestAccountCancellation returns no_user after the user row is deleted', async () => {
    await database.asApp(async (pool) => {
      const web: WebDatabase = await openWebDatabase(pool, { jobs: noJobs, clock })
      const ownerId = `adv-del-${randomUUID()}`
      const email = `${ownerId}@example.com`
      await seedUser(web, ownerId)

      let releaseDelete = () => {}
      const released = new Promise<void>((resolve) => {
        releaseDelete = resolve
      })
      let lockTaken = () => {}
      const locked = new Promise<void>((resolve) => {
        lockTaken = resolve
      })

      const deleting = web.asUser(ownerId, async (tx) => {
        await requestAccountCancellation(tx)
        lockTaken()
        await released
        await tx.sql.delete(users).where(eq(users.id, setting('app.user_id')))
      })

      await Promise.race([locked, deleting])

      let grantSettled = false
      const granting = web
        .asAdmin('adv-admin', (tx) => createProGrant(tx, { email, blocks: 1, endsAt: null }))
        .finally(() => {
          grantSettled = true
        })

      const waited = await seenWaiting(pool, () => grantSettled, '%create_pro_grant(%')
      releaseDelete()

      await deleting
      const answer = await granting

      expect(waited).toBe(true)
      expect(answer).toEqual({ ok: false, refusal: 'no_user' })
    })
  })
})
