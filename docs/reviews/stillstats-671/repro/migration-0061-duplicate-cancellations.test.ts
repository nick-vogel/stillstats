import { randomUUID } from 'node:crypto'
import { migrationDatabase } from '@creator-analytics/database/testing'
import { describe, expect, test } from 'vitest'

const pendedAt = new Date('2026-12-27T12:00:00.000Z')

describe('repro: migration 0061 fails on pre-existing duplicate account_cancellations rows', () => {
  test('migration 0061 applies cleanly when duplicate stripe_subscription_id rows exist', async () => {
    const db = await migrationDatabase('repro_0061_dup', '0060_late_other_subscription')
    try {
      await db.asAdmin(async (setup) => {
        await setup.query('insert into account_cancellations values ($1, $2, $3), ($4, $2, $3)', [
          randomUUID(),
          'sub_repro_dup_0061',
          pendedAt,
          randomUUID(),
        ])
      })
      await expect(db.migrateOn()).resolves.toBeUndefined()
    } finally {
      await db.drop()
    }
  }, 60_000)
})
