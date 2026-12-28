import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { describe, expect } from 'vitest'
import { channels, memberships, proPicks, userSubscriptions } from '../src/schema.ts'
import type { Scoped, WebDatabase, WorkerDatabase } from '../src/scopes.ts'
import { test } from './harness.ts'
import { recordUserSubscription, scheduleRemoval } from './pro.ts'
import { seedUser } from './seed.ts'

const ownerId = 'subscription-ending-owner'
const otherId = 'subscription-ending-other'

const at = (minute: number) => new Date(Date.UTC(2026, 10, 17, 12, minute))
const endsAt = new Date('2026-12-17T12:00:00.000Z')

interface Ending {
  subscription?: string
  status?: string | null
  quantity?: number | null
  /** What the event says of a cancellation, left out for an event that says nothing of one. */
  cancellation?: Date | null
  minute: number
}

/** Records the event with all twelve arguments, as the API does since migration 0065. */
async function record(web: WebDatabase, userId: string, event: Ending) {
  const { subscription = `sub_${userId}`, status = 'active', quantity = 2, minute } = event
  const cancellation = event.cancellation?.toISOString() ?? null
  const { rows } = await web.asAnonymous((scope) =>
    scope.sql.execute<{
      outcome: string
      pending_schedule: string | null
      cancel_conflict: boolean
    }>(
      sql`select outcome, pending_schedule, cancel_conflict from record_user_subscription(${userId}, null::uuid, ${`cus_${userId}`}, ${subscription}, 'monthly', ${status}, null::timestamptz, ${quantity}::integer, null::timestamptz, ${at(minute).toISOString()}::timestamptz, ${event.cancellation !== undefined}::boolean, ${cancellation}::timestamptz)`,
    ),
  )
  return rows[0]
}

async function cancelsAtOf(web: WebDatabase, userId: string) {
  const [row] = await web.asUser(userId, (scope) =>
    scope.sql.select({ cancelsAt: userSubscriptions.cancelsAt }).from(userSubscriptions),
  )
  return row?.cancelsAt
}

describe('record_user_subscription keeps the day a subscription ends (stillstats#57)', () => {
  test('an event that sets the cancellation stores its day, and a later one that takes it back clears it', async ({
    web,
  }) => {
    await seedUser(web, ownerId)
    await record(web, ownerId, { minute: 1, cancellation: null })
    expect(await cancelsAtOf(web, ownerId)).toBeNull()

    expect(await record(web, ownerId, { minute: 2, cancellation: endsAt })).toMatchObject({
      outcome: 'recorded',
    })
    expect(await cancelsAtOf(web, ownerId)).toEqual(endsAt)

    await record(web, ownerId, { minute: 3, cancellation: null })
    expect(await cancelsAtOf(web, ownerId)).toBeNull()
  })

  test('an event that says nothing of a cancellation keeps the day, and so does an older one', async ({
    web,
  }) => {
    await seedUser(web, ownerId)
    await record(web, ownerId, { minute: 2, cancellation: endsAt })

    await record(web, ownerId, { minute: 1, cancellation: null })
    expect(await cancelsAtOf(web, ownerId)).toEqual(endsAt)

    // The ten arguments an API image from before migration 0065 calls it with.
    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, {
        userId: ownerId,
        customer: `cus_${ownerId}`,
        subscription: `sub_${ownerId}`,
        plan: 'monthly',
        status: 'past_due',
        periodEnd: null,
        eventCreated: at(3),
      }),
    )
    expect(await cancelsAtOf(web, ownerId)).toEqual(endsAt)
  })

  test('a first event that is already set to cancel stores its day', async ({ web }) => {
    await seedUser(web, ownerId)

    await record(web, ownerId, { minute: 1, cancellation: endsAt })

    expect(await cancelsAtOf(web, ownerId)).toEqual(endsAt)
  })

  test('the end clears the day, whatever the event says, and a new subscription starts without it', async ({
    web,
  }) => {
    await seedUser(web, ownerId)
    await record(web, ownerId, { minute: 1, cancellation: endsAt })

    await record(web, ownerId, { minute: 2, status: 'canceled', cancellation: endsAt })
    expect(await cancelsAtOf(web, ownerId)).toBeNull()

    await record(web, ownerId, { minute: 3, subscription: 'sub_ending_again', quantity: null })
    expect(await cancelsAtOf(web, ownerId)).toBeNull()
  })
})

