import type { Pool } from 'pg'
import { versionNamedIn } from './worker-session.ts'

/** One open connection of a job worker, by its process ID in Postgres. */
export interface WorkerConnection {
  pid: number
  /** The version its worker names, or null for a worker from before the name. */
  version: string | null
}

export interface RunningWorkerCheck {
  /** The version the workflow deployed. */
  version: string
  timeoutMs: number
  /**
   * How long one connection has to stay, so a worker that starts and dies again does not pass. 30
   * seconds unless given. 0 takes the first look that finds the version alone.
   */
  steadyMs?: number
  /** Every open connection of a worker. */
  read: () => Promise<WorkerConnection[]>
  clock: () => number
  pause: (ms: number) => Promise<void>
}

const lookEveryMs = 5_000

const whatToDo =
  'Dokploy #5496 can leave the old container running: run the failed job again, which redeploys. If it fails again, redeploy the worker application in Dokploy by hand and read its log.'

/**
 * The open connections of every worker on this database, as the migration role reads them: Postgres
 * shows any role another's name and process ID, and hides its queries. A worker logs in as a member
 * of `app_worker`, and so is the migration role, which made that role.
 */
export async function readWorkerConnections(pool: Pool): Promise<WorkerConnection[]> {
  const { rows } = await pool.query<{ pid: number; name: string }>(`
    select a.pid, a.application_name as name
    from pg_stat_activity a
    join pg_auth_members m on m.member = a.usesysid
    where m.roleid = 'app_worker'::regrole
      and a.datname = current_database()
      and a.usename <> current_user`)
  return rows.map(({ pid, name }) => ({ pid, version: versionNamedIn(name) }))
}

const workerOf = (version: string | null) =>
  version === null ? 'a worker that names no version' : `a worker of ${version}`

/**
 * Waits until every connected worker is of `version` and one connection of it has stayed for
 * `steadyMs`. It throws once `timeoutMs` is over, with a message for the workflow's log. A look that
 * fails is tried again, and the message holds only its code, since the log is public and the
 * error's text can name the database's host.
 */
export async function checkRunningWorker({
  version,
  timeoutMs,
  steadyMs = 30_000,
  read,
  clock,
  pause,
}: RunningWorkerCheck): Promise<void> {
  const deadline = clock() + timeoutMs
  let seenSince = new Map<number, number>()
  for (;;) {
    let shortfall: string | undefined
    let connections: WorkerConnection[] = []
    try {
      connections = await read()
      const other = connections.find((connection) => connection.version !== version)
      if (other) shortfall = `${workerOf(other.version)} is still connected`
      else if (connections.length === 0) {
        shortfall = `no worker of ${version} is connected`
      }
    } catch (error) {
      const code = (error as { code?: unknown }).code ?? 'no error code'
      shortfall = `the database could not be read (${code})`
    }
    const now = clock()
    const alone = shortfall ? [] : connections
    seenSince = new Map(alone.map(({ pid }) => [pid, seenSince.get(pid) ?? now]))
    const steady = [...seenSince.values()].some((since) => now - since >= steadyMs)
    if (steady && now <= deadline) return
    if (now >= deadline) {
      const reason =
        shortfall ?? `${workerOf(version)} did not stay connected for ${steadyMs / 1000} seconds`
      throw new Error(`The deployed worker is not the one that runs: ${reason}. ${whatToDo}`)
    }
    await pause(Math.min(lookEveryMs, deadline - now))
  }
}
