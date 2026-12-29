import type { TestProject } from 'vitest/node'
import { repositoryPathOf, runUsesPostgres } from './uses-postgres.ts'

/**
 * The suite's global setup (vitest.config.ts): Postgres and what comes with it (global-setup.ts), for
 * a run that needs it. A watch does, since a later rerun can hold any file. It is imported only then,
 * as its libraries take longer to load than most of the other tests take to run.
 */
export default async function setup(project: TestProject) {
  // Vitest records the run's files, after its filters and `--shard`, before it calls this.
  const files = project.vitest.state.getPaths().map(repositoryPathOf)
  if (!project.vitest.config.watch && !runUsesPostgres(files)) return
  const { default: startPostgres } = await import('./global-setup.ts')
  return startPostgres(project)
}
