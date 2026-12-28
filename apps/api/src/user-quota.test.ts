// Limits: packages/fake-google stands in for Google, so these tests cannot observe Google's own
// quota, its per-minute limits or the units a real report costs; each Analytics query here costs
// the one unit Google's documentation gives it. The human step is Nick reading the Analytics API's
// quota page in the Cloud Console after a day of real use.
import { setImmediate as nextTurn } from 'node:timers/promises'
import {
  accounts,
  memberships,
  quotaUsage,
  readCache,
  type Scoped,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { test } from '@creator-analytics/database/testing'
import type { FakeChannel } from '@creator-analytics/fake-google'
import { createLogger } from '@creator-analytics/reporter'
import { createYouTubeGateway, quotaDayOf } from '@creator-analytics/youtube-gateway'
import { eq, sql } from 'drizzle-orm'
import type pg from 'pg'
import { describe, expect } from 'vitest'
import type { Browser } from '../test/browser.ts'
import { seedChannel, signIn, userIdOf } from '../test/flows.ts'
import { type StartedApi, startApi } from '../test/start-api.ts'

const noonToday = new Date('2026-10-07T19:00:00Z')
// Small, so a test reaches it in a few reads. The API's own limit is far larger.
const testLimit = 40

const young: FakeChannel = {
  createdAt: '2026-05-01T12:00:00Z',
  uploads: [],
  totals: { engagedViews: 1, views: 1 },
}

async function connected(api: StartedApi, n: number) {
  const user = { sub: `96000${n}`, email: `user-quota-${n}@example.com`, name: `Quota ${n}` }
  const browser = await signIn(api, user)
  const youtubeId = `UC-user-quota-${n}`
  api.google.setChannel(youtubeId, young)
  const channelId = await seedChannel(api, browser, youtubeId)
  return { browser, channelId }
}

async function audience(browser: Browser, channelId: string, from: string) {
  const query = new URLSearchParams({ window: 'custom', from, to: '2026-09-01' })
  const response = await browser.fetch(`/api/channels/${channelId}/audience?${query}`)
  return { status: response.status, body: await response.json() }
}

async function analyticsUnits(web: WebDatabase): Promise<number> {
  const [row] = await web.asUser('quota-reader', (tx) =>
    tx.sql
      .select({ units: quotaUsage.units })
      .from(quotaUsage)
      .where(eq(quotaUsage.api, 'analytics')),
  )
  return row?.units ?? 0
}

describe('seam 1: one user cannot spend the shared Analytics quota', () => {
  test("a user's reads stop at their daily limit, and another creator still reads", async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: testLimit })
    api.google.setLastProcessedDay('2026-10-04')
    const heavy = await connected(api, 1)
    const other = await connected(api, 2)

    // A new range each time, so each one misses the cache and costs Analytics units.
    // It stops two reads past the first refused one, which spend nothing more.
    const answers: Awaited<ReturnType<typeof audience>>[] = []
    const refusedOf = () => answers.filter(({ status }) => status !== 200)
    for (let day = 1; day <= 20 && refusedOf().length < 3; day++) {
      answers.push(
        await audience(heavy.browser, heavy.channelId, `2026-06-${String(day).padStart(2, '0')}`),
      )
    }
    const spentByHeavy = await analyticsUnits(web)
    // A range already read answers from the cache, at no cost, past the limit.
    const cached = await audience(heavy.browser, heavy.channelId, '2026-06-01')
    const otherRead = await audience(other.browser, other.channelId, '2026-06-01')

    const refused = { status: 503, body: { refusal: 'quota_reserved' } }
    expect(answers.slice(-3)).toEqual([refused, refused, refused])
    expect(spentByHeavy).toBeLessThanOrEqual(testLimit)
    expect(cached.status).toBe(200)
    expect(otherRead.status).toBe(200)
  })

  test("the worker's reads for a channel are neither counted against its owner nor refused once the owner reaches the limit", async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: testLimit })
    api.google.setLastProcessedDay('2026-10-04')
    const owner = await connected(api, 3)
    const workerRead = (day: number) =>
      worker.forChannel(owner.channelId, (tx) =>
        api.gateway.read(tx, owner.channelId, 'lastProcessedDay', {
          startDate: `2026-08-${String(day).padStart(2, '0')}`,
          endDate: '2026-10-07',
        }),
      )
    // The worker spends most of a limit's worth first, on the owner's channel.
    for (let day = 1; day <= 30; day++) expect((await workerRead(day)).ok).toBe(true)
    const spentByWorker = await analyticsUnits(web)

    let refusedAt: number | undefined
    for (let day = 1; day <= 20 && refusedAt === undefined; day++) {
      const read = await audience(
        owner.browser,
        owner.channelId,
        `2026-07-${String(day).padStart(2, '0')}`,
      )
      if (read.status !== 200) refusedAt = day
    }
    const spentByOwner = (await analyticsUnits(web)) - spentByWorker
    const afterTheLimit = await workerRead(31)

    expect(spentByWorker).toBeGreaterThanOrEqual(30)
    expect(refusedAt).toBeDefined()
    // The owner had their whole limit, less at most one read's worth they could not fit.
    expect(spentByOwner).toBeGreaterThan(testLimit - 10)
    expect(spentByOwner).toBeLessThanOrEqual(testLimit)
    expect(afterTheLimit.ok).toBe(true)
  })

  test('deleting the account and signing in again with the same Google account does not give a new limit', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: testLimit })
    api.google.setLastProcessedDay('2026-10-04')
    const google = { sub: '960004', email: 'user-quota-4@example.com', name: 'Quota 4' }
    /** The status of each read up to the first refused one. */
    const statusesOf = async (browser: Browser, channelId: string, month: string) => {
      const statuses: number[] = []
      for (let day = 1; day <= 20 && !statuses.includes(503); day++) {
        const from = `2026-${month}-${String(day).padStart(2, '0')}`
        statuses.push((await audience(browser, channelId, from)).status)
      }
      return statuses
    }

    const first = await signIn(api, google)
    api.google.setChannel('UC-user-quota-4a', young)
    const before = await statusesOf(first, await seedChannel(api, first, 'UC-user-quota-4a'), '06')
    const deleted = await first.fetch('/api/me', { method: 'DELETE' })
    const again = await signIn(api, google)
    api.google.setChannel('UC-user-quota-4b', young)
    const after = await statusesOf(again, await seedChannel(api, again, 'UC-user-quota-4b'), '07')

    expect(before).toContain(200)
    expect(before.at(-1)).toBe(503)
    expect(deleted.status).toBe(200)
    expect(after).toEqual([503])
  })

  test('a user with no Google account on record still stops at their limit', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 2 })
    api.google.setLastProcessedDay('2026-10-04')
    const { channelId } = await connected(api, 5)
    const userId = await userIdOf(web, 'user-quota-5@example.com')
    await web.asUser(userId, (tx) => tx.sql.delete(accounts).where(eq(accounts.userId, userId)))
    const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)

    const reads = []
    for (const endDate of ['2026-06-02', '2026-06-03', '2026-06-04']) {
      const read = await api.gateway.readScoped(runScope, channelId, 'channelTotals', {
        startDate: '2026-06-01',
        endDate,
      })
      reads.push(read.ok ? 'ok' : read.refusal)
    }

    expect(reads).toEqual(['ok', 'ok', 'quota_reserved'])
  })
})