// Stripe stamps its events with a second, which does not say which of two in it came first.
describe('two events of one second that disagree on the cancellation (stillstats#57)', () => {
  test.for([
    { stored: 'the day it ends', first: endsAt, second: null },
    { stored: 'that it renews', first: null, second: endsAt },
    { stored: 'another day', first: endsAt, second: at(30) },
  ])(
    'keep $stored, as stored, and answer the conflict, and the rest of the second one lands',
    async ({ first, second }, { web }) => {
      await seedUser(web, ownerId)
      await record(web, ownerId, { minute: 1, cancellation: first })

      const answer = await record(web, ownerId, { minute: 1, quantity: 3, cancellation: second })

      expect(answer).toMatchObject({ outcome: 'recorded', cancel_conflict: true })
      expect(await cancelsAtOf(web, ownerId)).toEqual(first)
      const [row] = await web.asUser(ownerId, (scope) =>
        scope.sql.select({ quantity: userSubscriptions.quantity }).from(userSubscriptions),
      )
      expect(row).toEqual({ quantity: 3 })
    },
  )

  test('answer no conflict when they agree, when one says nothing of it, or when a second passed', async ({
    web,
  }) => {
    await seedUser(web, ownerId)
    const conflicts = []
    for (const event of [
      { minute: 1, cancellation: endsAt },
      { minute: 1, cancellation: endsAt },
      { minute: 1 },
      { minute: 2, cancellation: null },
      { minute: 1, cancellation: endsAt },
      { minute: 2, status: 'canceled', cancellation: endsAt },
    ]) {
      conflicts.push((await record(web, ownerId, event))?.cancel_conflict)
    }

    expect(conflicts).toEqual([false, false, false, false, false, false])
  })
})

const settle =
  (userId: string, minute: number, cancellation: Date | null) => (scope: Scoped<'anonymous'>) =>
    scope.sql
      .execute<{ settled: boolean }>(
        sql`select settled from settle_cancellation(${`sub_${userId}`}, ${at(minute).toISOString()}::timestamptz, ${cancellation?.toISOString() ?? null}::timestamptz)`,
      )
      .then(({ rows }) => rows[0]?.settled)

describe('settle_cancellation, what Stripe answers after such a conflict (stillstats#57)', () => {
  test("stores the day of that subscription as of that second, takes it back, and leaves another user's", async ({
    web,
  }) => {
    for (const userId of [ownerId, otherId]) {
      await seedUser(web, userId)
      await record(web, userId, { minute: 1, cancellation: null })
    }

    expect(await web.asAnonymous(settle(ownerId, 1, endsAt))).toBe(true)
    expect(await cancelsAtOf(web, ownerId)).toEqual(endsAt)
    expect(await cancelsAtOf(web, otherId)).toBeNull()

    expect(await web.asAnonymous(settle(ownerId, 1, null))).toBe(true)
    expect(await cancelsAtOf(web, ownerId)).toBeNull()
  })

  test('changes nothing once a newer event landed, or the subscription ended', async ({ web }) => {
    await seedUser(web, ownerId)
    await record(web, ownerId, { minute: 1, cancellation: null })
    await record(web, ownerId, { minute: 2, cancellation: endsAt })

    expect(await web.asAnonymous(settle(ownerId, 1, null))).toBe(false)
    expect(await cancelsAtOf(web, ownerId)).toEqual(endsAt)

    await record(web, ownerId, { minute: 3, status: 'canceled' })
    expect(await web.asAnonymous(settle(ownerId, 3, endsAt))).toBe(false)
    expect(await cancelsAtOf(web, ownerId)).toBeNull()
  })

  test('runs only in the anonymous scope', async ({ web, worker }) => {
    await seedUser(web, ownerId)
    const settling = settle(ownerId, 1, endsAt)

    await expect(
      web.asUser(ownerId, (scope) => settling(scope as unknown as Scoped<'anonymous'>)),
    ).rejects.toMatchObject({
      cause: { message: 'settle_cancellation runs only in the anonymous scope' },
    })
    await expect(
      worker.asSystem((scope) => settling(scope as unknown as Scoped<'anonymous'>)),
    ).rejects.toMatchObject({
      cause: { message: 'permission denied for function settle_cancellation' },
    })
  })
})

async function pickedChannel(web: WebDatabase, worker: WorkerDatabase, userId: string) {
  await seedUser(web, userId)
  const channelId = randomUUID()
  await worker.forChannel(channelId, async (scope) => {
    await scope.sql.insert(channels).values({ id: channelId, youtubeChannelId: `UC${channelId}` })
    await scope.sql
      .insert(memberships)
      .values({ channelId, userId, role: 'owner', createdAt: at(0) })
  })
  await record(web, userId, { minute: 1, cancellation: null })
  return channelId
}

