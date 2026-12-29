import { createRequire } from 'node:module'
import { setTimeout as sleep } from 'node:timers/promises'
import { describe, expect, onTestFinished, test, vi } from 'vitest'
import { stopWorker } from '../../../../apps/worker/src/stop.ts'
import { startJobRunner } from '../../../../packages/database/src/index.ts'
import { databaseUrls } from '../../../../packages/database/test/harness.ts'
import { createLogger } from '../../../../packages/reporter/src/index.ts'

const requireFromWorker = createRequire(
  new URL('../../../../apps/worker/package.json', import.meta.url),
)
const pg = requireFromWorker('pg') as typeof import('pg')

describe('finding 2: in-flight fetch landing a job between unfinished check and failWip skips exit(1) and hangs pool.end()', () => {
  test('stopWorker warns and exits with code 1 instead of blocking in pool.end() beside the retry', async () => {
    const pool = new pg.Pool({ connectionString: databaseUrls().app })
    const reader = new pg.Pool({ connectionString: databaseUrls().app })
    const queue = 'feedbackRetention'

    const fetchStarted = Promise.withResolvers<void>()
    const releaseFetch = Promise.withResolvers<void>()
    const superviseStarted = Promise.withResolvers<void>()
    const releaseSupervise = Promise.withResolvers<void>()
    const handlerStarted = Promise.withResolvers<void>()
    const releaseHandler = Promise.withResolvers<void>()
    let fetchIntercepted = false
    let superviseIntercepted = false

    const boss = await startJobRunner(pool, { supervise: true, schedule: true })
    const id = await boss.send(queue, {})

    const origQuery = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>
    vi.spyOn(pool, 'query').mockImplementation(async (...args: unknown[]) => {
      const sql = String(args[0] ?? '')
      if (
        !fetchIntercepted &&
        sql.includes('FOR UPDATE OF j SKIP LOCKED') &&
        sql.includes("state = 'active'")
      ) {
        fetchIntercepted = true
        fetchStarted.resolve()
        await releaseFetch.promise
      }
      if (!superviseIntercepted && sql.includes('monitor_on')) {
        superviseIntercepted = true
        superviseStarted.resolve()
        await releaseSupervise.promise
      }
      return origQuery(...args)
    })

    await boss.work(queue, async () => {
      const client = await pool.connect()
      handlerStarted.resolve()
      await releaseHandler.promise
      client.release()
    })

    onTestFinished(async () => {
      releaseFetch.resolve()
      releaseSupervise.resolve()
      releaseHandler.resolve()
      await boss.stop({ graceful: false }).catch(() => {})
      await reader.query('delete from pgboss.job where id = $1', [id]).catch(() => {})
      await reader.end()
      if (!pool.ended) await pool.end()
    })

    await fetchStarted.promise
    const supPromise = boss.supervise(queue)
    await superviseStarted.promise

    const lines: string[] = []
    const exits: number[] = []
    const logger = createLogger((_level, line) => lines.push(line))

    const origGetWip = boss.getWipData.bind(boss)
    let wipChecks = 0
    vi.spyOn(boss, 'getWipData').mockImplementation((...args) => {
      wipChecks += 1
      return origGetWip(...args)
    })

    const stopPromise = stopWorker(boss, pool, logger, {
      waitMs: 150,
      exit: (code) => exits.push(code),
    })

    // Wait until waitMs expires and stopWorker samples unfinished before boss.stop({ graceful: false }).
    await expect.poll(() => wipChecks, { timeout: 2_000 }).toBeGreaterThanOrEqual(2)
    // Release the in-flight fetch so the handler starts before failWip() runs.
    releaseFetch.resolve()
    await handlerStarted.promise
    // Let supervise finish so boss.stop() reaches failWip() and moves the job to retry.
    releaseSupervise.resolve()
    await supPromise.catch(() => {})

    await sleep(300)
    const state = (await reader.query('select state from pgboss.job where id = $1', [id])).rows[0]
      ?.state

    let settled = false
    void stopPromise.then(() => {
      settled = true
    })
    await sleep(150)
    const settledBeforeHandlerRelease = settled

    releaseHandler.resolve()
    await stopPromise

    expect(state).toBe('retry')
    expect(settledBeforeHandlerRelease).toBe(true)
    expect(exits).toEqual([1])
    expect(lines).toHaveLength(1)
  }, 15_000)
})
