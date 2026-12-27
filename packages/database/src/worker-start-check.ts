import type { Pool } from 'pg'

export interface WorkerStart {
  version: string
  startedAt: Date
}

export interface WorkerStartCheck {
  /** The app version the workflow deployed. */
  version: string
  /** When the workflow began the deploy: a start before it is of an earlier deploy. */
  since: Date
  timeoutMs: number
  /** The worker's newest start, or undefined while none is recorded. */
  read: () => Promise<WorkerStart | undefined>
  clock: () => number
  pause: () => Promise<void>
}

const whatToDo =
  'Dokploy #5496 can leave the old container running: run the failed job again, which redeploys. If it fails again, redeploy the worker application in Dokploy by hand and read its log.'

/** The newest start as the migration role reads it, the one role a workflow connects as. */
export async function readWorkerStart(pool: Pool): Promise<WorkerStart | undefined> {
  const { rows } = await pool.query<WorkerStart>(
    'select version, started_at as "startedAt" from worker_start',
  )
  return rows[0]
}

/** Why `start` does not show that the deployed version started, or undefined when it does. */
function shortfallOf(start: WorkerStart | undefined, version: string, since: Date) {
  if (!start) return 'no worker has recorded a start'
  const at = start.startedAt.toISOString()
  if (start.version !== version) {
    return `the newest worker to start runs ${start.version} (it started at ${at})`
  }
  if (start.startedAt < since) {
    return `the newest worker to start runs ${version}, but it started at ${at}, before this deploy`
  }
  return undefined
}

/**
 * Waits until a worker of `version` has started since the deploy began, and gives that start. It
 * throws once `timeoutMs` is over, with a message for the workflow's log. A read that fails is
 * tried again, and the message holds only its code, since the log is public and the error's text
 * can name the database's host.
 */
export async function checkWorkerStart({
  version,
  since,
  timeoutMs,
  read,
  clock,
  pause,
}: WorkerStartCheck): Promise<WorkerStart> {
  const deadline = clock() + timeoutMs
  for (;;) {
    let shortfall: string | undefined
    try {
      const start = await read()
      shortfall = shortfallOf(start, version, since)
      if (start && !shortfall) return start
    } catch (error) {
      const code = (error as { code?: unknown }).code ?? 'no error code'
      shortfall = `the database could not be read (${code})`
    }
    if (clock() >= deadline) {
      throw new Error(
        `No worker of ${version} started after this deploy: ${shortfall}. ${whatToDo}`,
      )
    }
    await pause()
  }
}
