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

/**
 * Stops the worker: no new job starts, the running ones get `waitMs` to finish, and the pool closes,
 * after which nothing keeps the process alive. When the wait runs out, the process exits at once
 * instead. Each job still running is back in its queue by then, so its handler must not work on
 * beside the retry, and the pool would wait for the connection it holds. Postgres rolls back the
 * transaction the exit cuts off.
 */
export async function stopWorker(
  boss: Pick<PgBoss, 'stop'>,
  pool: Pick<pg.Pool, 'end'>,
  logger: Pick<Logger, 'warn'>,
  { waitMs = stopWaitMs, exit = process.exit }: { waitMs?: number; exit?(code: number): void } = {},
): Promise<void> {
  // stop() resolves the same way whether or not the jobs finished. This timer is set before
  // pg-boss's own of the same length, so it has always fired by the time that one ends the wait.
  let waitRanOut = false
  const wait = setTimeout(() => {
    waitRanOut = true
  }, waitMs)
  await boss.stop({ graceful: true, timeout: waitMs })
  clearTimeout(wait)
  if (waitRanOut) {
    logger.warn('Job worker stopped before every running job finished')
    exit(1)
    return
  }
  await pool.end()
}
