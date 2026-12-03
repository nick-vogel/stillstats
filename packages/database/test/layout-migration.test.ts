import { afterAll, beforeAll, describe, expect, test } from 'vitest'
// The built-in layouts the web app applies. This package does not depend on the API types, so the
// test reaches them by path, as pro-ends-migration.test.ts reaches the entitlements package. The
// comparison keeps the migration's JSON in step with them: a change to a built-in layout fails
// here until 0051 writes the same.
import { builtInLayouts } from '../../api-types/src/layouts.ts'
import { openWebDatabase } from '../src/open.ts'
import { preferences } from '../src/schema.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'

// stillstats#126: migration 0051 gives each user who exists when it runs a layout, Revenue only for
// a Revenue only view and Everything for every other user, on a database that 0050 left with
// row-level security forced on every table. Without the fill's NO FORCE, it reads no user and fills
// nothing, with no error.

const clock = () => new Date('2026-12-20T12:00:00.000Z')

const users = {
  revenue: 'layout-revenue',
  everything: 'layout-everything',
  noView: 'layout-no-view',
  noRow: 'layout-no-row',
  later: 'layout-later',
}

describe('migration 0051 under forced row-level security, as staging and production run it', () => {
  let database: MigrationDatabase

  const insertUser =
    (setup: { query: (text: string, values: unknown[]) => Promise<unknown> }) =>
    async (id: string) => {
      await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
        id,
        `${id}@example.com`,
      ])
    }

  beforeAll(async () => {
    database = await migrationDatabase('layout_migration', '0050_preferences_view')

    // Setup only: the rows 0050's release left, written past the policies.
    await database.asAdmin(async (setup) => {
      const insert = insertUser(setup)
      for (const id of [users.revenue, users.everything, users.noView, users.noRow]) {
        await insert(id)
      }
      await setup.query("insert into preferences (user_id, view) values ($1, 'revenue')", [
        users.revenue,
      ])
      await setup.query("insert into preferences (user_id, view) values ($1, 'everything')", [
        users.everything,
      ])
      await setup.query("insert into preferences (user_id, theme) values ($1, 'dark')", [
        users.noView,
      ])
    })

    await database.migrateOn()

    // A user who signs up after the release and saves another preference, so the column's own
    // default is what the read sees: with no preferences row the read answers nothing whatever the
    // column does.
    await database.asAdmin(async (setup) => {
      await insertUser(setup)(users.later)
      await setup.query("insert into preferences (user_id, theme) values ($1, 'dark')", [
        users.later,
      ])
    })
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  async function preferencesOf(userId: string) {
    return database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      const [row] = await web.asUser(userId, (scope) =>
        scope.sql
          .select({ layout: preferences.layout, view: preferences.view, theme: preferences.theme })
          .from(preferences),
      )
      return row
    })
  }

  test('a Revenue only user gets the Revenue only layout and keeps the view', async () => {
    expect(await preferencesOf(users.revenue)).toEqual({
      layout: builtInLayouts.revenue_only,
      view: 'revenue',
      theme: null,
    })
  }, 60_000)

  test('every other user gets Everything: an Everything view, no view, and no preferences at all', async () => {
    expect(await preferencesOf(users.everything)).toEqual({
      layout: builtInLayouts.everything,
      view: 'everything',
      theme: null,
    })
    expect(await preferencesOf(users.noView)).toEqual({
      layout: builtInLayouts.everything,
      view: null,
      theme: 'dark',
    })
    expect(await preferencesOf(users.noRow)).toEqual({
      layout: builtInLayouts.everything,
      view: null,
      theme: null,
    })
  }, 60_000)

  test('a user created after the migration has no layout', async () => {
    expect(await preferencesOf(users.later)).toEqual({ layout: null, view: null, theme: 'dark' })
  }, 60_000)
})
