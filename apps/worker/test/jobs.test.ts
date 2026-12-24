// Limits: these run each handler the way `work` does, on the jobs a request enqueued, inside the
// test's transaction. pg-boss fetching a committed job and calling `work` is outside them; the
// smoke run of the worker image (`smoke-run.ts`, run by CI) covers it.
import { randomUUID } from 'node:crypto'
import {
  channels,
  connections,
  deletionLog,
  deletionRequests,
  feedbackMessages,
  type JobData,
  jobNames,
  proEnds,
  reachHistory,
  readCache,
  requestTimings,
  securityEvents,
} from '@creator-analytics/database'
import {
  readFeedbackMessages,
  recordUserSubscription,
  scheduleRemoval,
  seedChannel,
  seedUser,
  subscribeOwner,
  test,
} from '@creator-analytics/database/testing'
import {
  createProGrant,
  entitlementOf,
  purgeDateOf,
  removeProGrant,
  requestAccountCancellation,
} from '@creator-analytics/entitlements'
import { startFakeStripe } from '@creator-analytics/fake-stripe'
import { type Reporter, recordingReporter } from '@creator-analytics/reporter'
import {
  createRetention,
  createStripeCanceller,
  requestDeletion,
  type SubscriptionCanceller,
} from '@creator-analytics/retention-engine'
import type { ConnectionProbe } from '@creator-analytics/token-vault'
import { asc, eq, sql } from 'drizzle-orm'
import type { WorkHandler } from 'pg-boss'
import { describe, expect, onTestFinished } from 'vitest'
import { jobHandlers, work } from '../src/jobs.ts'
import { reportingStub } from './reporting-harness.ts'

/** A connection probe that records the scope and channel it ran in, and calls no Google. */
function probeRecorder() {
  const probes: { scope: string; channelId: string }[] = []
  const prober: ConnectionProbe = {
    async probe(tx, channelId) {
      probes.push({ scope: tx.kind, channelId })
    },
  }
  return { prober, probes }
}

/**
 * The worker's handlers, with a recording reporter and probe unless given others, no Stripe
 * canceller unless given one, and a gateway whose every channel already has its reporting job.
 */
function handlersWith({
  reporter = recordingReporter(),
  prober = probeRecorder().prober,
  canceller,
}: {
  reporter?: Reporter
  prober?: ConnectionProbe
  canceller?: SubscriptionCanceller
} = {}) {
  return jobHandlers(
    createRetention({ deletionLogKey: 'key', reporter, ...(canceller && { canceller }) }),
    prober,
    { relay: undefined, reporter },
    { gateway: reportingStub, reporter },
  )
}

