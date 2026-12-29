// Limits: this runs pg-boss and a real job in the test's process, with a wait cut to 1 second. The
// container's stop signal, tini and Docker's own limit are outside it.
import { setTimeout as sleep } from 'node:timers/promises'
import { startJobRunner } from '@creator-analytics/database'
import { databaseUrls } from '@creator-analytics/database/testing'
import { createLogger } from '@creator-analytics/reporter'
import pg from 'pg'
import { describe, expect, onTestFinished, test, vi } from 'vitest'
import { allPools, stopWaitMs, stopWorker } from '../src/stop.ts'

const queue = 'feedbackRetention'
const dockerStopMs = 10_000

/**
 * A runner of its own whose first fetch waits for `land`. The job it brings in then holds a
 * connection until `finish` is called, as a handler's transaction does. The stop closes the runner's
 * pool, so another one reads the job.
 */
async function fetchingJob() {
  const pool = new pg.Pool({ connectionString: databaseUrls().app })
  const reader = new pg.Pool({ connectionString: databaseUrls().app })
  const boss = await startJobRunner(pool)
  const id = await boss.send(queue, {})
  let finish = () => {}
  const finished = new Promise<void>((resolve) => {
    finish = resolve
  })
  const started = Promise.withResolvers<void>()
  const landed = Promise.withResolvers<void>()
  const fetching = Promise.withResolvers<void>()
  const query = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>
  const held = vi.spyOn(pool, 'query').mockImplementation(async (...args: unknown[]) => {
    if (String(args[0]).includes('FOR UPDATE OF j SKIP LOCKED')) {
      fetching.resolve()
      await landed.promise
    }
    return query(...args)
  })
  await boss.work(queue, async () => {
    const client = await pool.connect()
    started.resolve()
    await finished
    client.release()
  })
  onTestFinished(async () => {
    landed.resolve()
    finish()
    await boss.stop({ graceful: false })
    await reader.query('delete from pgboss.job where id = $1', [id])
    await reader.end()
    if (!pool.ended) await pool.end()
  })
  await fetching.promise
  const state = async () =>
    (await reader.query('select state from pgboss.job where id = $1', [id])).rows[0]?.state
  const land = () => {
    held.mockRestore()
    landed.resolve()
  }
  return { boss, pool, land, started: started.promise, finish, state }
}

async function runningJob() {
  const job = await fetchingJob()
  job.land()
  await job.started
  return job
}

/** Stops the worker with a 1 second wait, and records its log lines and the code it exits with. */
async function stopped({ boss, pool }: Awaited<ReturnType<typeof runningJob>>) {
  const lines: string[] = []
  const exits: number[] = []
  const logger = createLogger((_level, line) => lines.push(line))
  await stopWorker(boss, pool, logger, { waitMs: 1_000, exit: (code) => exits.push(code) })
  return { lines, exits }
}

describe('a stop of the worker', () => {
  test('waits for the running job, then closes the pool and lets the process end by itself', async () => {
    const job = await runningJob()
    const stop = stopped(job)
    await sleep(200)
    expect(await job.state()).toBe('active')
    job.finish()

    expect(await stop).toEqual({ lines: [], exits: [] })
    expect(await job.state()).toBe('completed')
    expect(job.pool.ended).toBe(true)
  })

  test('puts a job that outlasts the wait back in its queue, then exits', async () => {
    const job = await runningJob()

    const { lines, exits } = await stopped(job)

    expect(await job.state()).toBe('retry')
    expect(exits).toEqual([1])
    expect(lines).toHaveLength(1)
  })

  test('counts a job that finished within the wait as finished, however long pg-boss then takes', async () => {
    const job = await runningJob()
    const query = job.pool.query.bind(job.pool) as (...args: unknown[]) => Promise<unknown>
    let slowed = 0
    vi.spyOn(job.pool, 'query').mockImplementation(async (...args: unknown[]) => {
      if (String(args[0]).includes('.instance SET stopped_on')) {
        slowed += 1
        await sleep(800)
      }
      return query(...args)
    })
    const stop = stopped(job)
    await sleep(500)
    job.finish()

    expect(await stop).toEqual({ lines: [], exits: [] })
    expect(slowed).toBe(1)
    expect(await job.state()).toBe('completed')
    expect(job.pool.ended).toBe(true)
  })

  test('puts the running job back in its queue when the wait for it fails', async () => {
    const job = await runningJob()
    vi.spyOn(job.boss, 'offWork').mockRejectedValue(new Error('no wait'))

    const { lines, exits } = await stopped(job)

    expect(await job.state()).toBe('retry')
    expect(exits).toEqual([1])
    expect(lines).toHaveLength(1)
  })

  test('closes every other pool when one fails to close, then rejects with its error', async () => {
    const broken = { end: () => Promise.reject(new Error('no close')) }
    let closed = false
    const slow = {
      end: async () => {
        await sleep(50)
        closed = true
      },
    }

    await expect(allPools(broken, slow).end()).rejects.toThrow('no close')
    expect(closed).toBe(true)
  })

  test('exits when a fetch it waited for brings in a job after the wait, and puts that job back', async () => {
    const job = await fetchingJob()
    const stop = job.boss.stop.bind(job.boss)
    vi.spyOn(job.boss, 'stop').mockImplementation(async (options) => {
      job.land()
      await job.started
      await stop(options)
    })
    const result = stopped(job)
    await expect.poll(job.state, { timeout: 3_000 }).toBe('retry')
    job.finish()

    const { lines, exits } = await result
    expect(exits).toEqual([1])
    expect(lines).toHaveLength(1)
    expect(job.pool.ended).toBe(false)
  })

  test("ends its wait before Docker's default limit", () => {
    expect(stopWaitMs).toBeLessThan(dockerStopMs)
  })
})
