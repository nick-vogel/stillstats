// Limits: Google is the fake Google server, so these tests cannot prove the consent screen or when
// Google sends a security event. The database harness's `test` runs every scope on one connection,
// one at a time, so it cannot end a connection while a consent is storing its grant. These tests
// commit, on connections of their own, in a database of their own. Nick giving revenue consent for
// their own channel on the deployed product covers the consent screen, and then removing the
// product's access in their Google account settings covers the security event.
import {
  connectionIdentifiers,
  connections,
  type JobQueue,
  openWebDatabase,
  openWorkerDatabase,
  type WebDatabase,
  type WorkerDatabase,
} from '@creator-analytics/database'
import { type MigrationDatabase, migrationDatabase } from '@creator-analytics/database/testing'
import { type ConsentIntent, markRevokedByGoogle } from '@creator-analytics/token-vault'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { channelsOf, connect, giveRevenueConsent, signIn, userIdOf } from '../test/flows.ts'
import { startApi } from '../test/start-api.ts'

const jobs: JobQueue = { send: () => Promise.resolve(null), count: () => Promise.resolve(0) }

let database: MigrationDatabase

beforeAll(async () => {
  database = await migrationDatabase('revenue_consent_race')
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

type ConnectionWrite = 'insert into' | 'update'

/** Whether another session waits on a lock to write a connection. */
async function isConnectionWriteWaiting(write: ConnectionWrite) {
  return database.asAdmin(async (admin) => {
    const { rows } = await admin.query(
      `select 1 from pg_stat_activity where datname = current_database()
         and wait_event_type = 'Lock' and query like $1`,
      [`${write} "connections"%`],
    )
    return rows.length > 0
  })
}

/**
 * Runs `consent` while a security event's revocation of the channel is written but not committed,
 * and commits it once the consent's `write` waits for the connection: after the consent read the
 * connection as active, and before its own write matches a row.
 */
async function revokedDuring<T>(
  worker: WorkerDatabase,
  channelId: string,
  write: ConnectionWrite,
  consent: () => Promise<T>,
): Promise<T> {
  let consenting: Promise<T> | undefined
  await worker.forChannel(channelId, async (tx) => {
    await markRevokedByGoogle(tx, { channelId })
    consenting = consent()
    consenting.catch(() => {})
    await vi.waitFor(async () => expect(await isConnectionWriteWaiting(write)).toBe(true), {
      timeout: 10_000,
      interval: 20,
    })
  })
  if (!consenting) throw new Error('The consent never started')
  return consenting
}

/** The API with a creator's connected channel, and another creator's beside it. */
async function connectedCreators(web: WebDatabase, test: string) {
  const api = await startApi(web)
  const connected = async (name: string) => {
    const email = `${name}-${test}@example.com`
    const browser = await signIn(api, { sub: `${name}-${test}`, email, name })
    const youtubeChannelId = `UC-${name}-${test}`
    api.google.pickChannel(youtubeChannelId)
    api.google.setChannel(youtubeChannelId, { createdAt: '2019-03-01T06:00:00Z', uploads: [] })
    await connect(browser)
    const { channels } = await channelsOf(browser)
    const channelId = channels[0]?.id
    if (!channelId) throw new Error('The creator has no connected channel')
    return { browser, channelId, youtubeChannelId, userId: await userIdOf(web, email) }
  }
  const other = await connected('other')
  return { api, other, creator: await connected('creator') }
}

async function consentedGrant(
  { vault }: Awaited<ReturnType<typeof startApi>>,
  web: WebDatabase,
  userId: string,
  intent: ConsentIntent,
) {
  const { authorizationUrl } = await web.asUser(userId, (tx) =>
    vault.beginConsent(tx, intent, 'choose'),
  )
  const redirect = await fetch(authorizationUrl, { redirect: 'manual' })
  const callback = new URL(redirect.headers.get('location') ?? '')
  const consent = await web.asUser(userId, (tx) =>
    vault.completeConsent(tx, Object.fromEntries(callback.searchParams)),
  )
  if (!consent.ok) throw new Error(`The consent was refused: ${consent.refusal}`)
  return consent.grant
}

/** What the channel's scope reads of its connection. */
function storedOf(worker: WorkerDatabase, channelId: string) {
  return worker.forChannel(channelId, async (tx) => ({
    connections: await tx.sql.select().from(connections),
    identifiers: await tx.sql.select().from(connectionIdentifiers),
  }))
}

describe('a connection that ends while its revenue consent is being stored (stillstats#804)', () => {
  test('addScopes answers connection_revoked and stores nothing', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs })
      const worker = await openWorkerDatabase(pool, { jobs })
      const { api, creator, other } = await connectedCreators(web, 'vault')
      const { channelId, youtubeChannelId, userId } = creator
      const before = await storedOf(worker, channelId)
      const othersBefore = await storedOf(worker, other.channelId)
      const grant = await consentedGrant(api, web, userId, { purpose: 'revenue', channelId })

      const added = await revokedDuring(worker, channelId, 'update', () =>
        web.asUser(userId, (tx) => api.vault.addScopes(tx, channelId, { grant, youtubeChannelId })),
      )

      expect(added).toEqual({ ok: false, refusal: 'connection_revoked' })
      expect(await storedOf(worker, channelId)).toEqual({
        ...before,
        connections: before.connections.map((row) => ({ ...row, status: 'revoked' })),
      })
      expect(await storedOf(worker, other.channelId)).toEqual(othersBefore)
    })
  })

  test('the creator lands on connection_revoked, not on revenue_consented', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs })
      const worker = await openWorkerDatabase(pool, { jobs })
      const { creator } = await connectedCreators(web, 'landing')

      const landedOn = await revokedDuring(worker, creator.channelId, 'update', () =>
        giveRevenueConsent(creator.browser, creator.channelId),
      )

      expect(Object.fromEntries(landedOn.searchParams)).toEqual({
        revenue_error: 'connection_revoked',
      })
    })
  })
})

