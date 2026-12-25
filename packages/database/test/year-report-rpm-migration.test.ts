import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openWebDatabase } from '../src/open.ts'
import { yearReportMetricChoices } from '../src/schema.ts'
import type { WebDatabase } from '../src/scopes.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'

// stillstats#698: migration 0058 lets a stored choice of Year report metrics name RPM, on a database
// that 0057 left with row-level security forced on every table and choices stored in it. Every read
// and write under test runs as the login role in a user's own scope, as the API opens one.

const clock = () => new Date('2026-12-25T12:00:00.000Z')
const savedAt = new Date('2026-12-24T09:30:00.000Z')

type Metric = (typeof yearReportMetricChoices.$inferInsert)['metrics'][number]

/** Every metric the release before knows, in its order, which is all it can read or store. */
const metricsOf0057: Metric[] = [
  'estimatedRevenue',
  'engagedViews',
  'estimatedMinutesWatched',
  'views',
  'netSubscribers',
  'averageViewDuration',
  'averageViewPercentage',
  'likes',
  'comments',
  'shares',
  'subscribersGained',
]

const creator = { user: 'rpm-creator', channel: randomUUID(), metrics: ['views', 'likes'] }
const everything = { user: 'rpm-everything', channel: randomUUID(), metrics: metricsOf0057 }

/** The choices a user's scope reads: their own channel's alone. */
function choicesOf(web: WebDatabase, user: string) {
  return web.asUser(user, ({ sql }) =>
    sql
      .select({
        channel: yearReportMetricChoices.channelId,
        metrics: yearReportMetricChoices.metrics,
        updatedAt: yearReportMetricChoices.updatedAt,
      })
      .from(yearReportMetricChoices),
  )
}

/** Saves a choice as the API does, over the one the channel holds. */
function save(web: WebDatabase, { user, channel }: typeof creator, metrics: string[]) {
  return web.asUser(user, ({ sql, now }) => {
    const values = { metrics: metrics as Metric[], updatedAt: now }
    return sql
      .insert(yearReportMetricChoices)
      .values({ channelId: channel, ...values })
      .onConflictDoUpdate({ target: yearReportMetricChoices.channelId, set: values })
  })
}

describe('migration 0058 on a database that holds stored choices (stillstats#698)', () => {
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('year_report_rpm_migration', '0057_year_report_metrics')

    // Setup only: the rows 0057's release left, written past the policies.
    await database.asAdmin(async (setup) => {
      for (const { user, channel, metrics } of [creator, everything]) {
        await setup.query('insert into channels (id, youtube_channel_id) values ($1, $2)', [
          channel,
          `UC${channel}`,
        ])
        await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
          user,
          `${user}@example.com`,
        ])
        await setup.query(
          "insert into memberships (user_id, channel_id, role) values ($1, $2, 'owner')",
          [user, channel],
        )
        await setup.query(
          'insert into year_report_metrics (channel_id, metrics, updated_at) values ($1, $2, $3)',
          [channel, metrics, savedAt],
        )
      }
    })
    await database.migrateOn()
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('every stored choice reads back unchanged, to its own channel alone', async () => {
    await database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      for (const { user, channel, metrics } of [creator, everything]) {
        expect(await choicesOf(web, user)).toEqual([{ channel, metrics, updatedAt: savedAt }])
      }
    })
  }, 60_000)

  test('a choice can name RPM, and still none but the known metrics', async () => {
    await database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      const withRpm = ['engagedViews', 'rpm', 'views']

      await save(web, creator, withRpm)
      expect(await choicesOf(web, creator.user)).toMatchObject([{ metrics: withRpm }])

      const check = { cause: { constraint: 'year_report_metrics_metrics' } }
      for (const refused of [[], ['cpm'], ['rpm', 'RPM']]) {
        await expect(save(web, creator, refused)).rejects.toMatchObject(check)
      }
      expect(await choicesOf(web, creator.user)).toMatchObject([{ metrics: withRpm }])
      // RPM reached the one channel, and nobody else's choice.
      expect(await choicesOf(web, everything.user)).toMatchObject([{ metrics: metricsOf0057 }])
    })
  }, 60_000)

  test('the release before still stores and replaces every choice it knows', async () => {
    await database.asApp(async (app) => {
      const web = await openWebDatabase(app, { jobs: noJobs, clock })
      await web.asUser(creator.user, ({ sql }) =>
        sql
          .delete(yearReportMetricChoices)
          .where(eq(yearReportMetricChoices.channelId, creator.channel)),
      )

      for (const metrics of [metricsOf0057, ...metricsOf0057.map((metric) => [metric])]) {
        await save(web, creator, metrics)
        expect(await choicesOf(web, creator.user)).toMatchObject([{ metrics }])
      }
    })
  }, 60_000)
})
