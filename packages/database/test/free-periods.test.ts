import { randomUUID } from 'node:crypto'
import { asc, eq } from 'drizzle-orm'
import { describe, expect } from 'vitest'
// The history purge, which runs in the channel scope. The retention engine depends on this
// package, so the test reaches it by path.
import { purgeEndedHistory } from '../../retention-engine/src/history-purge.ts'
import { channels, freePeriods, memberships, proEnds } from '../src/schema.ts'
import type { Scoped, ScopeKind, WebDatabase, WorkerDatabase } from '../src/scopes.ts'
import { type TestClock, test } from './harness.ts'
import { pickChannel, recordUserSubscription, unpickChannel } from './pro.ts'
import { seedUser } from './seed.ts'

// stillstats#17: free_periods keeps each time a channel was Free after being Pro, written by the
// record_free_period trigger on pro_ends (migration 0049) in whichever scope changes the channel's
// Pro. The tests drive the product's own functions through the scopes, as the `app` login role,
// and read the periods back through the channel and user scopes.

const dayMs = 24 * 60 * 60 * 1000
const start = new Date('2026-11-01T12:00:00.000Z')
const dayAt = (n: number) => new Date(start.getTime() + n * dayMs)
const purgeAfterOf = (endedAt: Date) => new Date(endedAt.getTime() + 30 * dayMs)

/** A channel the user owns, connected at the clock's time. */
async function ownedChannel(web: WebDatabase, worker: WorkerDatabase, userId: string) {
  await seedUser(web, userId)
  const channelId = randomUUID()
  await worker.forChannel(channelId, async (scope) => {
    await scope.sql.insert(channels).values({ id: channelId, youtubeChannelId: `UC${channelId}` })
    await scope.sql
      .insert(memberships)
      .values({ channelId, userId, role: 'owner', createdAt: scope.now })
  })
  return channelId
}

/** The user subscribes to one block, at the clock's time, and its fill picks their channels. */
function subscribe(web: WebDatabase, userId: string, subscription = `sub_${userId}`) {
  return web.asAnonymous((scope) =>
    recordUserSubscription(scope, {
      userId,
      customer: `cus_${userId}`,
      subscription,
      plan: 'monthly',
      status: 'active',
      periodEnd: null,
      quantity: 1,
      eventCreated: scope.now,
    }),
  )
}

function unpickAt(
  web: WebDatabase,
  clock: TestClock,
  userId: string,
  channelId: string,
  n: number,
) {
  clock.set(dayAt(n))
  return web.asUser(userId, (scope) => unpickChannel(scope, channelId, purgeAfterOf(dayAt(n))))
}

function pickAt(web: WebDatabase, clock: TestClock, userId: string, channelId: string, n: number) {
  clock.set(dayAt(n))
  return web.asUser(userId, (scope) => pickChannel(scope, channelId))
}

/** The channel's periods as its own channel scope reads them, the oldest first. */
function periodsOf(worker: WorkerDatabase, channelId: string) {
  return worker.forChannel(channelId, (scope) =>
    scope.sql
      .select({ leftAt: freePeriods.leftAt, returnedAt: freePeriods.returnedAt })
      .from(freePeriods)
      .where(eq(freePeriods.channelId, channelId))
      .orderBy(asc(freePeriods.leftAt)),
  )
}