describe('seam 2: the job worker', () => {
  test("every job a deletion request enqueues runs through its queue's handler", async ({
    web,
    worker,
    findJobs,
  }) => {
    const channelId = await seedChannel(web, worker, 'jobs-user-a')
    await worker.forChannel(channelId, (tx) => requestDeletion(tx, channelId, 'user_deletion'))
    const reporter = recordingReporter()
    const handlers = handlersWith({ reporter })

    for (const name of jobNames) {
      for (const job of await findJobs(name)) await handlers[name](worker, job.data)
    }

    const left = await worker.forChannel(channelId, (tx) => tx.sql.select().from(channels))
    expect(left).toEqual([])
    expect(reporter.reports).toEqual([])
  })

  test("a paid owner's account deletion runs through every queue's handler, and cancels and refunds the subscription", async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    const stripe = await startFakeStripe()
    onTestFinished(() => stripe.close())
    const periodStart = new Date('2026-11-01T00:00:00.000Z')
    const channelId = await seedChannel(web, worker, 'jobs-paid-owner')
    await subscribeOwner(web, worker, channelId)
    stripe.addSubscription({
      id: `sub_${channelId}`,
      customer: 'cus_jobs-paid-owner',
      periodStart,
      periodEnd: new Date(periodStart.getTime() + 30 * 24 * 60 * 60 * 1000),
      amountPaid: 700,
    })
    clock.set(new Date(periodStart.getTime() + 10 * 24 * 60 * 60 * 1000))
    stripe.setNow(clock.now())
    // What DELETE /me does in its user scope, before it deletes the user row.
    await web.asUser('jobs-paid-owner', async (tx) => {
      await requestAccountCancellation(tx)
      await requestDeletion(tx, channelId, 'user_deletion')
    })
    const reporter = recordingReporter()
    const canceller = createStripeCanceller({
      secretKey: 'sk_test_stillstats',
      stripeApi: { host: stripe.host, port: stripe.port, protocol: stripe.protocol },
    })
    const handlers = handlersWith({ reporter, canceller })

    for (const name of jobNames) {
      for (const job of await findJobs(name)) await handlers[name](worker, job.data)
    }

    const left = await worker.forChannel(channelId, (tx) => tx.sql.select().from(channels))
    expect(left).toEqual([])
    expect(stripe.cancellations.map(({ subscription }) => subscription)).toEqual([
      `sub_${channelId}`,
    ])
    expect(stripe.refunds).toHaveLength(1)
    expect(reporter.reports).toEqual([])
  })

  // Only the system scope deletes an expired cache row, a deletion log entry past 24 months, a
  // request completed more than 24 months ago, a feedback message handled more than one year ago
  // or a request timing finished more than 30 days ago, so a handler that ran in any other scope
  // would leave each row in place.
  test('the cache sweep, the deletion log retention, the deletion request retention, the feedback retention and the request timing retention run in the system scope', async ({
    web,
    worker,
    transaction,
    clock,
  }) => {
    clock.set(new Date('2026-10-04T12:00:00.000Z'))
    // The seeded channel's cache row expires at the clock reading.
    const channelId = await seedChannel(web, worker, 'system-jobs-owner')
    const expiredAt = new Date('2024-10-04T11:00:00.000Z')
    await worker.forChannel(randomUUID(), (tx) =>
      tx.sql.insert(deletionLog).values({
        youtubeChannelHmac: 'expired',
        reason: 'user_deletion',
        requestedAt: expiredAt,
        completedAt: expiredAt,
        rowCounts: {},
      }),
    )
    // No scope reads a completed request, so this seeds one now and an identical one after the
    // handler runs. The engine's own delete then finds 1, not 2, only if the handler deleted the
    // first.
    const seedCompletedRequest = async () => {
      const requestChannelId = randomUUID()
      await worker.forChannel(requestChannelId, async (tx) => {
        await tx.sql.insert(deletionRequests).values({
          channelId: requestChannelId,
          reason: 'user_deletion',
          endedMemberships: 0,
          requestedAt: expiredAt,
        })
        // No WHERE clause, as the deletion job completes a request: the channel scope limits it.
        await tx.sql.update(deletionRequests).set({ channelId: null, completedAt: expiredAt })
      })
    }
    await seedCompletedRequest()
    // The user scope inserts its own message, so it can seed one already handled.
    await seedUser(web, 'system-jobs-sender')
    await web.asUser('system-jobs-sender', (tx) =>
      tx.sql.insert(feedbackMessages).values({
        id: randomUUID(),
        userId: 'system-jobs-sender',
        type: 'idea',
        text: 'A handled thought',
        screen: 'video_list',
        createdAt: expiredAt,
        doneAt: expiredAt,
      }),
    )
    const recentAt = new Date('2026-10-01T12:00:00.000Z')
    await web.asAnonymous((tx) =>
      tx.sql.insert(requestTimings).values([
        {
          finishedAt: expiredAt,
          method: 'GET',
          route: '/api/expired',
          status: 200,
          totalMs: 12.5,
          reads: [],
        },
        {
          finishedAt: recentAt,
          method: 'GET',
          route: '/api/recent',
          status: 200,
          totalMs: 8.2,
          reads: [],
        },
      ]),
    )
    expect(await readFeedbackMessages(transaction)).toHaveLength(1)
    const readRows = async () => ({
      cache: await worker.forChannel(channelId, (tx) => tx.sql.select().from(readCache)),
      log: await worker.asSystem((tx) => tx.sql.select().from(deletionLog)),
      timings: await web.asAdmin('system-jobs-admin', (tx) =>
        tx.sql
          .select({ route: requestTimings.route })
          .from(requestTimings)
          .orderBy(asc(requestTimings.finishedAt)),
      ),
    })
    expect(await readRows()).toEqual({
      cache: [expect.anything()],
      log: [expect.anything()],
      timings: [{ route: '/api/expired' }, { route: '/api/recent' }],
    })
    const handlers = handlersWith()

    // A scheduled job carries no data.
    await handlers.cacheSweep(worker, {})
    await handlers.deletionLogRetention(worker, {})
    await handlers.deletionRequestRetention(worker, {})
    await handlers.feedbackRetention(worker, {})
    await handlers.requestTimingRetention(worker, {})

    expect(await readRows()).toEqual({ cache: [], log: [], timings: [{ route: '/api/recent' }] })
    expect(await readFeedbackMessages(transaction)).toEqual([])
    await seedCompletedRequest()
    const retention = createRetention({ deletionLogKey: 'key', reporter: recordingReporter() })
    expect(await worker.asSystem(retention.deletionRequestRetention)).toBe(1)
  })

  // Only the system scope reads the identifiers of every connection, and only the channel's scope
  // writes its connection, so a handler that ran in any other scope would revoke nothing.
  test("a security event's jobs find the channel in the system scope and revoke it in the channel's scope", async ({
    web,
    worker,
    findJobs,
  }) => {
    // The seeded channel's subject identifier is `hmac-` followed by its id.
    const channelId = await seedChannel(web, worker, 'security-event-owner')
    await web.asAnonymous(async (tx) => {
      const eventId = randomUUID()
      await tx.sql
        .insert(securityEvents)
        .values({ id: eventId, kind: 'subject', hmac: `hmac-${channelId}`, receivedAt: tx.now })
      await tx.enqueue('securityEvent', { eventId })
    })
    const handlers = handlersWith()

    for (const name of ['securityEvent', 'googleRevocation'] as const) {
      for (const job of await findJobs(name)) await handlers[name](worker, job.data)
    }

    const read = await worker.forChannel(channelId, async (tx) => ({
      connections: await tx.sql.select({ status: connections.status }).from(connections),
      requests: await tx.sql.select({ reason: deletionRequests.reason }).from(deletionRequests),
    }))
    expect(read).toEqual({
      connections: [{ status: 'revoked' }],
      requests: [{ reason: 'google_revocation' }],
    })
  })

  // Only the system scope reads the connection roster, so a roster handler that ran in any other
  // scope would fail; the probe needs the channel's scope to write its connection.
  test("the roster job reads the roster in the system scope and probes each channel in the channel's scope", async ({
    web,
    worker,
    findJobs,
  }) => {
    const channelId = await seedChannel(web, worker, 'roster-job-owner')
    const { prober, probes } = probeRecorder()
    const handlers = handlersWith({ prober })

    // A scheduled job carries no data.
    await handlers.probeRoster(worker, {})
    for (const job of await findJobs('probeConnection')) {
      await handlers.probeConnection(worker, job.data)
    }

    expect(probes).toEqual([{ scope: 'channel', channelId }])
  })

  // Only the system scope reads the connection roster, and only the channel's scope reads and
  // deletes its history and its subscription row.
  test("the history purge roster reads the roster in the system scope and purges each due channel in the channel's scope", async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    // Each channel's subscription ends when it is seeded: the first on day 0, the second on day 10.
    const endedAt = new Date('2026-11-02T12:00:00.000Z')
    const endNow = (channelId: string) =>
      worker.forChannel(channelId, (scope) => {
        const ended = { endedAt: scope.now, purgeAfter: purgeDateOf(scope.now) }
        return scope.sql
          .insert(proEnds)
          .values({ channelId, ...ended })
          .onConflictDoUpdate({ target: proEnds.channelId, set: ended })
      })
    clock.set(endedAt)
    const due = await seedChannel(web, worker, 'purge-job-owner-a')
    await endNow(due)
    clock.set(new Date(endedAt.getTime() + 10 * 24 * 60 * 60 * 1000))
    const ahead = await seedChannel(web, worker, 'purge-job-owner-b')
    await endNow(ahead)
    clock.set(new Date(endedAt.getTime() + 31 * 24 * 60 * 60 * 1000))
    const handlers = handlersWith()

    // A scheduled job carries no data.
    await handlers.historyPurgeRoster(worker, {})
    for (const job of await findJobs('historyPurge')) {
      await handlers.historyPurge(worker, job.data)
    }

    const held = await Promise.all(
      [due, ahead].map((channelId) =>
        worker.forChannel(channelId, (scope) =>
          scope.sql
            .select({ videoId: reachHistory.videoId })
            .from(reachHistory)
            .where(eq(reachHistory.channelId, channelId)),
        ),
      ),
    )
    expect(held).toEqual([[], [{ videoId: 'fixture' }]])
  })

  test('a grant reaching its end date: the proGrantEnd job takes the newest picks out in the system scope, and the history purge deletes their history 30 days on (stillstats#24)', async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 12))
    const ownerId = 'grant-end-owner'
    clock.set(day(0))
    const ids: string[] = []
    for (let n = 0; n < 6; n++) ids.push(await seedChannel(web, worker, ownerId))
    // The seeds' fill picked the first 4, and the subscription covers them.
    await subscribeOwner(web, worker, ids[0] ?? '')
    clock.advance(60_000)
    const granted = await web.asAdmin('grant-end-admin', (scope) =>
      createProGrant(scope, { email: `${ownerId}@example.com`, blocks: 1, endsAt: day(10) }),
    )
    expect(granted).toEqual({ ok: true, grantId: expect.any(String) })
    const tiers = () =>
      Promise.all(ids.map((id) => worker.forChannel(id, (scope) => entitlementOf(scope, id))))
    expect((await tiers()).map(({ tier }) => tier)).toEqual(ids.map(() => 'paid'))
    const handlers = handlersWith()

    clock.set(day(10))
    const [job] = await findJobs('proGrantEnd')
    expect(job?.startAfter).toEqual(day(10))
    await handlers.proGrantEnd(worker, job?.data ?? {})
    const ended = await tiers()
    await handlers.proGrantEnd(worker, job?.data ?? {})

    const paid = { tier: 'paid', purgeDate: null }
    const left = { tier: 'free', purgeDate: day(40) }
    expect(ended).toEqual([paid, paid, paid, paid, left, left])
    expect(await tiers()).toEqual(ended)

    clock.set(day(41))
    await handlers.historyPurgeRoster(worker, {})
    for (const purge of await findJobs('historyPurge')) {
      await handlers.historyPurge(worker, purge.data)
    }
    const held = await Promise.all(
      ids.map((channelId) =>
        worker.forChannel(channelId, (scope) =>
          scope.sql.select({ videoId: reachHistory.videoId }).from(reachHistory),
        ),
      ),
    )
    const kept = [{ videoId: 'fixture' }]
    expect(held).toEqual([kept, kept, kept, kept, [], []])
  })

  test('a channel that left with a block: the history purge keeps its history until 30 days after the period end, then deletes it and keeps the rest (stillstats#23)', async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 12))
    const ownerId = 'removal-purge-owner'
    clock.set(day(-1))
    const ids: string[] = []
    for (let n = 0; n < 5; n++) ids.push(await seedChannel(web, worker, ownerId))
    // Two blocks, whose paid period ends on day 0, cover all five.
    await subscribeOwner(web, worker, ids[0] ?? '', { quantity: 2, periodEnd: day(0) })
    // The owner removes a block, and chooses the second channel to leave with it.
    await web.asUser(ownerId, (scope) =>
      scheduleRemoval(scope, { schedule: 'sub_sched_purge', blocks: 1, leaving: [ids[1] ?? ''] }),
    )
    const tiers = () =>
      Promise.all(ids.map((id) => worker.forChannel(id, (scope) => entitlementOf(scope, id))))
    expect((await tiers()).map(({ tier }) => tier)).toEqual(ids.map(() => 'paid'))
    // Stripe's event of the cut at the period end.
    clock.set(day(0))
    await web.asAnonymous((scope) =>
      recordUserSubscription(scope, {
        userId: ownerId,
        customer: `cus_${ownerId}`,
        subscription: `sub_${ids[0]}`,
        plan: 'monthly',
        status: 'active',
        periodEnd: day(30),
        quantity: 1,
        eventCreated: day(0),
      }),
    )
    const paid = { tier: 'paid', purgeDate: null }
    expect(await tiers()).toEqual([paid, { tier: 'free', purgeDate: day(30) }, paid, paid, paid])
    const handlers = handlersWith()
    const purgeOn = async (n: number) => {
      clock.set(day(n))
      await handlers.historyPurgeRoster(worker, {})
      for (const purge of await findJobs('historyPurge')) {
        await handlers.historyPurge(worker, purge.data)
      }
      return Promise.all(
        ids.map((channelId) =>
          worker.forChannel(channelId, (scope) =>
            scope.sql.select({ videoId: reachHistory.videoId }).from(reachHistory),
          ),
        ),
      )
    }
    const kept = [{ videoId: 'fixture' }]

    expect(await purgeOn(29)).toEqual([kept, kept, kept, kept, kept])
    expect(await purgeOn(31)).toEqual([kept, [], kept, kept, kept])
  })

  test("a removed grant's proGrantEnd job, run at its end date, ends nothing and moves no purge date (stillstats#24)", async ({
    web,
    worker,
    clock,
    findJobs,
  }) => {
    const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 12))
    const ownerId = 'grant-removed-owner'
    clock.set(day(0))
    const channelId = await seedChannel(web, worker, ownerId)
    clock.advance(60_000)
    const granted = await web.asAdmin('grant-end-admin', (scope) =>
      createProGrant(scope, { email: `${ownerId}@example.com`, blocks: 1, endsAt: day(10) }),
    )
    clock.set(day(2))
    if (!granted.ok) throw new Error('The grant was not made')
    const removed = await web.asAdmin('grant-end-admin', (scope) =>
      removeProGrant(scope, granted.grantId),
    )
    expect(removed).toBe(true)

    clock.set(day(10))
    const handlers = handlersWith()
    for (const job of await findJobs('proGrantEnd')) await handlers.proGrantEnd(worker, job.data)

    expect(await worker.forChannel(channelId, (scope) => entitlementOf(scope, channelId))).toEqual({
      tier: 'free',
      purgeDate: day(32),
    })
  })

  // pg-boss retries a job whose work callback rejects. This observes the rejection, not the retry:
  // a committed job would be visible to every test file running beside this one.
  test('a job whose handler throws is reported, and its failure goes back to pg-boss', async ({
    web,
    worker,
    findJobs,
  }) => {
    const channelId = await seedChannel(web, worker, 'failing-job-owner')
    await worker.forChannel(channelId, (tx) => requestDeletion(tx, channelId, 'user_deletion'))
    const [job] = await findJobs('deleteChannel')
    if (!job) throw new Error('The deletion request enqueued no deletion')
    const callbacks = new Map<string, WorkHandler<JobData>>()
    const boss = {
      work: async (name: string, callback: WorkHandler<JobData>) => {
        callbacks.set(name, callback)
        return name
      },
    }
    const failure = new Error('the handler failed')
    const fail = async () => {
      throw failure
    }
    const handlers = handlersWith()
    for (const name of jobNames) handlers[name] = fail
    const reporter = recordingReporter()

    await work(boss, worker, handlers, reporter)
    const rejected = await callbacks
      .get('deleteChannel')?.([job])
      .catch((error: unknown) => error)

    expect(rejected).toEqual(new Error('A deleteChannel job failed'))
    expect(reporter.reports).toEqual([
      { message: 'A deleteChannel job failed', context: { jobId: job.id }, error: failure },
    ])
  })

  // pg-boss stores what the work callback rejects with in the job's output (serialize-error, every
  // own field and the cause chain), where it stays while the job waits for its retry and, after the
  // last one fails, until pg-boss deletes the job.
  test("a failed query's parameters do not reach pg-boss's job output", async ({
    web,
    worker,
    findJobs,
  }) => {
    const channelId = await seedChannel(web, worker, 'failing-query-owner')
    await worker.forChannel(channelId, (tx) => requestDeletion(tx, channelId, 'user_deletion'))
    const [job] = await findJobs('deleteChannel')
    if (!job) throw new Error('The deletion request enqueued no deletion')
    const callbacks = new Map<string, WorkHandler<JobData>>()
    const boss = {
      work: async (name: string, callback: WorkHandler<JobData>) => {
        callbacks.set(name, callback)
        return name
      },
    }
    const videoIds = ['aB3_dE6-gH9', 'xY7_kL2-mN4']
    // A real query that Postgres refuses after it was sent with a creator's values.
    const failingQuery = async () => {
      await worker.forChannel(channelId, (tx) =>
        tx.sql.execute(sql`select ${videoIds[0]}::text, ${videoIds[1]}::text, 1 / 0`),
      )
    }
    const handlers = handlersWith()
    for (const name of jobNames) handlers[name] = failingQuery
    const reporter = recordingReporter()

    await work(boss, worker, handlers, reporter)
    const rejected = await callbacks
      .get('deleteChannel')?.([job])
      .catch((error: unknown) => error)

    expect(rejected).toBeInstanceOf(Error)
    const stored = everyTextOf(rejected)
    for (const videoId of videoIds) expect(stored).not.toContain(videoId)
    // The report keeps the whole error, for the reporter's own scrubbing on the way to the log.
    expect(String(reporter.reports[0]?.error)).toContain(videoIds[0])
  })
})

/** Every string reachable from an error: each own field, enumerable or not, and its causes'. */
function everyTextOf(value: unknown, seen = new Set<unknown>()): string {
  if (typeof value === 'string') return value
  if (value === null || typeof value !== 'object' || seen.has(value)) return String(value)
  seen.add(value)
  return Object.getOwnPropertyNames(value)
    .map((key) => everyTextOf((value as Record<string, unknown>)[key], seen))
    .join('\n')
}
