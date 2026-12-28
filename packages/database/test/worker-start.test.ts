// Limits: these tests show what a recorded start tells the release and the rollback. That a real
// worker records one is in CI's smoke run of the images, and that Dokploy starts the new container
// shows only in a real release.
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import pg from 'pg'
import { describe, expect, onTestFinished, test as plainTest } from 'vitest'
import type { JobQueue } from '../src/jobs.ts'
import { openWorkerDatabase } from '../src/open.ts'
import { workerStart } from '../src/schema.ts'
import type { Scoped, ScopeKind } from '../src/scopes.ts'
import { recordWorkerStart } from '../src/worker-start.ts'
import { checkWorkerStart, type WorkerStart } from '../src/worker-start-check.ts'
import { databaseUrls, test } from './harness.ts'
import { seedChannel } from './seed.ts'

const deployedAt = new Date('2026-12-27T12:00:00.000Z')
const minutesAfter = (minutes: number) => new Date(deployedAt.getTime() + minutes * 60_000)

const readStarts = (scope: Scoped<ScopeKind>) =>
  scope.sql
    .select({ version: workerStart.version, startedAt: workerStart.startedAt })
    .from(workerStart)

describe("the worker's recorded start", () => {
  test('is the newest one only, whatever version it runs', async ({ worker, clock }) => {
    clock.set(minutesAfter(1))
    await worker.asSystem((scope) => recordWorkerStart(scope, '2026.12.27'))
    clock.set(minutesAfter(2))
    await worker.asSystem((scope) => recordWorkerStart(scope, '2026.12.26'))

    expect(await worker.asSystem(readStarts)).toEqual([
      { version: '2026.12.26', startedAt: minutesAfter(2) },
    ])
  })

  test('is read by the system scope alone, and written by no other scope', async ({
    web,
    worker,
  }) => {
    const channelId = await seedChannel(web, worker, 'worker-start-user')
    await worker.asSystem((scope) => recordWorkerStart(scope, '2026.12.27'))
    const others = [
      (work: (scope: Scoped<ScopeKind>) => Promise<unknown>) =>
        web.asUser('worker-start-user', work),
      (work: (scope: Scoped<ScopeKind>) => Promise<unknown>) =>
        web.asAdmin('worker-start-user', work),
      (work: (scope: Scoped<ScopeKind>) => Promise<unknown>) => web.asAnonymous(work),
      (work: (scope: Scoped<ScopeKind>) => Promise<unknown>) => worker.forChannel(channelId, work),
    ]

    for (const inScope of others) {
      expect(await inScope(readStarts)).toEqual([])
      await expect(
        inScope((scope) => recordWorkerStart(scope as Scoped<'system'>, '2026.12.26')),
      ).rejects.toMatchObject({
        cause: { message: expect.stringContaining('row-level security policy') },
      })
    }

    expect(await worker.asSystem(readStarts)).toMatchObject([{ version: '2026.12.27' }])
  })
})

/** Runs the check over `answers`, one for each read, 10 seconds apart, for 1 minute at most. */
async function checkOver(answers: (WorkerStart | undefined | Error)[]) {
  let now = 0
  let reads = 0
  const result = await checkWorkerStart({
    version: '2026.12.27',
    since: deployedAt,
    timeoutMs: 60_000,
    read: async () => {
      const answer = answers[Math.min(reads, answers.length - 1)]
      reads += 1
      if (answer instanceof Error) throw answer
      return answer
    },
    clock: () => now,
    pause: async () => {
      now += 10_000
    },
  }).catch((error: Error) => error)
  return { result, reads }
}

