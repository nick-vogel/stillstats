import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { channels, memberships, proPicks, userSubscriptions } from '../src/schema.ts'
import type { Scoped, ScopeKind, WebDatabase, WorkerDatabase } from '../src/scopes.ts'
import { test } from './harness.ts'
import { cancelRemoval, recordUserSubscription, scheduleRemoval, unpickChannel } from './pro.ts'
import { seedUser } from './seed.ts'

const ownerId = 'removals-owner'
const otherId = 'removals-other'
const connectedAt = new Date('2026-11-17T12:00:00.000Z')

/** The time `n` minutes after the first channel was connected. */
const connected = (n: number) => new Date(connectedAt.getTime() + n * 60 * 1000)

/** A channel the user owns, connected at `at`, with no pick and no end of Pro. */
async function ownedChannel(web: WebDatabase, worker: WorkerDatabase, userId: string, at: Date) {
  await seedUser(web, userId)
  const channelId = randomUUID()
  await worker.forChannel(channelId, async (scope) => {
    await scope.sql.insert(channels).values({ id: channelId, youtubeChannelId: `UC${channelId}` })
    await scope.sql.insert(memberships).values({ channelId, userId, role: 'owner', createdAt: at })
  })
  return channelId
}

async function ownedChannels(
  web: WebDatabase,
  worker: WorkerDatabase,
  userId: string,
  count: number,
) {
  const ids: string[] = []
  for (let n = 1; n <= count; n++) ids.push(await ownedChannel(web, worker, userId, connected(n)))
  return ids
}

