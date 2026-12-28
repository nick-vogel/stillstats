import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import pg from 'pg'
import { checkRunningWorker, readWorkerConnections } from './running-worker-check.ts'

/**
 * The release and rollback workflows' check that the worker they deployed runs, and no other. It
 * connects as the migration role, waits up to 5 minutes, and exits 1 with the reason on stderr, as
 * an error on the run's page.
 */
const { values } = parseArgs({
  options: {
    version: { type: 'string' },
    'timeout-seconds': { type: 'string', default: '300' },
  },
})
const { version } = values
const timeoutMs = Number(values['timeout-seconds']) * 1000
if (!version || Number.isNaN(timeoutMs)) {
  console.error('Usage: running-worker-check --version <version>')
  process.exit(1)
}
const url = process.env.MIGRATION_DATABASE_URL
if (!url) {
  console.error('MIGRATION_DATABASE_URL is not set')
  process.exit(1)
}

const pool = new pg.Pool({
  connectionString: url,
  max: 1,
  connectionTimeoutMillis: 10_000,
  // A connection that went silent would hold one look past the whole wait.
  query_timeout: 10_000,
})
// An idle connection the server drops emits here, and unheard it would end the process. The next
// look opens a new one.
pool.on('error', () => {})
try {
  await checkRunningWorker({
    version,
    timeoutMs,
    read: () => readWorkerConnections(pool),
    clock: () => performance.now(),
    pause: (ms) => sleep(ms),
  })
  console.log(`The worker runs ${version}, and no other worker is connected.`)
} catch (error) {
  console.error(`::error::${(error as Error).message}`)
  process.exitCode = 1
} finally {
  await pool.end()
}
