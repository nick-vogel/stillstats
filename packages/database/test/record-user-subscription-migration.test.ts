import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openWebDatabase, openWorkerDatabase } from '../src/open.ts'
import { channels, memberships, userSubscriptions } from '../src/schema.ts'
import type { Scoped, ScopeKind } from '../src/scopes.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'
import { recordUserSubscription } from './pro.ts'
import { seedUser } from './seed.ts'

// stillstats#643, stillstats#644 and stillstats#51: 0059, 0060, 0062, 0063 and 0065 each drop and create
// record_user_subscription in one transaction. All keep the owner, settings, grants and first ten
// arguments, and 0065 adds two with a default, so the running API image keeps calling it during and
// after the deploy. Any call waiting on the
// migration's lock rejects on commit instead of resuming with the old body, so Stripe delivers the
// event again to the new body.

const clock = () => new Date('2027-01-01T12:00:00.000Z')
const migration59 = '0059_older_other_subscription_event'
const migration60 = '0060_late_other_subscription'
const migration61 = '0061_pend_account_cancellation'
const migration62 = '0062_purge_window_and_early_renewal'
const migration63 = '0063_first_grant_lock'
const migration64 = '0064_pick_insert_owner'
const migration65 = '0065_subscription_ending'

interface FunctionMetadata {
  args: string
  result: string
  owner: string
  securityDefiner: boolean
  volatility: string
  config: string[] | null
  acl: string[]
}

async function readFunctionMetadata(pool: pg.Pool): Promise<FunctionMetadata> {
  const { rows } = await pool.query<FunctionMetadata>(`
    select
      pg_get_function_identity_arguments(p.oid) as args,
      pg_get_function_result(p.oid) as result,
      pg_get_userbyid(p.proowner) as owner,
      p.prosecdef as "securityDefiner",
      p.provolatile as volatility,
      p.proconfig as config,
      coalesce(
        (select array_agg(entry order by entry) from unnest(p.proacl::text[]) as entry),
        array[]::text[]
      ) as acl
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'record_user_subscription'
  `)
  const [row] = rows
  if (!row) throw new Error('record_user_subscription is absent from pg_proc')
  return row
}

/** The metadata with the arguments and the answer 0065 adds. */
function withEnding(before: FunctionMetadata): FunctionMetadata {
  const cancellation = 'says_cancel boolean, cancel_time timestamp with time zone'
  const args = before.args.replace('OUT outcome', `${cancellation}, OUT outcome`)
  return { ...before, args: `${args}, OUT pending_schedule text, OUT cancel_conflict boolean` }
}

