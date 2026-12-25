import { eq, sql } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { channels, memberships, yearReportMetricChoices } from '../src/schema.ts'
import type { Scoped, ScopeKind, WebDatabase, WorkerDatabase } from '../src/scopes.ts'
import { test } from './harness.ts'
import { seedChannel, seedUser } from './seed.ts'

const owner = 'year-report-owner'
const member = 'year-report-member'
const outsider = 'year-report-outsider'

type Metrics = (typeof yearReportMetricChoices.$inferInsert)['metrics']

function readChoices(scope: Scoped<ScopeKind>) {
  return scope.sql
    .select({
      channelId: yearReportMetricChoices.channelId,
      metrics: yearReportMetricChoices.metrics,
    })
    .from(yearReportMetricChoices)
}

/** Writes the channel's choice as the API does: the first save inserts, a later one replaces. */
function saveChoice(scope: Scoped<ScopeKind>, channelId: string, metrics: Metrics) {
  const values = { metrics, updatedAt: scope.now }
  return scope.sql
    .insert(yearReportMetricChoices)
    .values({ channelId, ...values })
    .onConflictDoUpdate({ target: yearReportMetricChoices.channelId, set: values })
}

function insertChoice(scope: Scoped<ScopeKind>, channelId: string, metrics: Metrics) {
  return scope.sql
    .insert(yearReportMetricChoices)
    .values({ channelId, metrics, updatedAt: scope.now })
}

/**
 * The error `write` failed with, or undefined when it succeeded. A refused statement aborts its
 * transaction, so the attempt runs in a savepoint of its own.
 */
function refusalOf(
  scope: Scoped<ScopeKind>,
  write: (tx: Scoped<ScopeKind>) => Promise<unknown>,
): Promise<unknown> {
  return scope.sql
    .transaction((attempt) => write({ ...scope, sql: attempt }))
    .then(
      () => undefined,
      (error: unknown) => error,
    )
}

const policyRefusal = {
  cause: { message: 'new row violates row-level security policy for table "year_report_metrics"' },
}
const checkRefusal = { cause: { constraint: 'year_report_metrics_metrics' } }

/** Two channels, each with its own choice: the owner's, which the member holds too, and the outsider's. */
async function seedTwoChoices(web: WebDatabase, worker: WorkerDatabase) {
  const channelId = await seedChannel(web, worker, owner)
  const otherChannelId = await seedChannel(web, worker, outsider)
  await seedUser(web, member)
  await worker.forChannel(channelId, async (scope) => {
    // The role column has no database check, so a role other than owner goes in as the worker would.
    await scope.sql
      .insert(memberships)
      .values({ channelId, userId: member, role: 'member' as 'owner' })
    await saveChoice(scope, channelId, ['engagedViews', 'likes'])
  })
  await worker.forChannel(otherChannelId, (scope) => saveChoice(scope, otherChannelId, ['shares']))
  return {
    channelId,
    otherChannelId,
    choice: { channelId, metrics: ['engagedViews', 'likes'] },
    otherChoice: { channelId: otherChannelId, metrics: ['shares'] },
  }
}

