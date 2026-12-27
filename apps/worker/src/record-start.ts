import { recordWorkerStart, type WorkerDatabase } from '@creator-analytics/database'
import type { Reporter } from '@creator-analytics/reporter'

/**
 * Records the version this worker runs, which a release and a rollback wait for. A failed write is
 * reported and the jobs run on: the workflow that waits then fails and says so. A build that holds
 * no release has no version to record.
 */
export async function recordStart(
  worker: WorkerDatabase,
  version: string | null,
  reporter: Reporter,
): Promise<void> {
  if (version === null) return
  try {
    await worker.asSystem((scope) => recordWorkerStart(scope, version))
  } catch (error) {
    reporter.report({ message: 'The worker could not record its start', error })
  }
}
