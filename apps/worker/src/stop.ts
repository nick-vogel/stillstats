import type { Logger } from '@creator-analytics/reporter'
import type pg from 'pg'
import type { PgBoss } from 'pg-boss'

/**
 * How long a stop waits for the running jobs. Docker kills a container 10 seconds after the stop
 * signal unless its service sets a longer time, and pg-boss's own default waits 30. When this wait
 * ends first, pg-boss fails each job still running, so the job goes back to its queue and runs again
 * after the queue's retry delay. A job killed with the container would stay active until it expires,
 * 15 minutes after it started, and only then be retried. The 2 seconds left cover what pg-boss does
 * around the wait.
 */
export const stopWaitMs = 8_000

export function allPools(...pools: Pick<pg.Pool, 'end'>[]): Pick<pg.Pool, 'end'> {
  return {
    async end() {
      const results = await Promise.allSettled(pools.map((pool) => pool.end()))
      const failed = results.find((result) => result.status === 'rejected')
      if (failed) throw failed.reason
    },
  }
}

/**
 * Stops the worker: no new job starts, the running ones get `waitMs` to finish, and the pool closes,
 * after which nothing keeps the process alive. When the wait runs out, the process exits at once
 * instead. Each job still running is back in its queue by then, so its handler must not work on
 * beside the retry, and the pool would wait for the connection it holds. Postgres rolls back the
 * transaction the exit cuts off.
 */
export async function stopWorker(
  boss: Pick<PgBoss, 'getWipData' | 'offWork' | 'stop'>,
  pool: Pick<pg.Pool, 'end'>,
  logger: Pick<Logger, 'warn'>,
  { waitMs = stopWaitMs, exit = process.exit }: { waitMs?: number; exit?(code: number): void } = {},
): Promise<void> {
  const queues = new Set(boss.getWipData().map(({ name }) => name))
  const drained = Promise.allSettled([...queues].map((name) => boss.offWork(name, { wait: true })))
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      drained,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, waitMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
  const unfinished = boss.getWipData().some(({ count }) => count > 0)
  await boss.stop({ graceful: false })
  if (unfinished) {
    logger.warn('Job worker stopped before every running job finished')
    exit(1)
    return
  }
  await pool.end()
}
