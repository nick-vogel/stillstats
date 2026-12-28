// Limits: these show what the workers' connections tell a release and a rollback. That a real
// worker names its connections is in CI's run of the images, and that Dokploy stops the old
// container shows only in a real release.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import pg from 'pg'
import { describe, expect, onTestFinished, test, vi } from 'vitest'
import {
  checkRunningWorker,
  readWorkerConnections,
  type WorkerConnection,
} from '../src/running-worker-check.ts'
import { versionNamedIn, workerSession } from '../src/worker-session.ts'
import { databaseUrls } from './harness.ts'

const next = { pid: 20, version: '2026.12.27' }
const old = { pid: 10, version: '2026.12.26' }
const unnamed = { pid: 11, version: null }

type Answer = WorkerConnection[] | Error

/**
 * Runs the check over `answers`, one for each look and the last one from then on, for 1 minute at
 * most. A look takes `lookMs`.
 */
async function checkOver(
  answers: Answer[],
  { version = '2026.12.27' as string | null, lookMs = 0 } = {},
) {
  let now = 0
  let looks = 0
  const result = await checkRunningWorker({
    version,
    timeoutMs: 60_000,
    read: async () => {
      const answer = answers[Math.min(looks, answers.length - 1)] ?? []
      looks += 1
      now += lookMs
      if (answer instanceof Error) throw answer
      return answer
    },
    clock: () => now,
    pause: async (ms) => {
      now += ms
    },
  }).then(
    () => 'passed',
    (error: Error) => error.message,
  )
  return { result, now }
}

const unreachable = Object.assign(new Error('getaddrinfo ENOTFOUND db.example.com'), {
  code: 'ENOTFOUND',
})

describe('the check of the worker a workflow deployed', () => {
  test('passes once the same connection of the version stayed alone for 30 seconds', async () => {
    expect(await checkOver([[next]])).toEqual({ result: 'passed', now: 30_000 })
  })

  test('waits for the old worker to go, and for a database that does not answer', async () => {
    const { result, now } = await checkOver([[old], [old, next], unreachable, [], [next]])

    expect(result).toBe('passed')
    expect(now).toBe(50_000)
  })

  test('passes while the version opens and closes other connections of its own', async () => {
    const { result } = await checkOver([
      [next, { ...next, pid: 21 }],
      [next],
      [next, { ...next, pid: 22 }],
    ])

    expect(result).toBe('passed')
  })

  test.for([
    ['an old worker stays beside the new one', [[old, next]], /2026\.12\.26 is still connected/],
    ['the new worker died and the old one stays', [[old, next], [old]], /2026\.12\.26 is still/],
    [
      'a worker from before the name stays beside it',
      [[unnamed, next]],
      /names no version is still connected/,
    ],
    ['no worker is connected', [[]], /no worker of 2026\.12\.27 is connected/],
  ] as const)('fails when %s, after the full wait', async ([, answers, says]) => {
    const { result, now } = await checkOver(answers.map((answer) => [...answer]))

    expect(result).toMatch(says)
    expect(now).toBe(60_000)
  })

  test('fails when the new worker starts and dies again and again', async () => {
    const { result } = await checkOver(
      Array.from({ length: 20 }, (_, look) => [{ ...next, pid: 100 + Math.floor(look / 3) }]),
    )

    expect(result).toMatch(/did not stay connected/)
  })

  test("fails when the database never answers, with the error's code and not its text", async () => {
    const { result } = await checkOver([unreachable])

    expect(result).toContain('ENOTFOUND')
    expect(result).not.toContain('db.example.com')
  })

  test('takes no answer that comes after the wait is over', async () => {
    // The version is alone from 30 s on, and the look that would pass it answers at 62 s.
    const { result, now } = await checkOver([[old], [old], [old], [old], [next]], { lookMs: 2_000 })

    expect(result).not.toBe('passed')
    expect(now).toBe(62_000)
  })

  test('after a rollback to a version from before the name, wants the newer worker gone', async () => {
    expect((await checkOver([[next, unnamed], [unnamed]], { version: null })).result).toBe('passed')
    expect((await checkOver([[next, unnamed]], { version: null })).result).toMatch(
      /2026\.12\.27 is still connected/,
    )
    expect((await checkOver([[]], { version: null })).result).toMatch(/no worker/)
  })
})

