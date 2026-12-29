// Limits: startup config validation runs in-process through `readWorkerBootConfig` and
// `readWorkerRuntimeConfig`, plus thin child-process smoke tests of `worker.ts` verifying entry
// wiring and GlitchTip reporting before `DATABASE_URL`, and two of a running worker: one takes stop
// signals, and one holds ten jobs open. No test here waits out the real 8 second stop. The image's
// smoke run in CI covers the container against Postgres.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { startJobRunner } from '@creator-analytics/database'
import { migrationDatabase } from '@creator-analytics/database/testing'
import { fixtureContentRoot } from '@creator-analytics/releases/testing'
import { startFakeGlitchTip } from '@creator-analytics/reporter/testing'
import type pg from 'pg'
import { describe, expect, onTestFinished, test } from 'vitest'
import { readWorkerBootConfig, readWorkerRuntimeConfig, requiredEnv } from '../src/worker-config.ts'

/** As many queues as a pg pool has connections, each with a job that takes no data. */
const tenQueues = [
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

const entry = fileURLToPath(new URL('../src/worker.ts', import.meta.url))

/** Starts the worker's entry script with `env` and nothing else but PATH, and waits for its exit. */
async function startWith(env: Record<string, string>): Promise<{ code: number; stderr: string }> {
  try {
    await promisify(execFile)(process.execPath, [entry], {
      env: { PATH: process.env.PATH ?? '', ...env },
      timeout: 30_000,
    })
    return { code: 0, stderr: '' }
  } catch (error) {
    const { code, stderr } = error as { code: number; stderr: string }
    return { code, stderr }
  }
}

function spawnWorker(app: pg.Pool) {
  const child = spawn(process.execPath, [entry], {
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
  const output = { stdout: '', stderr: '' }
  child.stdout.on('data', (chunk) => {
    output.stdout += chunk
  })
  child.stderr.on('data', (chunk) => {
    output.stderr += chunk
  })
  return { child, output }
}

function startConfigWith(env: Record<string, string>) {
  const boot = readWorkerBootConfig(env)
  const runtime = readWorkerRuntimeConfig(env)
  requiredEnv(env, 'DATABASE_URL')
  return { ...boot, ...runtime }
}

describe('the worker at start', () => {
  test('refuses a malformed trace sample rate before the database, and accepts 1.0', () => {
    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
        GLITCHTIP_TRACES_SAMPLE_RATE: '1.5',
      }),
    ).toThrow('GLITCHTIP_TRACES_SAMPLE_RATE must be a number from 0 to 1')

    expect(() =>
      startConfigWith({
        STILLSTATS_ENVIRONMENT: 'production',
        RELEASE_CONTENT_ROOT: fixtureContentRoot,
        GLITCHTIP_TRACES_SAMPLE_RATE: '1.0',
      }),
    ).toThrow('DATABASE_URL is not set')
  })

  test('entry process reports an error with its environment and version as the release', async () => {
    const glitchTip = await startFakeGlitchTip()
    onTestFinished(() => glitchTip.close())

    const { code } = await startWith({
      STILLSTATS_ENVIRONMENT: 'staging',
      RELEASE_CONTENT_ROOT: fixtureContentRoot,
      GLITCHTIP_DSN: glitchTip.dsn,
    })

    expect(code).not.toBe(0)
    const [event] = glitchTip.events()
    expect(event?.exception?.values?.map(({ value }) => value)).toContain('DATABASE_URL is not set')
    expect({ environment: event?.environment, release: event?.release }).toEqual({
      environment: 'staging',
      release: '2026.11.9.1',
    })
  })

  test('entry process reports a post-init runtime config error to GlitchTip', async () => {
    const glitchTip = await startFakeGlitchTip()
    onTestFinished(() => glitchTip.close())

    const { code } = await startWith({
      STILLSTATS_ENVIRONMENT: 'production',
      RELEASE_CONTENT_ROOT: fixtureContentRoot,
      STRIPE_SECRET_KEY: 'not-a-stripe-key',
      GLITCHTIP_DSN: glitchTip.dsn,
    })

    expect(code).not.toBe(0)
    const [event] = glitchTip.events()
    expect(event?.exception?.values?.map(({ value }) => value)).toContain(
      'STRIPE_SECRET_KEY is not a secret key, sk_, or a restricted key, rk_',
    )
    expect({ environment: event?.environment, release: event?.release }).toEqual({
      environment: 'production',
      release: '2026.11.9.1',
    })
  })
})

describe('the worker at a stop', () => {
  test('finishes its running job and exits with code 0, however many stop signals arrive', async () => {
    const database = await migrationDatabase('worker_stop_signals')
    onTestFinished(() => database.drop())
    await database.migrateOn()

    await database.asAdmin((admin) =>
      database.asApp(async (app) => {
        const sender = await startJobRunner(app)
        const id = await sender.send('feedbackRetention', {})
        await sender.stop({ graceful: false })
        const state = async () =>
          (await app.query('select state from pgboss.job where id = $1', [id])).rows[0]?.state

        // The job deletes from this table, so it runs until the lock is released.
        const lock = await admin.connect()
        await lock.query('begin; lock table feedback_messages in access exclusive mode')

        const { child, output } = spawnWorker(app)
        const exited = once(child, 'exit')
        try {
          await expect
            .poll(() => output.stdout, { timeout: 15_000 })
            .toContain('Job worker started')
          await expect.poll(state, { timeout: 5_000 }).toBe('active')

          for (const signal of ['SIGTERM', 'SIGTERM', 'SIGINT'] as const) {
            child.kill(signal)
            await sleep(100)
          }
          await lock.query('rollback')

          const [code, signal] = await exited
          expect({ code, signal, stderr: output.stderr }).toEqual({
            code: 0,
            signal: null,
            stderr: '',
          })
          expect(await state()).toBe('completed')
        } finally {
          lock.release(true)
          child.kill('SIGKILL')
        }
      }),
    )
  }, 30_000)
})

describe('the worker with every job connection in use', () => {
  test('still lets pg-boss reach Postgres, which a stop needs to put the jobs back', async () => {
    const database = await migrationDatabase('worker_busy_connections')
    onTestFinished(() => database.drop())
    await database.migrateOn()

    await database.asAdmin((admin) =>
      database.asApp(async (app) => {
        const sender = await startJobRunner(app)
        for (const queue of tenQueues) await sender.send(queue, {})

        // Each job reads or writes one of these tables, so it holds its connection.
        const lock = await admin.connect()
        await lock.query('begin')
        const { rows } = await lock.query<{ tables: string }>(
          `select string_agg(format('%I.%I', schemaname, tablename), ', ') as tables
           from pg_tables where schemaname = 'public'`,
        )
        await lock.query(`lock table ${rows[0]?.tables} in access exclusive mode`)
        const waiting = async () =>
          (
            await admin.query(
              `select 1 from pg_stat_activity
               where datname = current_database() and wait_event_type = 'Lock'`,
            )
          ).rowCount

        const { child } = spawnWorker(app)
        try {
          await expect.poll(waiting, { timeout: 15_000 }).toBe(tenQueues.length)

          const id = await sender.send('proGrantEnd', {})
          const state = async () =>
            (await app.query('select state from pgboss.job where id = $1', [id])).rows[0]?.state
          await expect.poll(state, { timeout: 5_000 }).not.toBe('created')
        } finally {
          lock.release(true)
          child.kill('SIGKILL')
          await sender.stop({ graceful: false })
        }
      }),
    )
  }, 30_000)
})