/** The user's pending removal, and whether their one pick leaves with it. */
function removalOf(web: WebDatabase, userId: string) {
  return web.asUser(userId, async (scope) => {
    const [row] = await scope.sql
      .select({
        schedule: userSubscriptions.removalScheduleId,
        quantity: userSubscriptions.removalQuantity,
        leaves: proPicks.leavesWithRemoval,
      })
      .from(userSubscriptions)
      .innerJoin(proPicks, eq(proPicks.userId, userSubscriptions.userId))
    return row
  })
}

const clear =
  (schedule: string, released: string | null = null) =>
  (scope: Scoped<'anonymous'>) =>
    scope.sql
      .execute<{ cleared: boolean }>(
        sql`select cleared from clear_released_removal(${schedule}, ${released})`,
      )
      .then(({ rows }) => rows[0]?.cleared)

describe('clear_released_removal, a removal whose schedule was released (stillstats#57)', () => {
  test("clears the removal of that schedule and its mark, and leaves another user's", async ({
    web,
    worker,
  }) => {
    for (const userId of [ownerId, otherId]) {
      const channelId = await pickedChannel(web, worker, userId)
      await web.asUser(userId, (scope) =>
        scheduleRemoval(scope, { schedule: `sched_${userId}`, blocks: 1, leaving: [channelId] }),
      )
    }

    expect(await web.asAnonymous(clear(`sched_${ownerId}`))).toBe(true)

    expect(await removalOf(web, ownerId)).toEqual({ schedule: null, quantity: null, leaves: false })
    expect(await removalOf(web, otherId)).toEqual({
      schedule: `sched_${otherId}`,
      quantity: 1,
      leaves: true,
    })
    expect(await web.asAnonymous(clear(`sched_${ownerId}`))).toBe(false)
  })

  test('runs only in the anonymous scope', async ({ web, worker }) => {
    await pickedChannel(web, worker, ownerId)

    await expect(
      web.asUser(ownerId, (scope) => clear('sched_any')(scope as unknown as Scoped<'anonymous'>)),
    ).rejects.toMatchObject({
      cause: { message: 'clear_released_removal runs only in the anonymous scope' },
    })
  })

  test("a release told before the removal is recorded refuses that record alone, and leaves another user's", async ({
    web,
    worker,
  }) => {
    const picks = new Map<string, string>()
    for (const userId of [ownerId, otherId]) {
      picks.set(userId, await pickedChannel(web, worker, userId))
    }
    const schedule = (userId: string, id: string) =>
      web.asUser(userId, (scope) =>
        scheduleRemoval(scope, { schedule: id, blocks: 1, leaving: [picks.get(userId) ?? ''] }),
      )

    expect(await web.asAnonymous(clear('sched_early', `sub_${ownerId}`))).toBe(false)

    expect(await schedule(ownerId, 'sched_early')).toBe('released')
    expect(await removalOf(web, ownerId)).toEqual({ schedule: null, quantity: null, leaves: false })
    expect(await schedule(ownerId, 'sched_next')).toBe('scheduled')
    expect(await removalOf(web, ownerId)).toMatchObject({ schedule: 'sched_next', leaves: true })
    expect(await schedule(otherId, 'sched_early')).toBe('scheduled')
  })

  test('each recorded event answers the schedule still pending, until a cut clears it', async ({
    web,
    worker,
  }) => {
    const channelId = await pickedChannel(web, worker, ownerId)
    expect(await record(web, ownerId, { minute: 2 })).toMatchObject({ pending_schedule: null })
    await web.asUser(ownerId, (scope) =>
      scheduleRemoval(scope, { schedule: 'sched_pending', blocks: 1, leaving: [channelId] }),
    )

    expect(await record(web, ownerId, { minute: 3 })).toMatchObject({
      pending_schedule: 'sched_pending',
    })
    // An event older than the stored row, and one of another subscription.
    expect(await record(web, ownerId, { minute: 1 })).toMatchObject({
      pending_schedule: 'sched_pending',
    })
    expect(
      await record(web, ownerId, { minute: 4, subscription: 'sub_ending_other' }),
    ).toMatchObject({ outcome: 'other_subscription', pending_schedule: null })
    expect(await record(web, ownerId, { minute: 5, quantity: 1 })).toMatchObject({
      pending_schedule: null,
    })
  })
})