type UserScope = <T>(work: (tx: Scoped<'user'>) => Promise<T>) => Promise<T>

/**
 * The user's scope, except that the scopes numbered here fail: `before` their work, as with no
 * connection to the database, or `after` it, so everything they wrote rolls back, as with a failed
 * cache write or commit.
 */
function failingScope(
  web: WebDatabase,
  userId: string,
  failures: Record<number, 'before' | 'after'>,
): UserScope {
  let scopes = 0
  return (work) => {
    scopes += 1
    const failure = failures[scopes]
    if (failure === 'before') return Promise.reject(new Error('The scope failed'))
    return web.asUser(userId, async (tx) => {
      const answer = await work(tx)
      if (failure === 'after') throw new Error('The scope failed')
      return answer
    })
  }
}

/** Sets the units every creator has spent of the API's shared quota today. */
function setShared(web: WebDatabase, api: 'data' | 'analytics', units: number) {
  return web.asUser('quota-reader', (tx) =>
    tx.sql
      .insert(quotaUsage)
      .values({ api, quotaDay: quotaDayOf(noonToday), units })
      .onConflictDoUpdate({ target: [quotaUsage.api, quotaUsage.quotaDay], set: { units } }),
  )
}

describe("a wave that fails in the database gives back once the user's units no call spent (stillstats#804)", () => {
  const limit = 4

  // The scopes of a wave of cache misses: 1 looks in the cache, 2 loads the connection's tokens,
  // 3 reserves the units, 4 refunds the unspent ones and writes the cache, and 5, only after an
  // error, refunds them again. One of the wave's three reads is answered, and two are not.
  test.for([
    {
      name: 'the transaction after the wave rolls back',
      failures: { 4: 'after' },
      userLeft: 3,
      shared: 1,
    },
    {
      name: 'the transaction that reserves its units rolls back',
      failures: { 3: 'after' },
      userLeft: 4,
      shared: 0,
    },
    // The shared quota keeps the wave's 3 units until the quota day turns, as reserveSharedUpTo says.
    {
      name: 'the transaction after the wave and the refund after it both fail to start',
      failures: { 4: 'before', 5: 'before' },
      userLeft: 3,
      shared: 3,
    },
    {
      name: 'the transaction after the wave and the refund after it both roll back',
      failures: { 4: 'after', 5: 'after' },
      userLeft: 3,
      shared: 3,
    },
  ] as const)('$name', async ({ failures, userLeft, shared }, { web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: limit })
    const { channelId } = await connected(api, 6)
    const userId = await userIdOf(web, 'user-quota-6@example.com')
    const totals = (endDate: string) =>
      ({ name: 'channelTotals', request: { startDate: '2026-06-01', endDate } }) as const
    api.google.dropAnalyticsApi((query) => query.get('endDate') !== '2026-06-02')

    await expect(
      api.gateway.readManyScoped(failingScope(web, userId, failures), channelId, [
        totals('2026-06-02'),
        totals('2026-06-03'),
        totals('2026-06-04'),
      ]),
    ).rejects.toThrow('The scope failed')
    const sharedAfter = await analyticsUnits(web)

    // Google answers none of these reads, so each one the user's share admits ends as google_failed
    // and gives its unit back, and each one past the share is refused before Google.
    api.google.dropAnalyticsApi()
    const admitted = async (month: string) => {
      const reads = await api.gateway.readManyScoped(
        failingScope(web, userId, {}),
        channelId,
        ['01', '02', '03', '04', '05'].map((day) => totals(`2026-${month}-${day}`)),
      )
      return reads.filter((read) => !read.ok && read.refusal === 'google_failed').length
    }
    expect({
      sharedAfter,
      userLeft: await admitted('07'),
      userLeftAfterRefund: await admitted('08'),
    }).toEqual({ sharedAfter: shared, userLeft, userLeftAfterRefund: userLeft })
  })

  test('the transaction that reserves its units rolls back, with fewer shared units left than the wave wants', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: limit })
    const { channelId } = await connected(api, 8)
    const userId = await userIdOf(web, 'user-quota-8@example.com')
    const read = (failures: Record<number, 'after'>, endDates: string[]) =>
      api.gateway.readManyScoped(
        failingScope(web, userId, failures),
        channelId,
        endDates.map((endDate) => ({
          name: 'channelTotals' as const,
          request: { startDate: '2026-06-01', endDate },
        })),
      )
    // One unit of the user's 4 is spent, and 2 of the shared quota's usable 90,000 are left.
    await read({}, ['2026-06-02'])
    await setShared(web, 'analytics', 89_998)

    await expect(read({ 3: 'after' }, ['2026-06-03', '2026-06-04', '2026-06-05'])).rejects.toThrow(
      'The scope failed',
    )
    await setShared(web, 'analytics', 0)
    const after = await read({}, ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04'])

    expect(after.filter((answer) => answer.ok)).toHaveLength(3)
  })

  // Of the shared Data quota's usable 9,000 units, the read's first call takes one.
  test.for([
    { name: 'granted', sharedSpent: 0 },
    { name: 'refused by the shared quota', sharedSpent: 8_999 },
  ])(
    'the transaction that reserves a further page of a read rolls back, its unit $name',
    async ({ sharedSpent }, { web, clock }) => {
      clock.set(noonToday)
      const api = await startApi(web)
      const { channelId } = await connected(api, 7)
      const userId = await userIdOf(web, 'user-quota-7@example.com')
      // The API sets no Data API limit per user, and only a Data API read asks for further pages.
      const gateway = createYouTubeGateway({
        vault: api.vault,
        rootUrls: {
          data: api.google.youtubeRootUrl,
          analytics: api.google.youtubeRootUrl,
          reporting: api.google.youtubeRootUrl,
        },
        logger: createLogger(() => {}),
        userDailyLimits: { data: 3 },
      })

      await setShared(web, 'data', sharedSpent)

      // The first call is answered and spends one unit. Scope 4 reserves the second call's unit.
      await expect(
        gateway.readScoped(failingScope(web, userId, { 4: 'after' }), channelId, 'uploads', {}),
      ).rejects.toThrow('The scope failed')
      await setShared(web, 'data', 0)
      // Of the limit of 3, 2 units are left: the whole read, and not one call more.
      const after = []
      for (const name of ['uploads', 'channelSnippet'] as const) {
        const read = await gateway.readScoped(failingScope(web, userId, {}), channelId, name, {})
        after.push(read.ok ? 'ok' : read.refusal)
      }

      expect(after).toEqual(['ok', 'quota_reserved'])
    },
  )
})

