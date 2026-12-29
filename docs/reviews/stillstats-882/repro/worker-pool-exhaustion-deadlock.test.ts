import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, onTestFinished, test } from 'vitest'
import { startJobRunner } from '../../../../packages/database/src/index.ts'
import { migrationDatabase } from '../../../../packages/database/test/harness.ts'
import { fixtureContentRoot } from '../../../../packages/releases/test/testing.ts'

const workerEntry = fileURLToPath(new URL('../../../../apps/worker/src/worker.ts', import.meta.url))

const tenSystemQueues = [
  'feedbackRetention',
  'deletionLogRetention',
  'deletionRequestRetention',
  'requestTimingRetention',
  'cacheSweep',
  'probeRoster',
  'reportingJobRoster',
  'deletedVideoCheckRoster',
  'historyPurgeRoster',
  'retentionCurveRoster',
] as const

describe('finding 1: ten active jobs saturate the worker pool and deadlock stopWorker past Docker 10s limit', () => {
  test('worker.ts exits with code 1 and returns all ten jobs to retry within 10 seconds', async () => {
    const database = await migrationDatabase('repro_worker_pool_deadlock')
    onTestFinished(() => database.drop())
    await database.migrateOn()

    await database.asAdmin((admin) =>
      database.asApp(async (app) => {
        const sender = await startJobRunner(app)
        const ids: string[] = []
        for (const queue of tenSystemQueues) {
          const id = await sender.send(queue, {})
          if (id) ids.push(id)
        }
        await sender.stop({ graceful: false })

        const states = async () =>
          (await app.query('select state from pgboss.job where id = any($1)', [ids])).rows.map(
            (row) => row.state as string,
          )

        // Lock public tables (not pgboss.*) so all 10 handlers hold their pool connections open.
        const lock = await admin.connect()
        const { rows: tables } = await lock.query<{ tablename: string }>(
          "select tablename from pg_tables where schemaname = 'public'",
        )
        await lock.query('begin')
        for (const { tablename } of tables) {
          await lock.query(`lock table public."${tablename}" in access exclusive mode`)
        }

        const child = spawn(process.execPath, [workerEntry], {
          env: {
            PATH: process.env.PATH ?? '',
            STILLSTATS_ENVIRONMENT: 'production',
            RELEASE_CONTENT_ROOT: fixtureContentRoot,
            DATABASE_URL: app.options.connectionString,
            DELETION_LOG_KEY: randomBytes(32).toString('base64'),
            GOOGLE_CLIENT_ID: 'test',
            GOOGLE_CLIENT_SECRET: 'test',
            TOKEN_ENCRYPTION_KEYS: `1:${randomBytes(32).toString('base64')}`,
          },
        })
        const exited = once(child, 'exit')
        let stdout = ''
        let stderr = ''
        child.stdout.on('data', (chunk) => {
          stdout += chunk
        })
        child.stderr.on('data', (chunk) => {
          stderr += chunk
        })

        try {
          await expect.poll(() => stdout, { timeout: 15_000 }).toContain('Job worker started')
          await expect
            .poll(async () => (await states()).filter((state) => state === 'active').length, {
              timeout: 10_000,
            })
            .toBe(10)

          await sleep(500)
          child.kill('SIGTERM')

          const outcome = await Promise.race([
            exited.then(([code, signal]) => ({ hung: false, code, signal })),
            sleep(10_000).then(() => ({ hung: true, code: null, signal: null })),
          ])

          expect(outcome).toEqual({ hung: false, code: 1, signal: null })
          expect(stderr).toContain('Job worker stopped before every running job finished')
          expect(await states()).toEqual(Array(10).fill('retry'))
        } finally {
          lock.release(true)
          child.kill('SIGKILL')
        }
      }),
    )
  }, 45_000)
})