async function waitForLock(
  admin: pg.Pool,
  migratorPid: number,
  settled: () => boolean,
): Promise<boolean> {
  const deadline = Date.now() + 5_000
  while (!settled() && Date.now() < deadline) {
    const { rows } = await admin.query(
      `select 1 from pg_stat_activity
        where datname = current_database()
          and pid <> $1
          and wait_event_type = 'Lock'
          and query like '%record_user_subscription(%'`,
      [migratorPid],
    )
    if (rows.length > 0) return true
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return false
}

describe('migrations from 0059 keep record_user_subscription metadata and running-API shape (stillstats#643)', () => {
  let database: MigrationDatabase
  let before: FunctionMetadata
  let after: FunctionMetadata
  const ownerId = 'migration-0059-owner'
  const strangerId = 'migration-0059-stranger'
  const channelId = randomUUID()
  const otherChannelId = randomUUID()

  beforeAll(async () => {
    database = await migrationDatabase('record_sub_migration', '0058_year_report_metrics_rpm')
    before = await database.asAdmin(readFunctionMetadata)
    await database.asAdmin(async (setup) => {
      for (const id of [ownerId, strangerId]) {
        await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
          id,
          `${id}@example.com`,
        ])
      }
      for (const [id, owner] of [
        [channelId, ownerId],
        [otherChannelId, strangerId],
      ] as const) {
        await setup.query('insert into channels (id, youtube_channel_id) values ($1, $2)', [
          id,
          `UC${id}`,
        ])
        await setup.query(
          "insert into memberships (user_id, channel_id, role) values ($1, $2, 'owner')",
          [owner, id],
        )
      }
    })
    await database.migrateOn()
    after = await database.asAdmin(readFunctionMetadata)
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('keeps the ten arguments and both answers, and preserves owner, SECURITY DEFINER, search_path, volatility and grants', () => {
    expect(after).toEqual(withEnding(before))
    expect(after).toMatchObject({
      owner: 'app_billing',
      securityDefiner: true,
      volatility: 'v',
      config: ['search_path=pg_catalog, public'],
      acl: ['app_billing=X/app_billing', 'app_web=X/app_billing'],
    })
  })

  test('still answers calls of the running API shape with the same outcomes and role guards', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: noJobs, clock })
      const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock })
      const eventCreated = new Date('2027-01-01T12:00:00.000Z')
      const periodEnd = new Date('2027-02-01T12:00:00.000Z')
      const event = {
        userId: ownerId,
        customer: 'cus_0059_a',
        subscription: 'sub_0059_a',
        plan: 'monthly' as const,
        status: 'active',
        periodEnd,
        quantity: 1,
        eventCreated,
      }

      const recorded = await web.asAnonymous((scope) => recordUserSubscription(scope, event))
      const repeated = await web.asAnonymous((scope) => recordUserSubscription(scope, event))
      const otherSub = await web.asAnonymous((scope) =>
        recordUserSubscription(scope, { ...event, subscription: 'sub_0059_other' }),
      )
      const missingUser = await web.asAnonymous((scope) =>
        recordUserSubscription(scope, {
          ...event,
          userId: 'migration-0059-nobody',
          subscription: 'sub_0059_nobody',
        }),
      )

      expect(recorded).toEqual({ outcome: 'recorded', turnedPro: [channelId] })
      expect(repeated).toEqual({ outcome: 'unchanged', turnedPro: [] })
      expect(otherSub).toEqual({ outcome: 'other_subscription', turnedPro: [] })
      expect(missingUser).toEqual({ outcome: 'no_user', turnedPro: [] })

      expect(
        await web.asUser(ownerId, (scope) =>
          scope.sql
            .select({
              subscription: userSubscriptions.stripeSubscriptionId,
              status: userSubscriptions.status,
              plan: userSubscriptions.plan,
              quantity: userSubscriptions.quantity,
              periodEnd: userSubscriptions.currentPeriodEnd,
            })
            .from(userSubscriptions),
        ),
      ).toEqual([
        {
          subscription: 'sub_0059_a',
          status: 'active',
          plan: 'monthly',
          quantity: 1,
          periodEnd,
        },
      ])
      expect(
        await web.asUser(strangerId, (scope) => scope.sql.select().from(userSubscriptions)),
      ).toEqual([])
      expect(
        await web.asUser(ownerId, (scope) =>
          scope.sql
            .execute<{ pro: boolean }>(sql`select pro_state(${channelId}::uuid) as pro`)
            .then(({ rows }) => rows[0]?.pro),
        ),
      ).toBe(true)
      expect(
        await web.asUser(ownerId, (scope) =>
          scope.sql
            .execute<{ pro: boolean }>(sql`select pro_state(${otherChannelId}::uuid) as pro`)
            .then(({ rows }) => rows[0]?.pro),
        ),
      ).toBe(false)

      const attempt = (scope: Scoped<ScopeKind>) =>
        recordUserSubscription(scope as Scoped<'anonymous'>, event)

      await expect(web.asUser(ownerId, attempt)).rejects.toMatchObject({
        cause: { message: 'record_user_subscription runs only in the anonymous scope' },
      })
      await expect(worker.forChannel(channelId, attempt)).rejects.toMatchObject({
        cause: { message: 'permission denied for function record_user_subscription' },
      })
    })
  }, 60_000)
})

