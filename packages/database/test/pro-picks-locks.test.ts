import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openWebDatabase, openWorkerDatabase } from '../src/open.ts'
import { channels, memberships, proEnds, proPicks } from '../src/schema.ts'
import type { Scoped, WebDatabase, WorkerDatabase } from '../src/scopes.ts'
import { type MigrationDatabase, migrationDatabase, noJobs } from './migration-database.ts'
import {
  endGrant,
  grantBlocks,
  type PickAnswer,
  pickChannel,
  recordUserSubscription,
  unpickChannel,
} from './pro.ts'
import { seedUser } from './seed.ts'

// stillstats#21: pick_pro_channel and unpick_pro_channel lock before they read, so two tabs picking
// the last free slot at once leave one picked and the other refused. The harness's `test` runs
// every scope as a savepoint on one connection, one at a time, so it cannot show two picks at once.
// This file opens the web and worker databases on a pool, as the API and worker do, in a database
// of its own, so each scope is a transaction on a connection of its own and two can run at once.
// Its setup commits, and the database is dropped at the end.
//
// Limits: which of two picks that arrive together takes the lock first is Postgres's choice, so
// each test fixes the order: it holds the first pick's transaction open until the second is seen
// waiting on a lock, or has answered, and only then lets the first commit.

const now = new Date('2027-01-01T12:00:00.000Z')
const clock = () => now
const dayMs = 24 * 60 * 60 * 1000

let database: MigrationDatabase

beforeAll(async () => {
  database = await migrationDatabase('pro_picks_locks')
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

interface Databases {
  pool: pg.Pool
  web: WebDatabase
  worker: WorkerDatabase
}

function withDatabases<T>(work: (databases: Databases) => Promise<T>): Promise<T> {
  return database.asApp(async (pool) => {
    const web = await openWebDatabase(pool, { jobs: noJobs, clock })
    const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock })
    return work({ pool, web, worker })
  })
}

/** Connects a channel the user owns, `minutesAgo` minutes before now, and answers it. */
async function connectChannel(
  { worker }: Databases,
  ownerId: string,
  minutesAgo: number,
): Promise<string> {
  const channelId = randomUUID()
  await worker.forChannel(channelId, async (scope) => {
    await scope.sql.insert(channels).values({ id: channelId, youtubeChannelId: `UC${channelId}` })
    await scope.sql.insert(memberships).values({
      channelId,
      userId: ownerId,
      role: 'owner',
      createdAt: new Date(now.getTime() - minutesAgo * 60 * 1000),
    })
  })
  return channelId
}

/**
 * An owner with `count` channels, connected in order, whose subscription of one block filled a
 * slot with each of the first `picked`, committed; answers the owner and the channels.
 */
async function ownerWithChannels(
  databases: Databases,
  count: number,
  picked: number,
): Promise<{ ownerId: string; ids: string[] }> {
  const { web } = databases
  const ownerId = `locks-owner-${randomUUID()}`
  await seedUser(web, ownerId)
  const connect = (n: number) => connectChannel(databases, ownerId, count - n)
  const ids: string[] = []
  for (let n = 1; n <= picked; n++) ids.push(await connect(n))
  await web.asAnonymous((scope) =>
    recordUserSubscription(scope, {
      userId: ownerId,
      customer: `cus_${ownerId}`,
      subscription: `sub_${ownerId}`,
      plan: 'monthly',
      status: 'active',
      periodEnd: null,
      quantity: 1,
      eventCreated: now,
    }),
  )
  for (let n = picked + 1; n <= count; n++) ids.push(await connect(n))
  return { ownerId, ids }
}

function proStatesOf({ web }: Databases, ownerId: string, ids: string[]) {
  return web.asUser(ownerId, async (scope) => {
    const states: boolean[] = []
    for (const id of ids) {
      const { rows } = await scope.sql.execute<{ pro: boolean }>(
        sql`select pro_state(${id}::uuid) as pro`,
      )
      states.push(rows[0]?.pro === true)
    }
    return states
  })
}