describe('the year_report_metrics table, as app_web', () => {
  test("every member of a channel reads its one choice, and no other channel's", async ({
    web,
    worker,
  }) => {
    const { choice, otherChoice } = await seedTwoChoices(web, worker)

    expect(await web.asUser(owner, readChoices)).toEqual([choice])
    expect(await web.asUser(member, readChoices)).toEqual([choice])
    expect(await web.asUser(outsider, readChoices)).toEqual([otherChoice])
  })

  test('a member who is not the owner replaces the choice, and the owner reads the new one', async ({
    web,
    worker,
  }) => {
    const { channelId, otherChoice } = await seedTwoChoices(web, worker)

    await web.asUser(member, (scope) => saveChoice(scope, channelId, ['views', 'comments']))

    expect(await web.asUser(owner, readChoices)).toEqual([
      { channelId, metrics: ['views', 'comments'] },
    ])
    expect(await web.asUser(outsider, readChoices)).toEqual([otherChoice])
  })

  test('a user outside the channel can neither store its first choice nor replace the one it holds', async ({
    web,
    worker,
  }) => {
    const { channelId, choice, otherChoice } = await seedTwoChoices(web, worker)
    const save = (scope: Scoped<ScopeKind>) =>
      refusalOf(scope, (tx) => saveChoice(tx, channelId, ['views']))

    expect(await web.asUser(outsider, save)).toMatchObject(policyRefusal)
    expect(await web.asUser(owner, readChoices)).toEqual([choice])

    await web.asUser(owner, (scope) => scope.sql.delete(yearReportMetricChoices))
    const storeFirst = (scope: Scoped<ScopeKind>) =>
      refusalOf(scope, (tx) => insertChoice(tx, channelId, ['views']))
    expect(await web.asUser(outsider, storeFirst)).toMatchObject(policyRefusal)

    expect(await web.asUser(owner, readChoices)).toEqual([])
    expect(await web.asUser(outsider, readChoices)).toEqual([otherChoice])
  })

  // No WHERE clause, so only the policy limits the update and the delete to the user's channels.
  test("a user's update and delete change only their own channel's choice", async ({
    web,
    worker,
  }) => {
    const { otherChannelId, choice } = await seedTwoChoices(web, worker)

    await web.asUser(outsider, (scope) =>
      scope.sql.update(yearReportMetricChoices).set({ metrics: ['views'] }),
    )
    expect(await web.asUser(outsider, readChoices)).toEqual([
      { channelId: otherChannelId, metrics: ['views'] },
    ])
    expect(await web.asUser(owner, readChoices)).toEqual([choice])

    await web.asUser(outsider, (scope) => scope.sql.delete(yearReportMetricChoices))
    expect(await web.asUser(outsider, readChoices)).toEqual([])
    expect(await web.asUser(owner, readChoices)).toEqual([choice])
  })

  // No WHERE clause, so the update reads no column and only the policy's check of the new row
  // stops it. The owner's own choice goes first, so no primary key stands in the way.
  test("a user cannot move their channel's choice to a channel they do not hold", async ({
    web,
    worker,
  }) => {
    const { channelId, otherChoice } = await seedTwoChoices(web, worker)
    await web.asUser(owner, (scope) => scope.sql.delete(yearReportMetricChoices))

    const refusal = await web.asUser(outsider, (scope) =>
      refusalOf(scope, (tx) => tx.sql.update(yearReportMetricChoices).set({ channelId })),
    )

    expect(refusal).toMatchObject(policyRefusal)
    expect(await web.asUser(owner, readChoices)).toEqual([])
    expect(await web.asUser(outsider, readChoices)).toEqual([otherChoice])
  })

  test('the anonymous and system scopes, which have no user, read no choice and store none', async ({
    web,
    worker,
  }) => {
    const { channelId, choice, otherChoice } = await seedTwoChoices(web, worker)
    const store = (scope: Scoped<ScopeKind>) =>
      refusalOf(scope, (tx) => insertChoice(tx, channelId, ['views']))

    expect(await web.asAnonymous(readChoices)).toEqual([])
    expect(await worker.asSystem(readChoices)).toEqual([])
    expect(await web.asAnonymous(store)).toMatchObject(policyRefusal)
    expect(await worker.asSystem(store)).toMatchObject(policyRefusal)

    expect(await web.asUser(owner, readChoices)).toEqual([choice])
    expect(await web.asUser(outsider, readChoices)).toEqual([otherChoice])
  })

  test('a user scope whose user is unset reads no choice', async ({ transaction, web, worker }) => {
    await seedTwoChoices(web, worker)
    const countAs = async (userId: string) => {
      await transaction.execute(sql`select
        set_config('role', 'app_web', true),
        set_config('app.scope', 'user', true),
        set_config('app.user_id', ${userId}, true),
        set_config('app.channel_id', '', true)`)
      const result = await transaction.execute<{ n: number }>(
        sql`select count(*)::int as n from year_report_metrics`,
      )
      return result.rows[0]?.n
    }

    expect(await countAs(owner)).toBe(1)
    expect(await countAs('')).toBe(0)
  })

  test("the admin scope reads no choice, not even one of the admin's own channel", async ({
    web,
    worker,
  }) => {
    const { choice } = await seedTwoChoices(web, worker)
    expect(await web.asUser(owner, readChoices)).toEqual([choice])

    expect(await web.asAdmin(owner, readChoices)).toEqual([])
  })

  test("a channel scope reads its own channel's choice and no other", async ({ web, worker }) => {
    const { channelId, choice } = await seedTwoChoices(web, worker)

    expect(await worker.forChannel(channelId, readChoices)).toEqual([choice])
  })
})

describe('the year_report_metrics table: what it holds', () => {
  test.for([
    ['an empty list', []],
    ['an unknown name', ['views', 'impressions']],
    ['a null beside a known name', ['views', null]],
  ] as const)(
    'the database refuses %s, and the stored choice stays as it was',
    async ([, metrics], { web, worker }) => {
      const { channelId, choice } = await seedTwoChoices(web, worker)

      const refusal = await web.asUser(owner, (scope) =>
        refusalOf(scope, (tx) => saveChoice(tx, channelId, [...metrics] as Metrics)),
      )

      expect(refusal).toMatchObject(checkRefusal)
      expect(await web.asUser(owner, readChoices)).toEqual([choice])
    },
  )

  // Read back in the channel's scope, whose policy goes by the channel id alone: the membership
  // goes with the channel, so a member would read nothing whether or not the choice was deleted.
  test("deleting a channel deletes its choice and no other channel's", async ({ web, worker }) => {
    const { channelId, otherChannelId, choice, otherChoice } = await seedTwoChoices(web, worker)
    expect(await worker.forChannel(channelId, readChoices)).toEqual([choice])

    await worker.forChannel(channelId, (scope) =>
      scope.sql.delete(channels).where(eq(channels.id, channelId)),
    )

    expect(await worker.forChannel(channelId, readChoices)).toEqual([])
    expect(await worker.forChannel(otherChannelId, readChoices)).toEqual([otherChoice])
  })
})