describe.for([
  { previous: '0058_year_report_metrics_rpm', migration: migration59 },
  { previous: migration59, migration: migration60 },
  { previous: migration61, migration: migration62 },
  { previous: migration62, migration: migration63 },
  { previous: migration64, migration: migration65 },
])('$migration under a migration lock (stillstats#51)', ({ previous, migration }) => {
  const migrationFile = join(import.meta.dirname, '../drizzle', `${migration}.sql`)
  let database: MigrationDatabase

  beforeAll(async () => {
    database = await migrationDatabase('record_sub_deploy_window', previous)
  }, 60_000)

  afterAll(async () => {
    await database?.drop()
  })

  test('a call waiting on the migration lock rejects on commit, and sending it again records it', async () => {
    const ownerId = `deploy-window-${randomUUID()}`
    const channelId = randomUUID()
    const event = {
      userId: ownerId,
      customer: `cus_${ownerId}`,
      subscription: `sub_${ownerId}`,
      plan: 'monthly' as const,
      status: 'active',
      periodEnd: new Date('2027-02-01T12:00:00.000Z'),
      quantity: 1,
      eventCreated: new Date('2027-01-01T12:00:00.000Z'),
    }

    const before = await database.asAdmin(readFunctionMetadata)
    const statements = readFileSync(migrationFile, 'utf8')
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0)

    await database.asApp(async (appPool) => {
      const web = await openWebDatabase(appPool, { jobs: noJobs, clock })
      const worker = await openWorkerDatabase(appPool, { jobs: noJobs, clock })
      await seedUser(web, ownerId)
      await worker.forChannel(channelId, async (scope) => {
        await scope.sql
          .insert(channels)
          .values({ id: channelId, youtubeChannelId: `UC${channelId}` })
        await scope.sql.insert(memberships).values({ channelId, userId: ownerId, role: 'owner' })
      })

      await database.asMigrator(async (migratorPool) => {
        const migrator = await migratorPool.connect()
        let inTransaction = false
        try {
          const { rows: pidRows } = await migrator.query<{ pid: number }>(
            'select pg_backend_pid() as pid',
          )
          const migratorPid = pidRows[0]?.pid ?? 0

          await migrator.query('begin')
          inTransaction = true
          // Hold the table lock a DDL migration takes on user_subscriptions so the in-flight call
          // blocks until this transaction commits.
          await migrator.query('lock table user_subscriptions in access exclusive mode')
          for (const statement of statements) {
            await migrator.query(statement)
          }

          let settled = false
          const waitingCall = web
            .asAnonymous((scope) => recordUserSubscription(scope, event))
            .then(
              (answer) => ({ ok: true as const, answer }),
              (error: unknown) => ({ ok: false as const, error }),
            )
            .finally(() => {
              settled = true
            })

          const waited = await database.asAdmin((admin) =>
            waitForLock(admin, migratorPid, () => settled),
          )
          await migrator.query('commit')
          inTransaction = false

          const firstAttempt = await waitingCall
          expect(await database.asAdmin(readFunctionMetadata)).toEqual(
            migration === migration65 ? withEnding(before) : before,
          )
          expect(waited).toBe(true)
          expect(firstAttempt).toMatchObject({
            ok: false,
            error: {
              cause: { message: expect.stringContaining('cache lookup failed for function') },
            },
          })
        } finally {
          if (inTransaction) await migrator.query('rollback').catch(() => {})
          migrator.release()
        }
      })

      expect(
        await web.asUser(ownerId, (scope) =>
          scope.sql.select({ status: userSubscriptions.status }).from(userSubscriptions),
        ),
      ).toEqual([])

      const retry = await web.asAnonymous((scope) => recordUserSubscription(scope, event))
      expect(retry).toEqual({ outcome: 'recorded', turnedPro: [channelId] })
      expect(
        await web.asUser(ownerId, (scope) =>
          scope.sql
            .select({
              subscription: userSubscriptions.stripeSubscriptionId,
              status: userSubscriptions.status,
            })
            .from(userSubscriptions),
        ),
      ).toEqual([{ subscription: event.subscription, status: 'active' }])
    })
  }, 60_000)
})