/** Whether a session of this database waits on a lock in a pick or an unpick, until `settled`. */
async function seenWaiting(
  pool: pg.Pool,
  settled: () => boolean,
  call = '%pro_channel(%',
): Promise<boolean> {
  const deadline = Date.now() + 5_000
  while (!settled() && Date.now() < deadline) {
    const { rows } = await pool.query(
      `select 1 from pg_stat_activity
        where datname = current_database() and pid <> pg_backend_pid()
          and wait_event_type = 'Lock' and query like $1`,
      [call],
    )
    if (rows.length > 0) return true
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return false
}

type Change = (scope: Scoped<'user'>) => Promise<PickAnswer>

/**
 * Runs `first` in the owner's user scope and holds its transaction open while `second` runs in
 * another, until `second` is seen waiting on a lock or has answered, then runs `meanwhile`; answers
 * both, and whether `second` waited.
 */
async function whileTheFirstHolds(
  { pool, web }: Databases,
  ownerId: string,
  first: Change,
  second: Change,
  meanwhile: () => Promise<unknown> = async () => {},
) {
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  let answered = () => {}
  const firstAnswered = new Promise<void>((resolve) => {
    answered = resolve
  })
  const firstScope = web.asUser(ownerId, async (scope) => {
    const answer = await first(scope)
    answered()
    await released
    return answer
  })
  await Promise.race([firstAnswered, firstScope])
  let settled = false
  const secondScope = web.asUser(ownerId, second).finally(() => {
    settled = true
  })
  const waited = await seenWaiting(pool, () => settled)
  await meanwhile()
  release()
  const [firstAnswer, secondAnswer] = await Promise.all([firstScope, secondScope])
  return { first: firstAnswer, second: secondAnswer, waited }
}

describe('the locks of pick_pro_channel and unpick_pro_channel, on connections of their own (stillstats#21)', () => {
  test('two picks of the last free slot at once: the second waits for the first, counts its pick and is refused', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids } = await ownerWithChannels(databases, 5, 3)
      const [, , , fourth = '', fifth = ''] = ids

      const answers = await whileTheFirstHolds(
        databases,
        ownerId,
        (scope) => pickChannel(scope, fourth),
        (scope) => pickChannel(scope, fifth),
      )

      expect(answers).toEqual({
        first: { outcome: 'picked', turnedPro: [fourth] },
        second: { outcome: 'no_free_slot', turnedPro: [] },
        waited: true,
      })
      expect(await proStatesOf(databases, ownerId, ids)).toEqual([true, true, true, true, false])
    })
  })

  test.for([
    {
      change: 'disconnected',
      outcome: 'not_connected',
      end: (scope: Scoped<'channel'>) => scope.sql.delete(memberships),
    },
    {
      change: 'given to another owner',
      outcome: 'not_owner',
      end: (scope: Scoped<'channel'>) => scope.sql.update(memberships).set({ role: sql`'member'` }),
    },
  ])(
    'a pick that waits while its channel is $change answers $outcome and picks nothing (stillstats#55)',
    async ({ outcome, end }) => {
      await withDatabases(async (databases) => {
        const { ownerId, ids } = await ownerWithChannels(databases, 5, 4)
        const [, , , fourth = '', fifth = ''] = ids

        const answers = await whileTheFirstHolds(
          databases,
          ownerId,
          (scope) => unpickChannel(scope, fourth, new Date(now.getTime() + 30 * dayMs)),
          (scope) => pickChannel(scope, fifth),
          () =>
            databases.worker.forChannel(fifth, (scope) =>
              end(scope).where(eq(memberships.channelId, fifth)),
            ),
        )

        expect(answers.waited).toBe(true)
        expect(answers.second).toEqual({ outcome, turnedPro: [] })
        const picks = await databases.worker.forChannel(fifth, (scope) =>
          scope.sql.select().from(proPicks),
        )
        expect(picks).toEqual([])
      })
    },
  )

  test('a pick the database refuses for any other reason still fails with its error', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids } = await ownerWithChannels(databases, 2, 1)
      await database.asAdmin((admin) => admin.query('revoke insert on pro_picks from app_pro_pick'))
      try {
        const picking = databases.web.asUser(ownerId, (scope) => pickChannel(scope, ids[1] ?? ''))

        await expect(picking).rejects.toMatchObject({
          cause: { message: 'permission denied for table pro_picks' },
        })
      } finally {
        await database.asAdmin((admin) => admin.query('grant insert on pro_picks to app_pro_pick'))
      }
    })
  })

  test('an unpick waits for a pick in flight, in the same lock order', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids } = await ownerWithChannels(databases, 4, 3)
      const [first = '', , , fourth = ''] = ids

      const answers = await whileTheFirstHolds(
        databases,
        ownerId,
        (scope) => pickChannel(scope, fourth),
        (scope) => unpickChannel(scope, first, new Date(now.getTime() + 30 * dayMs)),
      )

      expect(answers).toEqual({
        first: { outcome: 'picked', turnedPro: [fourth] },
        second: { outcome: 'unpicked', turnedPro: [] },
        waited: true,
      })
      expect(await proStatesOf(databases, ownerId, ids)).toEqual([false, true, true, true])
    })
  })
})

/**
 * A user with `count` channels, connected in order, and no subscription, whose grant of one block
 * filled a slot with each of the first `picked`, committed; answers the user, the channels and the
 * grant.
 */
