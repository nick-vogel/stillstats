import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openWebDatabase } from '../src/open.ts'
import { preferences } from '../src/schema.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'

// stillstats#628: migration 0067 writes the old single chart card as a chart choice of one, on a
// database that 0066 left with row-level security forced on every table. Without the fill's NO
// FORCE, it reads no row and fills nothing, with no error.

const clock = () => new Date('2026-12-28T12:00:00.000Z')

/** Each creator's row before 0067: the chart card, and the chart choice as JSON or null for none. */
const before = [
  ['card-only', 'rpm', null],
  ['card-and-choice', 'revenue', '["ctr", "views"]'],
  ['card-and-no-chart', 'revenue', '[]'],
  ['choice-only', null, '["watchTime"]'],
  ['neither', null, null],
] as const

describe('migration 0067 under forced row-level security, as staging and production run it', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('chart_choice_migration', '0066_feedback_screens')
    // Setup only: the rows 0066's release left, written past the policies.
    await database.asAdmin(async (setup) => {
      for (const [id, chartCard, chartChoice] of before) {
        await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
          id,
          `${id}@example.com`,
        ])
        await setup.query(
          "insert into preferences (user_id, theme, chart_card, chart_choice) values ($1, 'dark', $2, $3)",
          [id, chartCard, chartChoice],
        )
      }
    })
    await database.migrateOn()
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('a chart card with no choice becomes a choice of one, and every saved choice stays, an empty one included', async () => {
    const choices = await database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      const read: Record<string, unknown> = {}
      for (const [id] of before) {
        const [row] = await web.asUser(id, (scope) =>
          scope.sql
            .select({ chartChoice: preferences.chartChoice, theme: preferences.theme })
            .from(preferences),
        )
        read[id] = row
      }
      return read
    })

    expect(choices).toEqual({
      'card-only': { chartChoice: ['rpm'], theme: 'dark' },
      'card-and-choice': { chartChoice: ['ctr', 'views'], theme: 'dark' },
      'card-and-no-chart': { chartChoice: [], theme: 'dark' },
      'choice-only': { chartChoice: ['watchTime'], theme: 'dark' },
      neither: { chartChoice: null, theme: 'dark' },
    })
  }, 60_000)

  // docs/deploy.md, "The release step": the release that drops the column runs beside this one's
  // images, whose every read and write of the table names each column the schema holds.
  test("this release's code reads and saves preferences with the old column gone", async () => {
    await database.asAdmin((setup) => setup.query('alter table preferences drop column chart_card'))

    const saved = await database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      return web.asUser('choice-only', async (scope) => {
        await scope.sql
          .insert(preferences)
          .values({ userId: 'choice-only', theme: 'light' })
          .onConflictDoUpdate({ target: preferences.userId, set: { theme: 'light' } })
        const [row] = await scope.sql.select().from(preferences)
        return row
      })
    })

    expect(saved).toMatchObject({ theme: 'light', chartChoice: ['watchTime'] })
  }, 60_000)
})