/**
 * Holds an uncommitted row on `quota_usage` on a separate connection so a reservation with a
 * short `lock_timeout` fails in Postgres with 55P03 instead of a stub.
 */
async function holdQuotaLock(
  pool: pg.Pool,
  api: 'data' | 'analytics',
  quotaDay: string,
): Promise<() => Promise<void>> {
  const client = await pool.connect()
  try {
    await client.query('begin')
    await client.query(
      "select set_config('role', 'app_web', true), set_config('app.scope', 'user', true)",
    )
    await client.query(
      'insert into quota_usage (api, quota_day, units) values ($1, $2, 1) on conflict (api, quota_day) do update set units = quota_usage.units + 1',
      [api, quotaDay],
    )
  } catch (error) {
    await client.query('rollback').catch(() => {})
    client.release()
    throw error
  }
  return async () => {
    try {
      await client.query('rollback')
    } finally {
      client.release()
    }
  }
}

/** Signs in another user and grants them membership on an existing channel. */
async function addMember(
  api: StartedApi,
  web: WebDatabase,
  worker: WorkerDatabase,
  channelId: string,
  n: number,
): Promise<string> {
  const user = { sub: `96000${n}`, email: `user-quota-${n}@example.com`, name: `Quota ${n}` }
  await signIn(api, user)
  const userId = await userIdOf(web, user.email)
  await worker.forChannel(channelId, (scope) =>
    scope.sql.insert(memberships).values({ channelId, userId, role: 'member' as 'owner' }),
  )
  return userId
}