async function grantedWithChannels(
  databases: Databases,
  count: number,
  picked: number,
): Promise<{ ownerId: string; ids: string[]; grantId: string }> {
  const { web } = databases
  const ownerId = `locks-granted-${randomUUID()}`
  await seedUser(web, ownerId)
  const connect = (n: number) => connectChannel(databases, ownerId, count - n)
  const ids: string[] = []
  for (let n = 1; n <= picked; n++) ids.push(await connect(n))
  const { grantId } = await grantBlocks(web, { email: `${ownerId}@example.com`, blocks: 1 })
  for (let n = picked + 1; n <= count; n++) ids.push(await connect(n))
  if (!grantId) throw new Error('The grant was not made')
  return { ownerId, ids, grantId }
}

function purgesOf({ web }: Databases, ownerId: string, ids: string[]) {
  return web.asUser(ownerId, async (scope) => {
    const rows = await scope.sql
      .select({ channelId: proEnds.channelId, purgeAfter: proEnds.purgeAfter })
      .from(proEnds)
    return ids.map((id) => rows.find((row) => row.channelId === id)?.purgeAfter ?? null)
  })
}

/**
 * Runs `first` and holds its transaction open while `second` runs, until `second` is seen waiting
 * on a lock in a statement like `call`, or has answered; answers both, and whether `second` waited.
 */
async function holding<A, B>(
  pool: pg.Pool,
  first: (hold: <T>(answer: T) => Promise<T>) => Promise<A>,
  second: () => Promise<B>,
  call: string,
) {
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  let answered = () => {}
  const firstAnswered = new Promise<void>((resolve) => {
    answered = resolve
  })
  const firstScope = first(async (answer) => {
    answered()
    await released
    return answer
  })
  await Promise.race([firstAnswered, firstScope])
  let settled = false
  const secondScope = second().finally(() => {
    settled = true
  })
  const waited = await seenWaiting(pool, () => settled, call)
  release()
  const [firstAnswer, secondAnswer] = await Promise.all([firstScope, secondScope])
  return { first: firstAnswer, second: secondAnswer, waited }
}

describe('the locks of a user with grants and no subscription row (stillstats#24)', () => {
  const purgeAfter = new Date(now.getTime() + 30 * dayMs)

  test("two picks of a granted user's last free slot at once: the second waits, counts the first's pick and is refused", async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids } = await grantedWithChannels(databases, 5, 3)
      const [, , , fourth = '', fifth = ''] = ids

      const answers = await whileTheFirstHolds(
        databases,
        ownerId,
        (scope) => pickChannel(scope, fourth),
        (scope) => pickChannel(scope, fifth),
      )

      expect(answers).toEqual({
        first: { outcome: 'picked', turnedPro: [fourth] },
        second: { outcome: 'no_free_slot', turnedPro: [] },
        waited: true,
      })
      expect(await proStatesOf(databases, ownerId, ids)).toEqual([true, true, true, true, false])
    })
  })

  test('a grant ending while a pick of the last slot runs waits for it, and takes the pick out with the others', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids, grantId } = await grantedWithChannels(databases, 4, 3)
      const [, , , fourth = ''] = ids

      const answers = await holding(
        databases.pool,
        (hold) => databases.web.asUser(ownerId, (scope) => pickChannel(scope, fourth).then(hold)),
        () => databases.web.asAdmin('locks-admin', (scope) => endGrant(scope, grantId, purgeAfter)),
        '%end_pro_grant(%',
      )

      expect(answers).toEqual({
        first: { outcome: 'picked', turnedPro: [fourth] },
        second: 'ended',
        waited: true,
      })
      expect(await proStatesOf(databases, ownerId, ids)).toEqual([false, false, false, false])
      expect(await purgesOf(databases, ownerId, ids)).toEqual(ids.map(() => purgeAfter))
    })
  })

  test('a pick while a grant ends waits for the end, and finds no free slot', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids, grantId } = await grantedWithChannels(databases, 4, 3)
      const [, , , fourth = ''] = ids

      const answers = await holding(
        databases.pool,
        (hold) =>
          databases.web.asAdmin('locks-admin', (scope) =>
            endGrant(scope, grantId, purgeAfter).then(hold),
          ),
        () => databases.web.asUser(ownerId, (scope) => pickChannel(scope, fourth)),
        '%pro_channel(%',
      )

      expect(answers).toEqual({
        first: 'ended',
        second: { outcome: 'no_free_slot', turnedPro: [] },
        waited: true,
      })
      expect(await proStatesOf(databases, ownerId, ids)).toEqual([false, false, false, false])
      expect(await purgesOf(databases, ownerId, ids)).toEqual([
        purgeAfter,
        purgeAfter,
        purgeAfter,
        null,
      ])
    })
  })
})

/** A user with `count` channels, connected in order, no subscription row and no grant, committed. */
async function freeWithChannels(
  databases: Databases,
  count: number,
): Promise<{ ownerId: string; ids: string[] }> {
  const ownerId = `locks-free-${randomUUID()}`
  await seedUser(databases.web, ownerId)
  const ids: string[] = []
  for (let n = 1; n <= count; n++) ids.push(await connectChannel(databases, ownerId, count - n))
  return { ownerId, ids }
}