/** The user subscribes to `quantity` blocks, whose fill picks their oldest channels. */
function subscribe(web: WebDatabase, userId: string, quantity = 2) {
  return web.asAnonymous((scope) =>
    recordUserSubscription(scope, {
      userId,
      customer: `cus_${userId}`,
      subscription: `sub_${userId}`,
      plan: 'monthly',
      status: 'active',
      periodEnd: null,
      quantity,
      eventCreated: connected(100),
    }),
  )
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

function pendingOf(web: WebDatabase, userId: string) {
  return web.asUser(userId, (scope) =>
    scope.sql
      .select({
        schedule: userSubscriptions.removalScheduleId,
        quantity: userSubscriptions.removalQuantity,
      })
      .from(userSubscriptions),
  )
}

function marksOf(web: WebDatabase, userId: string) {
  return web.asUser(userId, (scope) =>
    scope.sql
      .select({ channelId: proPicks.channelId })
      .from(proPicks)
      .where(eq(proPicks.leavesWithRemoval, true))
      .then((rows) => rows.map(({ channelId }) => channelId).sort()),
  )
}

/** A disconnect: it ends the ownership at once, and the pick stays until the worker's deletion. */
function disconnect(worker: WorkerDatabase, channelId: string) {
  return worker.forChannel(channelId, (scope) =>
    scope.sql.delete(memberships).where(eq(memberships.channelId, channelId)),
  )
}

const removal = (leaving: string[]) => (scope: Scoped<'user'>) =>
  scheduleRemoval(scope, { schedule: 'sub_sched_removals', blocks: 1, leaving })

describe("schedule_block_removal and cancel_block_removal, the owner's pending block removal (stillstats#23)", () => {
  test('a removal records its schedule and its blocks after the cut, and marks the chosen picks', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)

    const outcome = await web.asUser(ownerId, removal([ids[4] ?? '', ids[5] ?? '']))

    expect(outcome).toBe('scheduled')
    expect(await pendingOf(web, ownerId)).toEqual([{ schedule: 'sub_sched_removals', quantity: 1 }])
    expect(await marksOf(web, ownerId)).toEqual([ids[4], ids[5]].sort())
  })

  test('a second removal replaces the marks of the first', async ({ web, worker }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)
    await web.asUser(ownerId, removal([ids[4] ?? '', ids[5] ?? '']))

    await web.asUser(ownerId, removal([ids[0] ?? '', ids[1] ?? '']))

    expect(await marksOf(web, ownerId)).toEqual([ids[0], ids[1]].sort())
  })

  test('an undo that names a schedule clears that one alone, and leaves a removal made since (stillstats#57)', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)
    await web.asUser(ownerId, removal([ids[0] ?? '', ids[1] ?? '']))

    expect(
      await web.asUser(ownerId, (scope) => cancelRemoval(scope, 'sub_sched_released')),
    ).toEqual({ outcome: 'unchanged', schedule: null })
    expect(await pendingOf(web, ownerId)).toEqual([{ schedule: 'sub_sched_removals', quantity: 1 }])
    expect(await marksOf(web, ownerId)).toEqual([ids[0], ids[1]].sort())

    expect(
      await web.asUser(ownerId, (scope) => cancelRemoval(scope, 'sub_sched_removals')),
    ).toEqual({ outcome: 'cancelled', schedule: 'sub_sched_removals' })
    expect(await pendingOf(web, ownerId)).toEqual([{ schedule: null, quantity: null }])
    expect(await marksOf(web, ownerId)).toEqual([])
  })

  test("another user's pick among the leaving channels is never marked", async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    const [others = ''] = await ownedChannels(web, worker, otherId, 1)
    await subscribe(web, ownerId)
    await subscribe(web, otherId, 1)

    await web.asUser(ownerId, removal([ids[5] ?? '', others]))

    expect(await marksOf(web, ownerId)).toEqual([ids[5]])
    expect(await marksOf(web, otherId)).toEqual([])
    expect(await pendingOf(web, otherId)).toEqual([{ schedule: null, quantity: null }])
  })

  test('a user with no paid subscription answers not_subscribed and records nothing', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 2)

    const outcome = await web.asUser(ownerId, removal([ids[0] ?? '']))

    expect(outcome).toBe('not_subscribed')
    expect(await pendingOf(web, ownerId)).toEqual([])
  })

  test('a cancel answers the schedule it held and clears it and every mark; a second answers unchanged', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)
    await web.asUser(ownerId, removal([ids[4] ?? '', ids[5] ?? '']))

    const cancelled = await web.asUser(ownerId, cancelRemoval)
    const again = await web.asUser(ownerId, cancelRemoval)

    expect(cancelled).toEqual({ outcome: 'cancelled', schedule: 'sub_sched_removals' })
    expect(again).toEqual({ outcome: 'unchanged', schedule: null })
    expect(await pendingOf(web, ownerId)).toEqual([{ schedule: null, quantity: null }])
    expect(await marksOf(web, ownerId)).toEqual([])
  })

  test('a removal just after a disconnect of a picked channel goes through (stillstats#55)', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)
    await disconnect(worker, ids[0] ?? '')

    const outcome = await web.asUser(ownerId, removal([ids[5] ?? '']))

    expect(outcome).toBe('scheduled')
    expect(await marksOf(web, ownerId)).toEqual([ids[5]])
  })

  test('a cancel just after a disconnect of a marked channel goes through (stillstats#55)', async ({
    web,
    worker,
  }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)
    await web.asUser(ownerId, removal([ids[5] ?? '']))
    await disconnect(worker, ids[5] ?? '')

    const cancelled = await web.asUser(ownerId, cancelRemoval)

    expect(cancelled).toEqual({ outcome: 'cancelled', schedule: 'sub_sched_removals' })
    expect(await pendingOf(web, ownerId)).toEqual([{ schedule: null, quantity: null }])
    expect(await marksOf(web, ownerId)).toEqual([])
  })

  test('an unpick of a marked channel takes its mark with it', async ({ web, worker }) => {
    const ids = await ownedChannels(web, worker, ownerId, 6)
    await subscribe(web, ownerId)
    await web.asUser(ownerId, removal([ids[4] ?? '', ids[5] ?? '']))

    await web.asUser(ownerId, (scope) => unpickChannel(scope, ids[5] ?? '', scope.now))

    expect(await marksOf(web, ownerId)).toEqual([ids[4]])
  })

  test('both run only in the user scope, and the user scope writes no removal itself', async ({
    web,
    worker,
  }) => {
    const [channelId = ''] = await ownedChannels(web, worker, ownerId, 1)
    await subscribe(web, ownerId)
    const scheduling = (scope: Scoped<ScopeKind>) =>
      refusalOf(scope, (each) => removal([channelId])(each as Scoped<'user'>))
    const cancelling = (scope: Scoped<ScopeKind>) =>
      refusalOf(scope, (each) => cancelRemoval(each as Scoped<'user'>))
    const refused = (name: string) => ({
      cause: { message: `${name} runs only in the user scope` },
    })
    const denied = (name: string) => ({
      cause: { message: `permission denied for function ${name}` },
    })

    expect(await web.asAnonymous(scheduling)).toMatchObject(refused('schedule_block_removal'))
    expect(await web.asAdmin(ownerId, scheduling)).toMatchObject(refused('schedule_block_removal'))
    expect(await worker.forChannel(channelId, scheduling)).toMatchObject(
      denied('schedule_block_removal'),
    )
    expect(await worker.asSystem(scheduling)).toMatchObject(denied('schedule_block_removal'))
    expect(await web.asAnonymous(cancelling)).toMatchObject(refused('cancel_block_removal'))
    expect(await web.asAdmin(ownerId, cancelling)).toMatchObject(refused('cancel_block_removal'))
    expect(await worker.forChannel(channelId, cancelling)).toMatchObject(
      denied('cancel_block_removal'),
    )
    expect(await worker.asSystem(cancelling)).toMatchObject(denied('cancel_block_removal'))
    // A refusal or an update no policy admits; either way nothing is written.
    await web.asUser(ownerId, (scope) =>
      refusalOf(scope, (each) =>
        each.sql
          .update(userSubscriptions)
          .set({ removalScheduleId: 'sub_sched_forged', removalQuantity: 1 }),
      ),
    )
    await web.asUser(ownerId, (scope) =>
      refusalOf(scope, (each) => each.sql.update(proPicks).set({ leavesWithRemoval: true })),
    )
    expect(await pendingOf(web, ownerId)).toEqual([{ schedule: null, quantity: null }])
    expect(await marksOf(web, ownerId)).toEqual([])
  })
})
