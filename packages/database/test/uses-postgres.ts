import { relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url))

// Which test files may use Postgres, through the database harness or the API's `startApi`: every
// file of the packages built on the database, and the one file in each other package that does. A run
// of none of them starts no Postgres (run-setup.ts). A suite file that is not here and uses it
// fails at once, and its error names this list (harness.ts).
const usesPostgres = [
  /^(?:apps\/(?:api|worker)|packages\/(?:database|retention-engine))\//,
  /^apps\/site\/test\/site\.test\.ts$/,
  /^apps\/web\/test\/web\.test\.ts$/,
  /^packages\/token-vault\/src\/token-vault\.test\.ts$/,
  /^packages\/youtube-gateway\/src\/cache-sweep\.test\.ts$/,
]

/** A file of the suite, as vitest.config.ts includes them. */
const suiteFile = /^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/

/** A file's path from the repository's root, as the list writes it. */
export const repositoryPathOf = (path: string) =>
  relative(repositoryRoot, path).split(sep).join('/')

/**
 * Whether a run of these files, given from the repository's root, needs Postgres. It does unless each
 * is a suite file known not to use it, so a file from elsewhere, such as a review's repro, gets one.
 */
export const runUsesPostgres = (files: readonly string[]) =>
  files.length === 0 ||
  files.some((file) => !suiteFile.test(file) || usesPostgres.some((path) => path.test(file)))
