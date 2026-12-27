// Limits: the token vault is a stub, whose disconnect stands in for the time Google takes to answer
// a revoke, so these tests show the order the deletion works in, not a revoke. They commit, on
// connections of their own, so each has a database of its own.
import { randomUUID } from 'node:crypto'
import { createAccounts } from '@creator-analytics/accounts'
import {
  accountCancellations,
  type JobQueue,
  openWebDatabase,
  openWorkerDatabase,
  type Scoped,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { type MigrationDatabase, migrationDatabase } from '@creator-analytics/database/testing'
import {
  createProGrant,
  pendDeletedAccountCancellation,
  recordSubscription,
  requestAccountCancellation,
} from '@creator-analytics/entitlements'
import { requestDeletion } from '@creator-analytics/retention-engine'
import type { TokenVault } from '@creator-analytics/token-vault'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'

const now = new Date('2026-12-27T12:00:00.000Z')

describe('an account deletion beside a payment or another deletion (stillstats#671)', () => {
  let database: MigrationDatabase
  let userId: string
  let sent: string[]
  const jobs: JobQueue = {
    send: async (_tx, name) => {
      sent.push(name)
      return randomUUID()
    },
    count: () => Promise.reject(new Error('No count in this test')),
  }

  beforeAll(async () => {
    database = await migrationDatabase('delete_user_races')
  }, 60_000)
  afterAll(async () => {
    await database?.drop()
  })

  beforeEach(async () => {
    userId = `race-${randomUUID()}`
    sent = []
    await database.asAdmin(async (setup) => {
      await setup.query('delete from account_cancellations')
      await setup.query('insert into users (id, name, email) values ($1, $1, $2)', [
        userId,
        `${userId}@example.com`,
      ])
    })
  })

  function scopes<T>(work: (web: WebDatabase, worker: WorkerDatabase) => Promise<T>): Promise<T> {
    return database.asApp(async (pool) =>
      work(
        await openWebDatabase(pool, { jobs, clock: () => now }),
        await openWorkerDatabase(pool, { jobs, clock: () => now }),
      ),
    )
  }

  const pay = (web: WebDatabase) =>
    web.asAnonymous((tx) =>
      recordSubscription(tx, {
        userId,
        legacyChannelId: null,
        customer: 'cus_race',
        subscription: `sub_${userId}`,
        plan: 'monthly',
        status: 'active',
        periodEnd: null,
        quantity: 1,
        purgeAfter: null,
        eventCreated: now,
      }),
    )

  /** Without a channel, a deletion asks Google nothing. */
  const holdChannel = () =>
    database.asAdmin(async (setup) => {
      const channelId = randomUUID()
      await setup.query('insert into channels (id, youtube_channel_id) values ($1, $2)', [
        channelId,
        `UC${channelId}`,
      ])
      await setup.query(
        "insert into memberships (user_id, channel_id, role) values ($1, $2, 'owner')",
        [userId, channelId],
      )
    })

  /** The deletion as `DELETE /api/me` runs it; `revoke` runs while Google is asked. */
  const deleteUser = (
    web: WebDatabase,
    { revoke, pended }: { revoke?: () => Promise<unknown>; pended?: () => Promise<unknown> } = {},
  ) =>
    web.asUser(userId, (tx) =>
      createAccounts({
        vault: {
          disconnect: async (tx: Scoped<'user'>, channelId: string) => {
            await revoke?.()
            await requestDeletion(tx, channelId, 'user_deletion')
            return { revokedAtGoogle: true }
          },
        } as unknown as TokenVault,
      }).deleteUser(tx, async () => {
        await requestAccountCancellation(tx)
        await pended?.()
      }),
    )

  const pendedOf = async (worker: WorkerDatabase) =>
    (await worker.asSystem((tx) => tx.sql.select().from(accountCancellations))).map(
      (row) => row.stripeSubscriptionId,
    )

  const waitingOnLock = () =>
    database.asAdmin(async (admin) => {
      const { rows } = await admin.query<{ waiting: number }>(
        `select count(*)::int as waiting from pg_locks
         where locktype = 'advisory' and not granted and objsubid = 2
           and database = (select oid from pg_database where datname = current_database())`,
      )
      return rows[0]?.waiting ?? 0
    })

  test('a payment recorded while Google is asked to revoke is pended by the deletion', async () => {
    await holdChannel()
    await scopes(async (web, worker) => {
      let outcome: string | undefined
      await deleteUser(web, {
        revoke: async () => {
          outcome = await pay(web)
        },
      })

      expect(outcome).toBe('recorded')
      expect(await pendedOf(worker)).toEqual([`sub_${userId}`])
    })
  })

  test('a payment that lands as the user row goes waits for the deletion and finds no user', async () => {
    await scopes(async (web, worker) => {
      let paying: Promise<string> | undefined
      await deleteUser(web, {
        pended: async () => {
          paying = pay(web)
          await Promise.race([
            paying,
            vi.waitFor(async () => expect(await waitingOnLock()).toBe(1), { timeout: 5_000 }),
          ])
        },
      })

      expect(await paying).toBe('no_user')
      // As the deletion does with the paid Checkout it then finds at Stripe.
      await web.asAnonymous((tx) => pendDeletedAccountCancellation(tx, `sub_${userId}`))
      expect(await pendedOf(worker)).toEqual([`sub_${userId}`])
    })
  })

  test('a grant given as the user row goes waits for the deletion and finds no user', async () => {
    await scopes(async (web) => {
      let granting: Promise<unknown> | undefined
      await deleteUser(web, {
        pended: async () => {
          granting = web.asAdmin('races-admin', (tx) =>
            createProGrant(tx, { email: `${userId}@example.com`, blocks: 1, endsAt: null }),
          )
          granting.catch(() => {})
          await vi.waitFor(async () => expect(await waitingOnLock()).toBe(1), { timeout: 5_000 })
        },
      })

      await expect(granting).resolves.toEqual({ ok: false, refusal: 'no_user' })
    })
  })

  test('a deletion of a user whose subscription is already pended goes through, and sends no second job', async () => {
    await scopes(async (web, worker) => {
      await pay(web)
      await database.asAdmin((setup) =>
        setup.query(
          'insert into account_cancellations (id, stripe_subscription_id, created_at) values ($1, $2, $3)',
          [randomUUID(), `sub_${userId}`, now],
        ),
      )
      sent = []

      await deleteUser(web)

      expect(await pendedOf(worker)).toEqual([`sub_${userId}`])
      expect(sent).toEqual([])
    })
  })

  test('two deletions of a paid user at once both go through, and pend one cancellation', async () => {
    await scopes(async (web, worker) => {
      await pay(web)
      sent = []
      let second: Promise<unknown> | undefined
      await deleteUser(web, {
        pended: async () => {
          second = deleteUser(web)
          second.catch(() => {})
          await vi.waitFor(async () => expect(await waitingOnLock()).toBe(1), { timeout: 5_000 })
        },
      })

      await expect(second).resolves.toMatchObject({ revokedAtGoogle: true })
      expect(await pendedOf(worker)).toEqual([`sub_${userId}`])
      expect(sent).toEqual(['cancelAccountSubscription', 'accountCancellationAlarm'])
    })
  })
})