describe('a connection that ends while a reconnect is being stored (stillstats#804)', () => {
  test('attach answers connection_revoked and stores nothing', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs })
      const worker = await openWorkerDatabase(pool, { jobs })
      const { api, creator, other } = await connectedCreators(web, 'attach')
      const { channelId, youtubeChannelId, userId } = creator
      const before = await storedOf(worker, channelId)
      const othersBefore = await storedOf(worker, other.channelId)
      const grant = await consentedGrant(api, web, userId, { purpose: 'connect' })

      const attached = await revokedDuring(worker, channelId, 'insert into', () =>
        web.asUser(userId, (tx) => api.vault.attach(tx, channelId, { grant, youtubeChannelId })),
      )

      expect(attached).toEqual({ ok: false, refusal: 'connection_revoked' })
      expect(await storedOf(worker, channelId)).toEqual({
        ...before,
        connections: before.connections.map((row) => ({ ...row, status: 'revoked' })),
      })
      expect(await storedOf(worker, other.channelId)).toEqual(othersBefore)
    })
  })

  test('the creator lands on channel_disconnecting, and only the first connect asks for a reporting job', async () => {
    await database.asApp(async (pool) => {
      const send = vi.fn<JobQueue['send']>(() => Promise.resolve(null))
      const web = await openWebDatabase(pool, { jobs: { ...jobs, send } })
      const worker = await openWorkerDatabase(pool, { jobs })
      const { creator } = await connectedCreators(web, 'reconnect')

      const landedOn = await revokedDuring(worker, creator.channelId, 'insert into', () =>
        connect(creator.browser),
      )

      expect(Object.fromEntries(landedOn.searchParams)).toEqual({
        connect_error: 'channel_disconnecting',
      })
      const reportingJobs = send.mock.calls.filter(
        ([, name, data]) =>
          name === 'ensureReportingJob' &&
          'channelId' in data &&
          data.channelId === creator.channelId,
      )
      expect(reportingJobs).toHaveLength(1)
    })
  })
})
