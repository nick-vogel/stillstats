import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { type MigrationDatabase, migrationDatabase } from './migration-database.ts'

// stillstats#52: migration 0068 stops a release while a channel deletion's cancellation is still
// pending, on a database that 0067 left with row-level security forced on every table. Without its
// NO FORCE, it reads no row and lets every release through, with no error.

describe('migration 0068 under forced row-level security, as staging and production run it', () => {
  let database: MigrationDatabase

  beforeEach(async () => {
    database = await migrationDatabase(
      'channel_cancellation_migration',
      '0067_preferences_chart_choice_backfill',
    )
  }, 60_000)

  afterEach(async () => {
    await database?.drop()
  })

  test('a pending cancellation stops the release and stays, and the release runs once it is gone', async () => {
    const stripeSubscriptionId = 'sub_pending'
    await database.asAdmin((setup) =>
      setup.query(
        `insert into subscription_cancellations
          (channel_id, deletion_request_id, stripe_subscription_id, created_at)
          values ($1, $2, $3, now())`,
        [randomUUID(), randomUUID(), stripeSubscriptionId],
      ),
    )

    const stopped = await database.migrateOn().then(
      () => undefined,
      (error: { cause?: { message?: string; hint?: string } }) => error.cause,
    )

    expect(stopped?.message).toContain('1 pending row')
    expect(`${stopped?.message} ${stopped?.hint}`).not.toContain(stripeSubscriptionId)
    const { rows } = await database.asAdmin((setup) =>
      setup.query(
        `select stripe_subscription_id, (select relforcerowsecurity from pg_class
          where oid = 'subscription_cancellations'::regclass) as forced
          from subscription_cancellations`,
      ),
    )
    expect(rows).toEqual([{ stripe_subscription_id: stripeSubscriptionId, forced: true }])

    await database.asAdmin((setup) => setup.query('delete from subscription_cancellations'))
    await database.migrateOn()
  }, 60_000)
})
