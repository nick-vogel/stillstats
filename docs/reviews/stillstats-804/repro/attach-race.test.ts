// Limits: Google is the fake Google server, so this repro cannot prove Google's real consent
// screen or when Google sends a security event. Nick connecting his own channel on the deployed
// product covers the real consent screen, and revoking the product's access in his Google account
// settings covers Google's revocation event. Like apps/api/src/revenue-consent-race.test.ts, this
// repro commits on connections of its own in a database of its own.
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { channelsOf, connect, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import {
  connectionIdentifiers,
  connections,
  type JobQueue,
  openWebDatabase,
  openWorkerDatabase,
  type WebDatabase,
  type WorkerDatabase,
} from '../../../../packages/database/src/index.ts'
import {
  type MigrationDatabase,
  migrationDatabase,
} from '../../../../packages/database/test/harness.ts'
import { markRevokedByGoogle } from '../../../../packages/token-vault/src/index.ts'

const jobs: JobQueue = { send: () => Promise.resolve(null), count: () => Promise.resolve(0) }

let database: MigrationDatabase

beforeAll(async () => {
  database = await migrationDatabase('attach_race_repro')
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

async function isConnectionInsertWaiting() {
  return database.asAdmin(async (admin) => {
    const { rows } = await admin.query(
      `select 1 from pg_stat_activity where datname = current_database()
         and wait_event_type = 'Lock' and query like 'insert into "connections"%'`,
    )
    return rows.length > 0
  })
}

async function revokedDuringAttach<T>(
  worker: WorkerDatabase,
  channelId: string,
  reconnect: () => Promise<T>,
): Promise<T> {
  let reconnecting: Promise<T> | undefined
  await worker.forChannel(channelId, async (tx) => {
    await markRevokedByGoogle(tx, { channelId })
    reconnecting = reconnect()
    reconnecting.catch(() => {})
    await vi.waitFor(async () => expect(await isConnectionInsertWaiting()).toBe(true), {
      timeout: 10_000,
      interval: 20,
    })
  })
  if (!reconnecting) throw new Error('The reconnect never started')
  return reconnecting
}

async function connectedCreator(web: WebDatabase, suffix: string) {
  const api = await startApi(web)
  const email = `creator-${suffix}@example.com`
  const browser = await signIn(api, { sub: `sub-${suffix}`, email, name: 'Creator' })
  const youtubeChannelId = `UC-${suffix}`
  api.google.pickChannel(youtubeChannelId)
  api.google.setChannel(youtubeChannelId, { createdAt: '2019-03-01T06:00:00Z', uploads: [] })
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('The creator has no connected channel')
  return { api, browser, channelId }
}

function storedOf(worker: WorkerDatabase, channelId: string) {
  return worker.forChannel(channelId, async (tx) => ({
    connections: await tx.sql.select().from(connections),
    identifiers: await tx.sql.select().from(connectionIdentifiers),
  }))
}

describe('repro: a connection that ends while a reconnect attaches its grant (stillstats#804)', () => {
  test('the creator lands on channel_disconnecting, not on connected=1', async () => {
    await database.asApp(async (pool) => {
      const web = await openWebDatabase(pool, { jobs })
      const worker = await openWorkerDatabase(pool, { jobs })
      const { browser, channelId } = await connectedCreator(web, 'attach-repro')
      const before = await storedOf(worker, channelId)

      const landedOn = await revokedDuringAttach(worker, channelId, () => connect(browser))

      expect(Object.fromEntries(landedOn.searchParams)).toEqual({
        connect_error: 'channel_disconnecting',
      })
      expect(await storedOf(worker, channelId)).toEqual({
        ...before,
        connections: before.connections.map((row) => ({ ...row, status: 'revoked' })),
      })
    })
  })
})
