// Limits: these tests stand in for Google with packages/fake-google, so they cannot observe live
// YouTube quota enforcement. The database harness's `test` runs every scope as a savepoint on one
// connection, one at a time, so it cannot race two quota reservations against Postgres. This file
// opens `web` and `worker` on a real pg.Pool against a temporary migrated database (precedent:
// packages/database/test/pro-picks-locks.test.ts), so each scope runs in its own Postgres
// transaction and concurrent reservations genuinely contend on `quota_usage`.
import { setTimeout as delay } from 'node:timers/promises'
import {
  type JobQueue,
  openWebDatabase,
  openWorkerDatabase,
  quotaUsage,
} from '@creator-analytics/database'
import { type MigrationDatabase, migrationDatabase } from '@creator-analytics/database/testing'
import { createLogger } from '@creator-analytics/reporter'
import {
  createYouTubeGateway,
  quotaDayOf,
  type YouTubeApi,
} from '@creator-analytics/youtube-gateway'
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'

const usableAnalyticsUnits = 90_000
const discardJobs: JobQueue = {
  send: () => Promise.resolve(null),
  count: () => Promise.resolve(0),
}

let database: MigrationDatabase

beforeAll(async () => {
  database = await migrationDatabase('scoped_quota_concurrency')
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

function gatewayReplica(api: Awaited<ReturnType<typeof startApi>>) {
  return createYouTubeGateway({
    vault: api.vault,
    rootUrls: {
      data: api.google.youtubeRootUrl,
      analytics: api.google.youtubeRootUrl,
      reporting: api.google.youtubeRootUrl,
    },
    logger: createLogger(() => {}),
  })
}

async function setupChannel(
  web: Awaited<ReturnType<typeof openWebDatabase>>,
  user: { sub: string; email: string; name: string },
  youtubeChannelId: string,
) {
  const api = await startApi(web)
  const browser = await signIn(api, user)
  api.google.pickChannel(youtubeChannelId)
  api.google.setChannel(youtubeChannelId, {
    title: youtubeChannelId,
    createdAt: '2020-01-01T00:00:00Z',
    uploads: [],
    days: { '2026-10-01': { engagedViews: 5, views: 10 } },
  })
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('expected connected channel')
  const userId = await userIdOf(web, user.email)
  return { api, channelId, userId }
}

describe('concurrent Postgres quota reservations across pooled connections', () => {
  test('four replicas racing on the last usable Analytics unit do not overshoot the 90% cap', async () => {
    const now = new Date('2026-10-07T19:00:00Z')
    const quotaDay = quotaDayOf(now)
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: discardJobs, clock: () => now })
      const { api, channelId, userId } = await setupChannel(
        web,
        { sub: '910001', email: 'quota-fast-path@example.com', name: 'Quota Fast Path' },
        'UC-quota-fast-path',
      )

      await web.asUser(userId, (tx) =>
        tx.sql
          .insert(quotaUsage)
          .values({ api: 'analytics', quotaDay, units: usableAnalyticsUnits - 1 })
          .onConflictDoUpdate({
            target: [quotaUsage.api, quotaUsage.quotaDay],
            set: { units: usableAnalyticsUnits - 1 },
          }),
      )

      const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
      const replicas = Array.from({ length: 4 }, () => gatewayReplica(api))

      const results = await Promise.all(
        replicas.map((replica, i) =>
          replica.readScoped(runScope, channelId, 'channelTotals', {
            startDate: `2026-09-0${i + 1}`,
            endDate: '2026-10-03',
          }),
        ),
      )

      expect(results.filter((r) => r.ok)).toHaveLength(1)
      expect(results.filter((r) => !r.ok && r.refusal === 'quota_reserved')).toHaveLength(3)
      const [usage] = await web.asUser(userId, (tx) =>
        tx.sql
          .select({ units: quotaUsage.units })
          .from(quotaUsage)
          .where(and(eq(quotaUsage.api, 'analytics'), eq(quotaUsage.quotaDay, quotaDay))),
      )
      expect(usage).toEqual({ units: usableAnalyticsUnits })
    })
  })

  test('six replicas racing multi-read waves across the last two Analytics units stop at the 90% cap', async () => {
    const now = new Date('2026-10-08T19:00:00Z')
    const quotaDay = quotaDayOf(now)
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: discardJobs, clock: () => now })
      const { api, channelId, userId } = await setupChannel(
        web,
        { sub: '910002', email: 'quota-boundary@example.com', name: 'Quota Boundary' },
        'UC-quota-boundary',
      )

      // Leave 2 usable units while each replica requests a 3-unit wave, forcing every replica past
      // the fast-path `setWhere` into the `SELECT ... FOR UPDATE` boundary branch.
      await web.asUser(userId, (tx) =>
        tx.sql
          .insert(quotaUsage)
          .values({ api: 'analytics', quotaDay, units: usableAnalyticsUnits - 2 })
          .onConflictDoUpdate({
            target: [quotaUsage.api, quotaUsage.quotaDay],
            set: { units: usableAnalyticsUnits - 2 },
          }),
      )

      // Synchronize all 6 replicas right before their Step-3 reservation scope so every connection
      // hits `reserveUpTo` at the same instant. Two locks each hold the cap there, so the test fails
      // only with both gone: the `SELECT ... FOR UPDATE`, and the refused upsert before it, since an
      // `ON CONFLICT DO UPDATE` locks the row even when its WHERE refuses the update.
      const replicaCount = 6
      let readyCount = 0
      let releaseAll = () => {}
      const allReady = new Promise<void>((resolve) => {
        releaseAll = resolve
      })
      const synchronizedScope = () => {
        let calls = 0
        return async <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
          calls += 1
          if (calls === 3) {
            readyCount += 1
            if (readyCount === replicaCount) releaseAll()
            await allReady
          }
          return web.asUser(userId, work)
        }
      }
      const replicas = Array.from({ length: replicaCount }, () => gatewayReplica(api))

      const waves = await Promise.all(
        replicas.map((replica, i) => {
          const range = { startDate: `2026-09-0${i + 1}`, endDate: '2026-10-03' }
          return replica.readManyScoped(synchronizedScope(), channelId, [
            { name: 'channelTotals', request: range },
            { name: 'channelDailySeries', request: range },
            { name: 'channelCountries', request: range },
          ] as const)
        }),
      )

      const flat = waves.flat()
      expect(flat.filter((r) => r.ok)).toHaveLength(2)
      expect(flat.filter((r) => !r.ok && r.refusal === 'quota_reserved')).toHaveLength(16)
      const [usage] = await web.asUser(userId, (tx) =>
        tx.sql
          .select({ units: quotaUsage.units })
          .from(quotaUsage)
          .where(and(eq(quotaUsage.api, 'analytics'), eq(quotaUsage.quotaDay, quotaDay))),
      )
      expect(usage).toEqual({ units: usableAnalyticsUnits })
    })
  })

  test('four concurrent worker gateway.read calls racing on the last usable Analytics unit stop at the 90% cap', async () => {
    const now = new Date('2026-10-09T19:00:00Z')
    const quotaDay = quotaDayOf(now)
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: discardJobs, clock: () => now })
      const worker = await openWorkerDatabase(pool, { jobs: discardJobs, clock: () => now })
      const { api, channelId, userId } = await setupChannel(
        web,
        { sub: '910003', email: 'quota-worker-path@example.com', name: 'Quota Worker Path' },
        'UC-quota-worker-path',
      )

      await web.asUser(userId, (tx) =>
        tx.sql
          .insert(quotaUsage)
          .values({ api: 'analytics', quotaDay, units: usableAnalyticsUnits - 1 })
          .onConflictDoUpdate({
            target: [quotaUsage.api, quotaUsage.quotaDay],
            set: { units: usableAnalyticsUnits - 1 },
          }),
      )

      // All 4 scopes are open before any reads the quota, and Google answers slowly, so each of the
      // other 3 meets the quota while the first call's units are not committed yet.
      const readerCount = 4
      let openCount = 0
      let releaseAll = () => {}
      const allOpen = new Promise<void>((resolve) => {
        releaseAll = resolve
      })
      api.google.onYouTubeApiRequest(() => delay(200))

      const results = await Promise.all(
        Array.from({ length: readerCount }, (_, i) =>
          worker.forChannel(channelId, async (tx) => {
            await tx.sql.execute(sql`select 1`)
            openCount += 1
            if (openCount === readerCount) releaseAll()
            await allOpen
            return gatewayReplica(api).read(tx, channelId, 'channelTotals', {
              startDate: `2026-09-0${i + 1}`,
              endDate: '2026-10-03',
            })
          }),
        ),
      )

      expect(results.filter((r) => r.ok)).toHaveLength(1)
      expect(results.filter((r) => !r.ok && r.refusal === 'quota_reserved')).toHaveLength(3)
      const [usage] = await web.asUser(userId, (tx) =>
        tx.sql
          .select({ units: quotaUsage.units })
          .from(quotaUsage)
          .where(and(eq(quotaUsage.api, 'analytics'), eq(quotaUsage.quotaDay, quotaDay))),
      )
      expect(usage).toEqual({ units: usableAnalyticsUnits })
    })
  })

  test('a wave giving back units it did not spend, while another reservation holds the Data row, waits for it and answers google_failed', async () => {
    const now = new Date('2026-10-10T19:00:00Z')
    const quotaDay = quotaDayOf(now)
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs: discardJobs, clock: () => now })
      const { api, channelId, userId } = await setupChannel(
        web,
        { sub: '910004', email: 'quota-refund-order@example.com', name: 'Quota Refund Order' },
        'UC-quota-refund-order',
      )

      // Google answers neither call, and the Analytics call fails first.
      api.google.dropAnalyticsApi()
      api.google.dropDataApi('/youtube/v3/channels')
      api.google.onYouTubeApiRequest(async (url) => {
        if (url.pathname.startsWith('/youtube/v3/')) await delay(200)
      })

      const addUnit = (tx: Parameters<Parameters<typeof web.asUser>[1]>[0], name: YouTubeApi) =>
        tx.sql
          .insert(quotaUsage)
          .values({ api: name, quotaDay, units: 1 })
          .onConflictDoUpdate({
            target: [quotaUsage.api, quotaUsage.quotaDay],
            set: { units: sql`${quotaUsage.units} + 1` },
          })
      const isRefundWaiting = async () => {
        const { rows } = await pool.query('select 1 from pg_locks where not granted')
        return rows.length > 0
      }

      // The wave's fourth scope gives its units back. Just before it, another reservation takes the
      // Data row, then, once the wave waits on a lock, the Analytics row, in the order every
      // reservation takes the two.
      let scopes = 0
      let reservation: Promise<unknown> = Promise.resolve()
      const runScope = async <T>(work: Parameters<typeof web.asUser<T>>[1]): Promise<T> => {
        scopes += 1
        if (scopes === 4) {
          await new Promise<void>((dataRowHeld) => {
            reservation = web.asUser(userId, async (tx) => {
              await addUnit(tx, 'data')
              dataRowHeld()
              while (!(await isRefundWaiting())) await delay(10)
              await addUnit(tx, 'analytics')
            })
            reservation.catch(() => {})
          })
        }
        return web.asUser(userId, work)
      }

      const results = await gatewayReplica(api).readManyScoped(runScope, channelId, [
        { name: 'channelTotals', request: { startDate: '2026-09-01', endDate: '2026-10-03' } },
        { name: 'uploads', request: {} },
      ] as const)
      await reservation

      expect(results).toEqual([
        { ok: false, refusal: 'google_failed' },
        { ok: false, refusal: 'google_failed' },
      ])
    })
  })
})
