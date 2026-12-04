import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openWebDatabase } from '../src/open.ts'
import { preferences } from '../src/schema.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'

// stillstats#126: migration 0051 gives each user who exists when it runs a layout, Revenue only for
// a Revenue only view and Everything for every other user, on a database that 0050 left with
// row-level security forced on every table. Without the fill's NO FORCE, it reads no user and fills
// nothing, with no error.

const clock = () => new Date('2026-12-20T12:00:00.000Z')

// The two layouts 0051 writes, as its JSON gives them. 0051 shipped in release 2026.12.4, so it
// never changes, and these stay as it wrote them when a built-in layout changes after it, as
// Everything did when it gained the Subscribers card (stillstats#152): a stored layout is a copy,
// and no creator's cards move.
const revenueOnlyOf0051 = {
  version: 1,
  cards: [
    { type: 'revenue', width: 4 },
    { type: 'getMoreViews', width: 4 },
    { type: 'charts', width: 12 },
    { type: 'numbersTable', width: 12 },
  ],
  audience: false,
  retention: false,
  from: { builtIn: 'revenue_only' },
}
const everythingOf0051 = {
  version: 1,
  cards: [
    { type: 'engagedViews', width: 4 },
    { type: 'watchTime', width: 4 },
    { type: 'revenue', width: 4 },
    { type: 'views', width: 4 },
    { type: 'subscribersGained', width: 4 },
    { type: 'averageViewDuration', width: 4 },
    { type: 'impressions', width: 6 },
    { type: 'ctr', width: 6 },
    { type: 'getMoreViews', width: 4 },
    { type: 'charts', width: 12 },
    { type: 'numbersTable', width: 12 },
  ],
  audience: true,
  retention: true,
  from: { builtIn: 'everything' },
}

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
      layout: revenueOnlyOf0051,
      view: 'revenue',
      theme: null,
    })
  }, 60_000)

  test('every other user gets Everything: an Everything view, no view, and no preferences at all', async () => {
    expect(await preferencesOf(users.everything)).toEqual({
      layout: everythingOf0051,
      view: 'everything',
      theme: null,
    })
    expect(await preferencesOf(users.noView)).toEqual({
      layout: everythingOf0051,
      view: null,
      theme: 'dark',
    })
    expect(await preferencesOf(users.noRow)).toEqual({
      layout: everythingOf0051,
      view: null,
      theme: null,
    })
  }, 60_000)

  test('a user created after the migration has no layout', async () => {
    expect(await preferencesOf(users.later)).toEqual({ layout: null, view: null, theme: 'dark' })
  }, 60_000)
})
