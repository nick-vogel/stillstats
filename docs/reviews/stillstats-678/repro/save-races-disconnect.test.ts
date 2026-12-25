import type { Pool } from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { Browser } from '../../../../apps/api/test/browser.ts'
import { seedChannel, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { jobQueue, startJobRunner } from '../../../../packages/database/src/jobs.ts'
import { openWebDatabase } from '../../../../packages/database/src/open.ts'
import {
  type MigrationDatabase,
  migrationDatabase,
} from '../../../../packages/database/test/migration-database.ts'

let database: MigrationDatabase

beforeAll(async () => {
  database = await migrationDatabase('year_report_race', '0056_claim_channel_scope_clock')
  await database.migrateOn()
}, 60_000)

afterAll(async () => {
  await database?.drop()
})

async function untilSaveWaits(admin: Pool): Promise<void> {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    const { rowCount } = await admin.query(
      "select 1 from pg_locks where not granted and relation = 'year_report_metrics'::regclass",
    )
    if (rowCount) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('The save never reached its write')
}

/**
 * Holds the save after its membership check and before its write, runs `between`, then lets it go.
 * Production's requests each have a pooled connection, as here, so `between` commits on its own.
 */
async function saveAround(
  email: string,
  youtubeChannelId: string,
  between: (browser: Browser, channelId: string) => Promise<unknown>,
) {
  return database.asApp(async (app) => {
    const boss = await startJobRunner(app)
    try {
      const api = await startApi(await openWebDatabase(app, { jobs: jobQueue(boss) }))
      const browser = await signIn(api, { sub: email, email, name: 'A Racing Creator' })
      const channelId = await seedChannel(api, browser, youtubeChannelId)
      const answer = await database.asAdmin(async (admin) => {
        const locker = await admin.connect()
        try {
          await locker.query('begin')
          await locker.query('lock table year_report_metrics in exclusive mode')
          const saving = browser.fetch(`/api/channels/${channelId}/year-report-metrics`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ metrics: ['views'] }),
          })
          await untilSaveWaits(admin)
          await between(browser, channelId)
          await locker.query('commit')
          const response = await saving
          return { status: response.status, body: await response.json() }
        } finally {
          locker.release()
        }
      })
      await api.timingsSettled()
      return { answer, reports: api.reporter.reports.length }
    } finally {
      await boss.stop({ graceful: false })
    }
  })
}

test('control: a save held at its write, with the membership still there, is stored', async () => {
  const { answer, reports } = await saveAround('control@example.com', 'UC-control', async () => {})

  expect(answer).toEqual({ status: 200, body: { metrics: ['views'] } })
  expect(reports).toBe(0)
}, 60_000)

test('a save whose channel is disconnected between its check and its write answers not_connected', async () => {
  const { answer, reports } = await saveAround(
    'racing@example.com',
    'UC-racing',
    async (browser, channelId) => {
      const path = `/api/channels/${channelId}/disconnect`
      expect((await browser.fetch(path, { method: 'POST' })).status).toBe(200)
    },
  )

  expect(answer).toEqual({ status: 404, body: { refusal: 'not_connected' } })
  expect(reports).toBe(0)
}, 60_000)