type Hold = <T>(answer: T) => Promise<T>
const atOnce: Hold = (answer) => Promise.resolve(answer)

/** The user's first subscription, of one block, held open by `hold`. */
const subscribeFirst = ({ web }: Databases, ownerId: string, hold: Hold) =>
  web.asAnonymous(async (scope) =>
    hold(
      await recordUserSubscription(scope, {
        userId: ownerId,
        customer: `cus_${ownerId}`,
        subscription: `sub_${ownerId}`,
        plan: 'monthly',
        status: 'active',
        periodEnd: null,
        quantity: 1,
        eventCreated: now,
      }),
    ),
  )

describe('two firsts of a user with no subscription row and no grant, at once (stillstats#49, stillstats#60)', () => {
  type First = (
    databases: Databases,
    ownerId: string,
    hold: Hold,
  ) => Promise<{ outcome?: string | undefined; turnedPro: string[] }>

  const grant: First = ({ web }, ownerId, hold) =>
    web.asAdmin('locks-admin', async (scope) => {
      const { rows } = await scope.sql.execute<{ outcome: string; turned_pro: string[] }>(
        sql`select outcome, turned_pro from create_pro_grant(${`${ownerId}@example.com`}, 1, null)`,
      )
      return hold({ outcome: rows[0]?.outcome, turnedPro: rows[0]?.turned_pro ?? [] })
    })

  const grantCall = '%create_pro_grant(%'
  const subscriptionCall = '%record_user_subscription(%'

  test.for([
    { name: 'two grants', first: grant, second: grant, call: grantCall },
    {
      name: 'a grant, then a subscription',
      first: grant,
      second: subscribeFirst,
      call: subscriptionCall,
    },
    { name: 'a subscription, then a grant', first: subscribeFirst, second: grant, call: grantCall },
  ])(
    '$name: the second waits, and turns the next 4 channels Pro',
    async ({ first, second, call }) => {
      await withDatabases(async (databases) => {
        const { ownerId, ids } = await freeWithChannels(databases, 9)

        const answers = await holding(
          databases.pool,
          (hold) => first(databases, ownerId, hold),
          () => second(databases, ownerId, atOnce),
          call,
        )

        expect(answers.waited).toBe(true)
        expect(answers.first.turnedPro).toEqual(ids.slice(0, 4))
        expect(answers.second.turnedPro).toEqual(ids.slice(4, 8))
        expect(await proStatesOf(databases, ownerId, ids)).toEqual([...Array(8).fill(true), false])
      })
    },
  )
})

describe("a granted user's first subscription, still open (stillstats#60)", () => {
  const purgeAfter = new Date(now.getTime() + 30 * dayMs)

  test('a grant that ends then waits for it, and takes out the channels past the paid slots', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids, grantId } = await grantedWithChannels(databases, 8, 4)

      const answers = await holding(
        databases.pool,
        (hold) => subscribeFirst(databases, ownerId, hold),
        () => databases.web.asAdmin('locks-admin', (scope) => endGrant(scope, grantId, purgeAfter)),
        '%end_pro_grant(%',
      )

      expect(answers).toMatchObject({ first: { outcome: 'recorded' }, second: 'ended' })
      expect(await proStatesOf(databases, ownerId, ids)).toEqual([
        ...Array(4).fill(true),
        ...Array(4).fill(false),
      ])
      expect(await purgesOf(databases, ownerId, ids)).toEqual([
        ...Array(4).fill(null),
        ...Array(4).fill(purgeAfter),
      ])
      const picks = await databases.web.asUser(ownerId, (scope) =>
        scope.sql.select({ channelId: proPicks.channelId }).from(proPicks),
      )
      expect(picks.map(({ channelId }) => channelId).sort()).toEqual(ids.slice(0, 4).sort())
    })
  })

  test('a pick of a channel connected since then waits for it, and takes a paid slot', async () => {
    await withDatabases(async (databases) => {
      const { ownerId, ids } = await grantedWithChannels(databases, 4, 4)
      let fifth = ''

      const answers = await holding(
        databases.pool,
        (hold) =>
          subscribeFirst(databases, ownerId, async (answer) => {
            fifth = await connectChannel(databases, ownerId, 0)
            return hold(answer)
          }),
        () => databases.web.asUser(ownerId, (scope) => pickChannel(scope, fifth)),
        '%pro_channel(%',
      )

      expect(answers.second).toEqual({ outcome: 'picked', turnedPro: [fifth] })
      expect(await proStatesOf(databases, ownerId, [...ids, fifth])).toEqual(Array(5).fill(true))
    })
  })
})