describe("a channel's Free periods, which a return to Pro keeps (stillstats#17)", () => {
  test('an unpick of a Pro channel opens its period at the unpick, and the pick that turns it Pro again closes it at the pick', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(dayAt(0))
    const channelId = await ownedChannel(web, worker, 'periods-pick')
    await subscribe(web, 'periods-pick')

    await unpickAt(web, clock, 'periods-pick', channelId, 1)
    const open = await periodsOf(worker, channelId)
    await pickAt(web, clock, 'periods-pick', channelId, 5)

    expect(open).toEqual([{ leftAt: dayAt(1), returnedAt: null }])
    expect(await periodsOf(worker, channelId)).toEqual([{ leftAt: dayAt(1), returnedAt: dayAt(5) }])
  })

  test('a second leave within 60 days opens a second period and keeps the first', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(dayAt(0))
    const channelId = await ownedChannel(web, worker, 'periods-twice')
    await subscribe(web, 'periods-twice')

    await unpickAt(web, clock, 'periods-twice', channelId, 1)
    await pickAt(web, clock, 'periods-twice', channelId, 5)
    await unpickAt(web, clock, 'periods-twice', channelId, 20)
    await pickAt(web, clock, 'periods-twice', channelId, 30)

    expect(await periodsOf(worker, channelId)).toEqual([
      { leftAt: dayAt(1), returnedAt: dayAt(5) },
      { leftAt: dayAt(20), returnedAt: dayAt(30) },
    ])
  })

  test("a subscription's end opens its pick's period at the end, and a turn to paid closes it at the turn, though the pick keeps its earlier time", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(dayAt(0))
    const channelId = await ownedChannel(web, worker, 'periods-turn')
    await subscribe(web, 'periods-turn')
    clock.set(dayAt(3))
    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, {
        userId: 'periods-turn',
        customer: 'cus_periods-turn',
        subscription: 'sub_periods-turn',
        plan: 'monthly',
        status: 'canceled',
        periodEnd: null,
        purgeAfter: purgeAfterOf(dayAt(2)),
        eventCreated: scope.now,
      }),
    )

    clock.set(dayAt(12))
    const turned = await subscribe(web, 'periods-turn', 'sub_periods-turn_again')

    expect(turned.turnedPro).toEqual([channelId])
    expect(await periodsOf(worker, channelId)).toEqual([
      { leftAt: dayAt(2), returnedAt: dayAt(12) },
    ])
  })

  test('the history purge neither closes nor deletes the period', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(dayAt(0))
    const channelId = await ownedChannel(web, worker, 'periods-purge')
    await subscribe(web, 'periods-purge')
    await unpickAt(web, clock, 'periods-purge', channelId, 1)

    clock.set(dayAt(31))
    const ended = await worker.forChannel(channelId, async (scope) => {
      await purgeEndedHistory(scope, { channelId })
      return scope.sql.select({ purgeAfter: proEnds.purgeAfter }).from(proEnds)
    })

    expect(ended).toEqual([{ purgeAfter: null }])
    expect(await periodsOf(worker, channelId)).toEqual([{ leftAt: dayAt(1), returnedAt: null }])
  })

  test("a leave deletes the channel's periods that closed more than 60 days before it, and keeps the later ones", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(dayAt(0))
    const channelId = await ownedChannel(web, worker, 'periods-prune')
    await subscribe(web, 'periods-prune')
    await unpickAt(web, clock, 'periods-prune', channelId, 1)
    await pickAt(web, clock, 'periods-prune', channelId, 2)
    await unpickAt(web, clock, 'periods-prune', channelId, 50)
    await pickAt(web, clock, 'periods-prune', channelId, 51)

    await unpickAt(web, clock, 'periods-prune', channelId, 70)

    expect(await periodsOf(worker, channelId)).toEqual([
      { leftAt: dayAt(50), returnedAt: dayAt(51) },
      { leftAt: dayAt(70), returnedAt: null },
    ])
  })

  test("the channel scope reads only its own channel's periods, and a user scope only those of the channels it holds", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(dayAt(0))
    const own = await ownedChannel(web, worker, 'periods-own')
    const other = await ownedChannel(web, worker, 'periods-other')
    await subscribe(web, 'periods-own')
    await subscribe(web, 'periods-other')
    await unpickAt(web, clock, 'periods-own', own, 1)
    await unpickAt(web, clock, 'periods-other', other, 2)
    await seedUser(web, 'periods-stranger')
    const read = (scope: Scoped<ScopeKind>) =>
      scope.sql
        .select({ channelId: freePeriods.channelId, leftAt: freePeriods.leftAt })
        .from(freePeriods)

    expect(await worker.forChannel(own, read)).toEqual([{ channelId: own, leftAt: dayAt(1) }])
    expect(await web.asUser('periods-own', read)).toEqual([{ channelId: own, leftAt: dayAt(1) }])
    expect(await web.asUser('periods-stranger', read)).toEqual([])
    expect(await web.asAnonymous(read)).toEqual([])
    expect(await worker.asSystem(read)).toEqual([])
  })
})