/**
 * Wraps a user's scope so the leader pauses before its second scope (after its cache miss has
 * registered the flight in `inFlight`) until the test releases it.
 */
function heldLeaderScope(web: WebDatabase, userId: string) {
  const inFlight = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let scopes = 0
  const runScope: UserScope = async (work) => {
    scopes += 1
    if (scopes === 2) {
      inFlight.resolve()
      await release.promise
    }
    return web.asUser(userId, work)
  }
  return {
    runScope,
    inFlight: inFlight.promise,
    release: () => release.resolve(),
    scopes: () => scopes,
  }
}

/** Counts a joining user's scopes and signals once its first scope (cache lookup) has returned. */
function trackedFollowerScope(web: WebDatabase, userId: string) {
  const cacheChecked = Promise.withResolvers<void>()
  let scopes = 0
  const runScope: UserScope = async (work) => {
    scopes += 1
    const result = await web.asUser(userId, work)
    if (scopes === 1) cacheChecked.resolve()
    return result
  }
  return {
    runScope,
    cacheChecked: cacheChecked.promise,
    scopes: () => scopes,
  }
}

describe('stillstats#668: database errors give user quota back once, and joined reads never inherit another user limit', () => {
  test("a shared reservation that throws on the caller's transaction path gives the user's units back exactly", async ({
    web,
    pool,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 2 })
    const { channelId } = await connected(api, 9)
    const userId = await userIdOf(web, 'user-quota-9@example.com')

    const releaseLock = await holdQuotaLock(pool, 'analytics', quotaDayOf(noonToday))
    try {
      await expect(
        web.asUser(userId, async (tx) => {
          await tx.sql.execute(sql`set local lock_timeout = '20ms'`)
          return api.gateway.read(tx, channelId, 'channelTotals', {
            startDate: '2026-06-01',
            endDate: '2026-06-02',
          })
        }),
      ).rejects.toMatchObject({ cause: { code: '55P03' } })
    } finally {
      await releaseLock()
    }

    const after = []
    for (const endDate of ['2026-06-03', '2026-06-04', '2026-06-05']) {
      const read = await web.asUser(userId, (tx) =>
        api.gateway.read(tx, channelId, 'channelTotals', { startDate: '2026-06-01', endDate }),
      )
      after.push(read.ok ? 'ok' : read.refusal)
    }

    expect(after).toEqual(['ok', 'ok', 'quota_reserved'])
    expect(await analyticsUnits(web)).toBe(2)
  })

  test('a shared wave reservation that throws inside reserveUpTo gives the user units back once, not zero or twice', async ({
    web,
    pool,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 4 })
    const { channelId } = await connected(api, 10)
    const userId = await userIdOf(web, 'user-quota-10@example.com')

    // Spend 1 user unit while rolling back the savepoint so the user has 3 of 4 units left and
    // the outer test transaction holds no row lock on quota_usage yet.
    await expect(
      web.asUser(userId, async (tx) => {
        const read = await api.gateway.read(tx, channelId, 'channelTotals', {
          startDate: '2026-06-01',
          endDate: '2026-06-02',
        })
        expect(read.ok).toBe(true)
        throw new Error('rollback after spending one user unit')
      }),
    ).rejects.toThrow('rollback after spending one user unit')

    let scopes = 0
    const lockTimeoutScope: UserScope = (work) => {
      scopes += 1
      const current = scopes
      return web.asUser(userId, async (tx) => {
        if (current === 3) await tx.sql.execute(sql`set local lock_timeout = '20ms'`)
        return work(tx)
      })
    }

    const releaseLock = await holdQuotaLock(pool, 'analytics', quotaDayOf(noonToday))
    try {
      await expect(
        api.gateway.readManyScoped(lockTimeoutScope, channelId, [
          { name: 'channelTotals', request: { startDate: '2026-06-01', endDate: '2026-06-03' } },
          { name: 'channelTotals', request: { startDate: '2026-06-01', endDate: '2026-06-04' } },
        ] as const),
      ).rejects.toMatchObject({ cause: { code: '55P03' } })
    } finally {
      await releaseLock()
    }

    const after = await api.gateway.readManyScoped(
      (work) => web.asUser(userId, work),
      channelId,
      ['05', '06', '07', '08'].map((day) => ({
        name: 'channelTotals' as const,
        request: { startDate: '2026-06-01', endDate: `2026-06-${day}` },
      })),
    )

    expect(after.map((read) => (read.ok ? 'ok' : read.refusal))).toEqual([
      'ok',
      'ok',
      'ok',
      'quota_reserved',
    ])
  })

  test('a joined user with units left gets the read when the leader is refused at its own limit', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 2 })
    const { channelId } = await connected(api, 11)
    const leaderId = await userIdOf(web, 'user-quota-11@example.com')
    const followerId = await addMember(api, web, worker, channelId, 12)

    // Exhaust the leader's 2 Analytics units first.
    for (const endDate of ['2026-06-02', '2026-06-03']) {
      const setup = await api.gateway.readScoped(
        (work) => web.asUser(leaderId, work),
        channelId,
        'channelTotals',
        { startDate: '2026-06-01', endDate },
      )
      expect(setup.ok).toBe(true)
    }

    const req = { startDate: '2026-06-01', endDate: '2026-06-10' }
    const googleBefore = api.google.analyticsRequests.length
    const sharedBefore = await analyticsUnits(web)
    const leader = heldLeaderScope(web, leaderId)
    const follower = trackedFollowerScope(web, followerId)

    const leaderPromise = api.gateway.readScoped(leader.runScope, channelId, 'channelTotals', req)
    await leader.inFlight
    const followerPromise = api.gateway.readScoped(
      follower.runScope,
      channelId,
      'channelTotals',
      req,
    )
    await follower.cacheChecked
    await nextTurn()
    const followerScopesWhileHeld = follower.scopes()

    leader.release()
    const [leaderResult, followerResult] = await Promise.all([leaderPromise, followerPromise])

    expect(followerScopesWhileHeld).toBe(1)
    expect(leaderResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(followerResult.ok).toBe(true)
    expect(api.google.analyticsRequests.length - googleBefore).toBe(1)
    expect((await analyticsUnits(web)) - sharedBefore).toBe(1)

    // The read counted 1 unit against the follower's own limit of 2, leaving 1 more.
    const followerAfter = []
    for (const endDate of ['2026-06-11', '2026-06-12']) {
      const read = await api.gateway.readScoped(
        (work) => web.asUser(followerId, work),
        channelId,
        'channelTotals',
        { startDate: '2026-06-01', endDate },
      )
      followerAfter.push(read.ok ? 'ok' : read.refusal)
    }
    expect(followerAfter).toEqual(['ok', 'quota_reserved'])
  })

  test('a joined user gets a multi-page read when the leader hits its own limit on a later page', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { channelId } = await connected(api, 13)
    const leaderId = await userIdOf(web, 'user-quota-13@example.com')
    const followerId = await addMember(api, web, worker, channelId, 14)
    const gateway = createYouTubeGateway({
      vault: api.vault,
      rootUrls: {
        data: api.google.youtubeRootUrl,
        analytics: api.google.youtubeRootUrl,
        reporting: api.google.youtubeRootUrl,
      },
      logger: createLogger(() => {}),
      userDailyLimits: { data: 2 },
    })

    // Leader spends 1 of its 2 Data units, leaving 1 for page 1 of `uploads` and 0 for page 2.
    const first = await gateway.readScoped(
      (work) => web.asUser(leaderId, work),
      channelId,
      'channelSnippet',
      {},
    )
    expect(first.ok).toBe(true)

    const page1Started = Promise.withResolvers<void>()
    const releasePage1 = Promise.withResolvers<void>()
    let held = false
    api.google.onYouTubeApiRequest(async (url) => {
      if (!held && url.pathname === '/youtube/v3/channels') {
        held = true
        page1Started.resolve()
        await releasePage1.promise
      }
    })

    const follower = trackedFollowerScope(web, followerId)
    try {
      const leaderPromise = gateway.readScoped(
        (work) => web.asUser(leaderId, work),
        channelId,
        'uploads',
        {},
      )
      await page1Started.promise

      const followerPromise = gateway.readScoped(follower.runScope, channelId, 'uploads', {})
      await follower.cacheChecked
      await nextTurn()
      const followerScopesWhileHeld = follower.scopes()

      releasePage1.resolve()
      const [leaderResult, followerResult] = await Promise.all([leaderPromise, followerPromise])

      expect(followerScopesWhileHeld).toBe(1)
      expect(leaderResult).toEqual({ ok: false, refusal: 'quota_reserved' })
      expect(followerResult.ok).toBe(true)
    } finally {
      api.google.onYouTubeApiRequest(null)
    }

    // Both of the follower's Data units went into `uploads`, so an uncached Data call is refused.
    await web.asUser(followerId, (tx) =>
      tx.sql
        .update(readCache)
        .set({ expiresAt: new Date(noonToday.getTime() - 1000) })
        .where(eq(readCache.channelId, channelId)),
    )
    const afterFollower = await gateway.readScoped(
      (work) => web.asUser(followerId, work),
      channelId,
      'channelSnippet',
      {},
    )
    expect(afterFollower).toEqual({ ok: false, refusal: 'quota_reserved' })
  })

  test('when neither joined user is at a limit, Google is asked once and units are counted once', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 2 })
    const { channelId } = await connected(api, 15)
    const leaderId = await userIdOf(web, 'user-quota-15@example.com')
    const followerId = await addMember(api, web, worker, channelId, 16)

    const req = { startDate: '2026-06-01', endDate: '2026-06-15' }
    const googleBefore = api.google.analyticsRequests.length
    const leader = heldLeaderScope(web, leaderId)
    const follower = trackedFollowerScope(web, followerId)

    const leaderPromise = api.gateway.readScoped(leader.runScope, channelId, 'channelTotals', req)
    await leader.inFlight
    const followerPromise = api.gateway.readScoped(
      follower.runScope,
      channelId,
      'channelTotals',
      req,
    )
    await follower.cacheChecked
    await nextTurn()
    const followerScopesWhileHeld = follower.scopes()

    leader.release()
    const [leaderResult, followerResult] = await Promise.all([leaderPromise, followerPromise])

    expect(followerScopesWhileHeld).toBe(1)
    expect(leaderResult.ok && followerResult.ok).toBe(true)
    expect(api.google.analyticsRequests.length - googleBefore).toBe(1)
    expect(await analyticsUnits(web)).toBe(1)
    expect(follower.scopes()).toBe(1)
  })

  test('when both joined users are at their limits, both are refused and nothing shared is spent', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 1 })
    const { channelId } = await connected(api, 17)
    const leaderId = await userIdOf(web, 'user-quota-17@example.com')
    const followerId = await addMember(api, web, worker, channelId, 18)

    expect(
      (
        await api.gateway.readScoped(
          (work) => web.asUser(leaderId, work),
          channelId,
          'channelTotals',
          { startDate: '2026-06-01', endDate: '2026-06-02' },
        )
      ).ok,
    ).toBe(true)
    expect(
      (
        await api.gateway.readScoped(
          (work) => web.asUser(followerId, work),
          channelId,
          'channelTotals',
          { startDate: '2026-06-01', endDate: '2026-06-03' },
        )
      ).ok,
    ).toBe(true)

    const req = { startDate: '2026-06-01', endDate: '2026-06-16' }
    const googleBefore = api.google.analyticsRequests.length
    const sharedBefore = await analyticsUnits(web)
    const leader = heldLeaderScope(web, leaderId)
    const follower = trackedFollowerScope(web, followerId)

    const leaderPromise = api.gateway.readScoped(leader.runScope, channelId, 'channelTotals', req)
    await leader.inFlight
    const followerPromise = api.gateway.readScoped(
      follower.runScope,
      channelId,
      'channelTotals',
      req,
    )
    await follower.cacheChecked
    await nextTurn()
    const followerScopesWhileHeld = follower.scopes()

    leader.release()
    const [leaderResult, followerResult] = await Promise.all([leaderPromise, followerPromise])

    expect(followerScopesWhileHeld).toBe(1)
    expect(leaderResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(followerResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(api.google.analyticsRequests.length - googleBefore).toBe(0)
    expect(await analyticsUnits(web)).toBe(sharedBefore)
  })

  test('a refusal by the shared quota stays shared and the joined read makes no second reservation', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 4 })
    const { channelId } = await connected(api, 19)
    const leaderId = await userIdOf(web, 'user-quota-19@example.com')
    const followerId = await addMember(api, web, worker, channelId, 20)

    await setShared(web, 'analytics', 90_000)

    const req = { startDate: '2026-06-01', endDate: '2026-06-17' }
    const googleBefore = api.google.analyticsRequests.length
    const leader = heldLeaderScope(web, leaderId)
    const follower = trackedFollowerScope(web, followerId)

    const leaderPromise = api.gateway.readScoped(leader.runScope, channelId, 'channelTotals', req)
    await leader.inFlight
    const followerPromise = api.gateway.readScoped(
      follower.runScope,
      channelId,
      'channelTotals',
      req,
    )
    await follower.cacheChecked
    await nextTurn()
    const followerScopesWhileHeld = follower.scopes()

    leader.release()
    const [leaderResult, followerResult] = await Promise.all([leaderPromise, followerPromise])

    expect(followerScopesWhileHeld).toBe(1)
    expect(leaderResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(followerResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(follower.scopes()).toBe(1)
    expect(api.google.analyticsRequests.length - googleBefore).toBe(0)
    expect(await analyticsUnits(web)).toBe(90_000)
  })

  test('three users on one channel with the first at its limit ask Google once for the other two', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 1 })
    const { channelId } = await connected(api, 21)
    const leaderId = await userIdOf(web, 'user-quota-21@example.com')
    const secondId = await addMember(api, web, worker, channelId, 22)
    const thirdId = await addMember(api, web, worker, channelId, 23)

    // Exhaust the first user's limit.
    expect(
      (
        await api.gateway.readScoped(
          (work) => web.asUser(leaderId, work),
          channelId,
          'channelTotals',
          { startDate: '2026-06-01', endDate: '2026-06-02' },
        )
      ).ok,
    ).toBe(true)

    const req = { startDate: '2026-06-01', endDate: '2026-06-18' }
    const googleBefore = api.google.analyticsRequests.length
    const sharedBefore = await analyticsUnits(web)
    const leader = heldLeaderScope(web, leaderId)
    const second = trackedFollowerScope(web, secondId)
    const third = trackedFollowerScope(web, thirdId)

    const leaderPromise = api.gateway.readScoped(leader.runScope, channelId, 'channelTotals', req)
    await leader.inFlight
    const secondPromise = api.gateway.readScoped(second.runScope, channelId, 'channelTotals', req)
    const thirdPromise = api.gateway.readScoped(third.runScope, channelId, 'channelTotals', req)
    await Promise.all([second.cacheChecked, third.cacheChecked])
    await nextTurn()
    const scopesWhileHeld = [second.scopes(), third.scopes()]

    leader.release()
    const [leaderResult, secondResult, thirdResult] = await Promise.all([
      leaderPromise,
      secondPromise,
      thirdPromise,
    ])

    expect(scopesWhileHeld).toEqual([1, 1])
    expect(leaderResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(secondResult.ok && thirdResult.ok).toBe(true)
    expect(api.google.analyticsRequests.length - googleBefore).toBe(1)
    expect((await analyticsUnits(web)) - sharedBefore).toBe(1)
  })

  test('three users with the first two at their limits serve the third with one Google call', async ({
    web,
    worker,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web, { userAnalyticsDailyLimit: 1 })
    const { channelId } = await connected(api, 24)
    const firstId = await userIdOf(web, 'user-quota-24@example.com')
    const secondId = await addMember(api, web, worker, channelId, 25)
    const thirdId = await addMember(api, web, worker, channelId, 26)

    for (const [userId, endDate] of [
      [firstId, '2026-06-02'],
      [secondId, '2026-06-03'],
    ] as const) {
      expect(
        (
          await api.gateway.readScoped(
            (work) => web.asUser(userId, work),
            channelId,
            'channelTotals',
            { startDate: '2026-06-01', endDate },
          )
        ).ok,
      ).toBe(true)
    }

    const req = { startDate: '2026-06-01', endDate: '2026-06-19' }
    const googleBefore = api.google.analyticsRequests.length
    const sharedBefore = await analyticsUnits(web)
    const first = heldLeaderScope(web, firstId)
    const second = trackedFollowerScope(web, secondId)
    const third = trackedFollowerScope(web, thirdId)

    const firstPromise = api.gateway.readScoped(first.runScope, channelId, 'channelTotals', req)
    await first.inFlight
    const secondPromise = api.gateway.readScoped(second.runScope, channelId, 'channelTotals', req)
    const thirdPromise = api.gateway.readScoped(third.runScope, channelId, 'channelTotals', req)
    await Promise.all([second.cacheChecked, third.cacheChecked])
    await nextTurn()
    const scopesWhileHeld = [second.scopes(), third.scopes()]

    first.release()
    const [firstResult, secondResult, thirdResult] = await Promise.all([
      firstPromise,
      secondPromise,
      thirdPromise,
    ])

    expect(scopesWhileHeld).toEqual([1, 1])
    expect(firstResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(secondResult).toEqual({ ok: false, refusal: 'quota_reserved' })
    expect(thirdResult.ok).toBe(true)
    expect(api.google.analyticsRequests.length - googleBefore).toBe(1)
    expect((await analyticsUnits(web)) - sharedBefore).toBe(1)
  })
})
