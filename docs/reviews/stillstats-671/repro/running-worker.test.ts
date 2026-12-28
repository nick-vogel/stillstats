// Limits: two instances of the real entry point with different release content, not two
// Docker images. Verify the actual running image set during a release and a rollback in Dokploy.
import { execFile, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { expect, vi } from 'vitest'
import {
  openWorkerDatabase,
  recordWorkerStart,
  workerStart,
} from '../../../../packages/database/src/index.ts'
import { databaseUrls, noJobs, test } from '../../../../packages/database/test/harness.ts'
import { deploymentOf } from '../../../../packages/releases/src/deployment.ts'

test('a stopped target cannot certify the previous worker that still fetches jobs', async ({
  pool,
}) => {
  const { app, migrator } = databaseUrls()
  const worker = await openWorkerDatabase(pool, { jobs: noJobs })
  const env = {
    PATH: process.env.PATH,
    STILLSTATS_ENVIRONMENT: 'production',
    DATABASE_URL: app,
    GOOGLE_CLIENT_ID: 'smoke',
    GOOGLE_CLIENT_SECRET: 'smoke',
    TOKEN_ENCRYPTION_KEYS: `1:${randomBytes(32).toString('base64')}`,
    DELETION_LOG_KEY: randomBytes(32).toString('base64'),
  }
  const previous = { ...env, RELEASE_CONTENT_ROOT: resolve('apps/web/test/fixtures') }
  const target = deploymentOf(env).version
  if (!target || target === deploymentOf(previous).version)
    throw new Error('Need distinct versions')
  const children = new Set<ReturnType<typeof spawn>>()
  async function start(settings: typeof env) {
    const child = spawn(process.execPath, ['apps/worker/src/worker.ts'], {
      env: settings,
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    children.add(child)
    const version = deploymentOf(settings).version
    await vi.waitFor(
      async () => {
        const rows = await worker.asSystem((scope) => scope.sql.select().from(workerStart))
        expect(rows).toMatchObject([{ version }])
      },
      { timeout: 15_000 },
    )
    return child
  }
  async function stop(child: ReturnType<typeof spawn>) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      child.kill('SIGKILL')
      await exited
    }
    children.delete(child)
  }
  try {
    const old = await start(previous)
    const since = new Date().toISOString()
    const next = await start(env)
    await stop(next)
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['apps/worker/test/smoke-run.ts'],
      {
        env: { ...env, SMOKE_TIMEOUT_MS: '15000' },
      },
    )
    console.log(deploymentOf(previous).version, stdout.trim().split('\n').at(-1))
    const check = spawnSync(
      'pnpm',
      [
        '--silent',
        '--filter',
        '@creator-analytics/database',
        'worker-start-check',
        '--version',
        target,
        '--since',
        since,
        '--timeout-seconds',
        '0',
      ],
      {
        env: { PATH: env.PATH, MIGRATION_DATABASE_URL: migrator },
        encoding: 'utf8',
        timeout: 15_000,
      },
    )
    expect(old.exitCode).toBeNull()
    expect(old.signalCode).toBeNull()
    expect(check.status, check.stdout + check.stderr).toBe(1)
    expect(check.stderr).toContain('::error::')
  } finally {
    await Promise.all([...children].map(stop))
  }
})

test('a delayed earlier start cannot replace the newer start', async ({ pool }) => {
  const worker = await openWorkerDatabase(pool, { jobs: noJobs })
  const newer = await worker.asSystem(async (earlier) => {
    const at = await worker.asSystem(async (later) => {
      expect(later.now.getTime()).toBeGreaterThan(earlier.now.getTime())
      await recordWorkerStart(later, '2026.12.26')
      return later.now
    })
    await recordWorkerStart(earlier, '2026.12.27')
    return at
  })
  const rows = await worker.asSystem((scope) => scope.sql.select().from(workerStart))
  expect(rows).toMatchObject([{ version: '2026.12.26', startedAt: newer }])
})
