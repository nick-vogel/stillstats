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
    scope.sql.execute<{ outcome: string; pending_schedule: string | null }>(
      sql`select outcome, pending_schedule from record_user_subscription(${userId}, null::uuid, ${`cus_${userId}`}, ${subscription}, 'monthly', ${status}, null::timestamptz, ${quantity}::integer, null::timestamptz, ${at(minute).toISOString()}::timestamptz, ${event.cancellation !== undefined}::boolean, ${cancellation}::timestamptz)`,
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

const clear = (schedule: string) => (scope: Scoped<'anonymous'>) =>
  scope.sql
    .execute<{ cleared: boolean }>(sql`select cleared from clear_released_removal(${schedule})`)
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
