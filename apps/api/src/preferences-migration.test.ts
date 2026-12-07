import { openWebDatabase } from '@creator-analytics/database'
import {
  type MigrationDatabase,
  migrationDatabase,
  noJobs,
} from '@creator-analytics/database/testing'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { readPreferences } from './preferences.ts'

// stillstats#276: the migration that adds the comparison switch and the chart grouping runs on a
// database whose users already hold preferences rows, with row-level security forced as staging
// and production run it. Such a user reads the two defaults through the API's own read, as a user
// created after it does. A user with no row runs the same read as one created since, which
// preferences.test.ts covers.

const userId = 'comparison-with-row'

describe('the comparison switch and the chart grouping, for a user from before their migration', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('comparison_preferences', '0052_saved_layouts')

    // Setup only: the rows the release before left, written past the policies.
    await database.asAdmin(async (setup) => {
      await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
        userId,
        `${userId}@example.com`,
      ])
      await setup.query("insert into preferences (user_id, theme) values ($1, 'dark')", [userId])
    })

    await database.migrateOn()
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  async function preferences() {
    return database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock: () => new Date() })
      return web.asUser(userId, readPreferences)
    })
  }

  test('a user with a preferences row keeps it and reads the switch on and the grouping by day', async () => {
    expect(await preferences()).toEqual({
      theme: 'dark',
      compareToEarlierRange: true,
      chartGrouping: 'day',
    })
  }, 60_000)
})
