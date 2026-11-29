import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openWorkerDatabase } from '../src/open.ts'
import { freePeriods } from '../src/schema.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'

// stillstats#17: migration 0049 opens a Free period for each channel whose pro_ends row says it
// is Free when it runs, on a database that 0048 left with row-level security forced on every table.

const clock = () => new Date('2026-12-20T12:00:00.000Z')
const endedAt = new Date('2026-12-01T12:00:00.000Z')

const channels = { ended: randomUUID(), pro: randomUUID() }

describe('migration 0049 under forced row-level security, as staging and production run it', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('free_periods_migration', '0048_unpick_over_capacity_picks')

    // Setup only: the rows 0048's release left, written past the policies.
    await database.asAdmin(async (setup) => {
      for (const id of Object.values(channels)) {
        await setup.query('insert into channels (id, youtube_channel_id) values ($1, $2)', [
          id,
          `UC${id}`,
        ])
      }
      await setup.query(
        "insert into pro_ends (channel_id, ended_at, purge_after) values ($1, $2, $2::timestamptz + interval '30 days')",
        [channels.ended, endedAt],
      )
    })
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('opens a period at the end of Pro of each channel Free when it runs, and none for any other channel', async () => {
    await database.migrateOn()

    await database.asApp(async (app) => {
      const worker = await openWorkerDatabase(app, { jobs: noJobs, clock })
      const periodsOf = (channelId: string) =>
        worker.forChannel(channelId, (scope) =>
          scope.sql
            .select({ leftAt: freePeriods.leftAt, returnedAt: freePeriods.returnedAt })
            .from(freePeriods),
        )

      expect(await periodsOf(channels.ended)).toEqual([{ leftAt: endedAt, returnedAt: null }])
      expect(await periodsOf(channels.pro)).toEqual([])
    })
  }, 60_000)
})