describe('the check of the worker a workflow deployed', () => {
  const deployed = { version: '2026.12.27', startedAt: minutesAfter(1) }
  const old = { version: '2026.12.26', startedAt: minutesAfter(-600) }

  plainTest(
    'passes once the version starts, however long the old worker or no answer came first',
    async () => {
      const { result, reads } = await checkOver([
        undefined,
        old,
        Object.assign(new Error('no route'), { code: 'ECONNREFUSED' }),
        deployed,
      ])

      expect(result).toEqual(deployed)
      expect(reads).toBe(4)
    },
  )

  plainTest.for([
    ['an old worker is still the newest to start', old, /2026\.12\.26/],
    ['no worker ever recorded a start', undefined, /no worker/i],
    [
      'the version started before this deploy only',
      { version: '2026.12.27', startedAt: minutesAfter(-1) },
      /before this deploy/,
    ],
    [
      'an old worker starts again after the deploy',
      { version: '2026.12.26', startedAt: minutesAfter(1) },
      /2026\.12\.26/,
    ],
  ] as const)('fails when %s, after the full wait', async ([, answer, says]) => {
    const { result, reads } = await checkOver([answer])

    expect(result).toBeInstanceOf(Error)
    expect((result as Error).message).toMatch(says)
    expect(reads).toBe(7)
  })

  plainTest(
    "fails when the database never answers, with the error's code and not its text",
    async () => {
      const { result } = await checkOver([
        Object.assign(new Error('getaddrinfo ENOTFOUND db.example.com'), { code: 'ENOTFOUND' }),
      ])

      expect(result).toBeInstanceOf(Error)
      expect((result as Error).message).toContain('ENOTFOUND')
      expect((result as Error).message).not.toContain('db.example.com')
    },
  )
})

const cli = fileURLToPath(new URL('../src/worker-start-check-cli.ts', import.meta.url))

async function runCheck(args: string[], url: string | undefined = databaseUrls().migrator) {
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [cli, ...args], {
      env: { PATH: process.env.PATH ?? '', ...(url && { MIGRATION_DATABASE_URL: url }) },
    })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string }
    return { code, stdout, stderr }
  }
}

const noJobs: JobQueue = {
  send: () => Promise.reject(new Error('No job queue in these tests')),
  count: () => Promise.reject(new Error('No job queue in these tests')),
}

/** Commits a start as the worker's login role does, and deletes it when the test ends. */
async function commitStart(version: string, startedAt: Date) {
  const pool = new pg.Pool({ connectionString: databaseUrls().app })
  onTestFinished(async () => {
    await pool.end()
    const admin = new pg.Pool({ connectionString: databaseUrls().admin })
    await admin.query('delete from worker_start')
    await admin.end()
  })
  const worker = await openWorkerDatabase(pool, { jobs: noJobs, clock: () => startedAt })
  await worker.asSystem((scope) => recordWorkerStart(scope, version))
}

describe('the check command, as the migration role', () => {
  const since = deployedAt.toISOString()

  plainTest('passes on the start of the version it asks for, and fails on another', async () => {
    await commitStart('2026.12.27', minutesAfter(1))

    const [asked, other] = await Promise.all([
      runCheck(['--version', '2026.12.27', '--since', since, '--timeout-seconds', '0']),
      runCheck(['--version', '2026.12.28', '--since', since, '--timeout-seconds', '0']),
    ])

    expect(asked).toMatchObject({ code: 0, stdout: expect.stringContaining('2026.12.27') })
    expect(other).toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/^::error::.*2026\.12\.28/),
    })
  })

  plainTest.for([
    ['no version', ['--since', '2026-12-27T12:00:00Z']],
    ['no time', ['--version', '2026.12.27']],
    ['a time that is none', ['--version', '2026.12.27', '--since', 'yesterday']],
    [
      'a wait that is none',
      ['--version', '2026.12.27', '--since', '2026-12-27T12:00:00Z', '--timeout-seconds', 'long'],
    ],
  ] as const)('exits 1 with its usage on %s', async ([, args]) => {
    expect(await runCheck([...args])).toMatchObject({
      code: 1,
      stdout: '',
      stderr: expect.stringContaining('Usage: worker-start-check'),
    })
  })
})