describe("a worker's name on its connections", () => {
  test('gives its version back whole, within the 63 bytes Postgres keeps', () => {
    const { application_name: name = '' } = workerSession('2026.12.31.999')

    expect(Buffer.byteLength(name)).toBeLessThanOrEqual(63)
    expect(versionNamedIn(name)).toBe('2026.12.31.999')
  })

  test('is left out by a build that holds no release', () => {
    expect(workerSession(null)).not.toHaveProperty('application_name')
  })

  test.for(['', 'psql', 'stillstats-worker/', 'stillstats-worker/db.example.com'])(
    'is none in "%s"',
    (name) => {
      expect(versionNamedIn(name)).toBeNull()
    },
  )
})

/** Opens one connection, and closes it when the test ends. */
async function connect(connectionString: string, session: pg.PoolConfig = {}) {
  const pool = new pg.Pool({ connectionString, ...session })
  onTestFinished(() => pool.end())
  // The server ends the connection of the test that kills one.
  pool.on('error', () => {})
  const { rows } = await pool.query<{ pid: number }>('select pg_backend_pid() as pid')
  return { pool, pid: rows[0]?.pid as number }
}

const elsewhere = (url: string) => Object.assign(new URL(url), { pathname: '/postgres' }).toString()

describe("the workers' connections, as the migration role reads them", () => {
  test("holds each worker's own, and no other role's or database's", async () => {
    const { app, admin, bypass, migrator } = databaseUrls()
    const named = await connect(app, workerSession('2026.12.27'))
    const older = await connect(app)
    await connect(admin)
    await connect(bypass)
    await connect(elsewhere(app), workerSession('2026.12.26'))
    await connect(migrator)
    const { pool } = await connect(migrator)

    const connections = await readWorkerConnections(pool)

    expect(connections.toSorted((a, b) => a.pid - b.pid)).toEqual(
      [
        { pid: named.pid, version: '2026.12.27' },
        { pid: older.pid, version: null },
      ].toSorted((a, b) => a.pid - b.pid),
    )
  })

  test('keeps one of an idle worker, and loses it when the worker is gone', async () => {
    const { app, migrator } = databaseUrls()
    const worker = await connect(app, { ...workerSession('2026.12.27'), idleTimeoutMillis: 20 })
    const { pool } = await connect(migrator)
    await new Promise((resolve) => setTimeout(resolve, 200))

    expect(await readWorkerConnections(pool)).toEqual([{ pid: worker.pid, version: '2026.12.27' }])

    const { pool: admin } = await connect(databaseUrls().admin)
    await admin.query('select pg_terminate_backend($1)', [worker.pid])
    await vi.waitFor(async () => expect(await readWorkerConnections(pool)).toEqual([]))
  })
})

const cli = fileURLToPath(new URL('../src/running-worker-check-cli.ts', import.meta.url))

async function runCheck(args: readonly string[]) {
  const env = {
    PATH: process.env.PATH ?? '',
    MIGRATION_DATABASE_URL: databaseUrls().migrator,
  }
  return promisify(execFile)(process.execPath, [cli, ...args], { env }).then(
    ({ stdout, stderr }) => ({ code: 0, stdout, stderr }),
    ({ code, stdout, stderr }) => ({ code, stdout, stderr }),
  )
}

describe('the check command, as the migration role', () => {
  test("fails with an error on the run's page while an old worker is connected", async () => {
    await connect(databaseUrls().app, workerSession('2026.12.26'))

    expect(await runCheck(['--version', '2026.12.27', '--timeout-seconds', '0'])).toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/^::error::.*2026\.12\.26 is still connected/),
    })
  })

  test.for([
    ['no version', []],
    ['a version and --unnamed together', ['--version', '2026.12.27', '--unnamed']],
    ['a wait that is none', ['--version', '2026.12.27', '--timeout-seconds', 'long']],
  ] as const)('exits 1 with its usage on %s', async ([, args]) => {
    expect(await runCheck(args)).toMatchObject({
      code: 1,
      stdout: '',
      stderr: expect.stringContaining('Usage: running-worker-check'),
    })
  })
})

// A rollback tells by this file whether a version's worker names itself, so a rename would leave
// every later version to a check by hand.
test('the file the rollback workflow looks for in a version is the one that names the worker', () => {
  const root = new URL('../../../', import.meta.url)
  const workflow = readFileSync(new URL('.github/workflows/rollback.yml', root), 'utf8')
  const [, path = 'none'] = workflow.match(/cat-file -e "\$1:([^"]+)"/) ?? []

  expect(path).toBe('packages/database/src/worker-session.ts')
  expect(existsSync(new URL(path, root))).toBe(true)
})
