import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect } from 'vitest'
import { openWebDatabase, openWorkerDatabase } from '../src/open.ts'
import { accountCancellations } from '../src/schema.ts'
import type { Scoped, ScopeKind } from '../src/scopes.ts'
import { test } from './harness.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'
import { recordUserSubscription } from './pro.ts'
import { seedChannel } from './seed.ts'

const pendedAt = new Date('2026-12-27T12:00:00.000Z')

function pend(subscription: string, cancellation = randomUUID()) {
  return (scope: Scoped<ScopeKind>) =>
    scope.sql
      .execute<{ pended: boolean }>(
        sql`select pend_account_cancellation(${cancellation}::uuid, ${subscription}, ${pendedAt.toISOString()}::timestamptz) as pended`,
      )
      .then(({ rows }) => rows[0]?.pended)
}

/** The error a statement fails with, run in a savepoint so a refusal leaves the scope usable. */
function refusalOf(scope: Scoped<ScopeKind>, statement: (scope: Scoped<ScopeKind>) => unknown) {
  return scope.sql
    .transaction(async (attempt) => {
      await statement({ ...scope, sql: attempt })
    })
    .then(
      () => undefined,
      (error: unknown) => error,
    )
}

const readPended = (scope: Scoped<ScopeKind>) => scope.sql.select().from(accountCancellations)

const ownerId = 'cancellation-owner'

/** The owner's paid subscription, as an event of Stripe's created then records it. */
const subscriptionOf = (subscription: string, eventCreated: Date) => ({
  userId: ownerId,
  customer: 'cus_test_owner',
  subscription,
  plan: 'monthly' as const,
  status: 'active',
  periodEnd: null,
  eventCreated,
})

describe('pend_account_cancellation, the pending cancellation of a user already gone (stillstats#671)', () => {
  test('pends a subscription no user holds, once while it is pending, and again once it is done', async ({
    web,
    worker,
  }) => {
    const [first, again] = [randomUUID(), randomUUID()]

    expect(await web.asAnonymous(pend('sub_test_gone', first))).toBe(true)
    expect(await web.asAnonymous(pend('sub_test_gone'))).toBe(false)
    expect(await worker.asSystem(readPended)).toEqual([
      { id: first, stripeSubscriptionId: 'sub_test_gone', createdAt: pendedAt },
    ])

    await worker.asSystem((scope) => scope.sql.delete(accountCancellations))
    expect(await web.asAnonymous(pend('sub_test_gone', again))).toBe(true)
  })

  test('never pends a subscription a user holds', async ({ web, worker }) => {
    await seedChannel(web, worker, ownerId)
    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, subscriptionOf('sub_test_owned', scope.now)),
    )

    expect(await web.asAnonymous(pend('sub_test_owned'))).toBe(false)
    expect(await worker.asSystem(readPended)).toEqual([])
  })

  test('runs only in the anonymous scope, which reads and writes no pending cancellation itself', async ({
    web,
    worker,
  }) => {
    const channelId = await seedChannel(web, worker, ownerId)
    await web.asAnonymous(pend('sub_test_gone'))
    const attempt = (scope: Scoped<ScopeKind>) => refusalOf(scope, pend('sub_test_scope'))
    const refused = {
      cause: { message: 'pend_account_cancellation runs only in the anonymous scope' },
    }
    const denied = {
      cause: { message: 'permission denied for function pend_account_cancellation' },
    }

    expect(await web.asUser(ownerId, attempt)).toMatchObject(refused)
    expect(await web.asAdmin(ownerId, attempt)).toMatchObject(refused)
    expect(await worker.forChannel(channelId, attempt)).toMatchObject(denied)
    expect(await worker.asSystem(attempt)).toMatchObject(denied)
    expect(await web.asAnonymous(readPended)).toEqual([])
    expect(
      await web.asAnonymous((scope) =>
        refusalOf(scope, (own) =>
          own.sql.insert(accountCancellations).values({
            id: randomUUID(),
            stripeSubscriptionId: 'sub_test_own',
            createdAt: pendedAt,
          }),
        ),
      ),
    ).toMatchObject({
      cause: {
        message: 'new row violates row-level security policy for table "account_cancellations"',
      },
    })
  })
})

describe('migration 0061 and the images that run before it (stillstats#671)', () => {
  let database: MigrationDatabase
  const waiting = randomUUID()
  const [first, second] = [randomUUID(), randomUUID()].toSorted() as [string, string]
  const third = randomUUID()
  const twice = 'sub_test_twice'
  let migrated: { id: string; forced: boolean }[]

  beforeAll(async () => {
    database = await migrationDatabase('account_cancellations', '0060_late_other_subscription')
    await database.asAdmin(async (setup) => {
      await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
        ownerId,
        `${ownerId}@example.com`,
      ])
      await setup.query('insert into account_cancellations values ($1, $2, $3)', [
        waiting,
        'sub_test_waiting',
        pendedAt,
      ])
      const hourLater = new Date(pendedAt.getTime() + 60 * 60 * 1000)
      await setup.query(
        'insert into account_cancellations values ($1, $4, $6), ($2, $4, $5), ($3, $4, $5)',
        [third, second, first, twice, pendedAt, hourLater],
      )
    })
    await database.asMigrator((migrator) =>
      migrator.query('alter table account_cancellations force row level security'),
    )
    await database.migrateOn()
    const { rows } = await database.asAdmin((admin) =>
      admin.query<{ id: string; forced: boolean }>(
        `select a.id, c.relforcerowsecurity as forced
         from account_cancellations a, pg_class c
         where c.oid = 'account_cancellations'::regclass and a.stripe_subscription_id = $1`,
        [twice],
      ),
    )
    migrated = rows
    await database.asAdmin((setup) =>
      setup.query('delete from account_cancellations where stripe_subscription_id = $1', [twice]),
    )
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('keeps the oldest of a subscription pended more than once, under forced row-level security', () => {
    expect(migrated).toEqual([{ id: first, forced: true }])
  })

  test("keeps a cancellation pended before it, and still takes the running API's own and the running worker's removal", async () => {
    await database.asApp(async (pool) => {
      const clock = () => pendedAt
      const web = await openWebDatabase(pool, { jobs: noJobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock })
      const own = randomUUID()
      await web.asAnonymous((scope) =>
        recordUserSubscription(scope, subscriptionOf('sub_test_own', scope.now)),
      )

      await web.asUser(ownerId, (scope) =>
        scope.sql
          .insert(accountCancellations)
          .values({ id: own, stripeSubscriptionId: 'sub_test_own', createdAt: pendedAt }),
      )

      const ids = (await worker.asSystem(readPended)).map(({ id }) => id)
      expect(ids.toSorted()).toEqual([waiting, own].toSorted())
      await worker.asSystem((scope) => scope.sql.delete(accountCancellations))
      expect(await worker.asSystem(readPended)).toEqual([])
    })
  })
})
