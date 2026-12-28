const prefix = 'stillstats-worker/'

/**
 * What the job worker's pool sets so that a release and a rollback can see from Postgres which
 * worker runs (running-worker-check.ts): its version, in the name of each connection, and one
 * connection that stays open however long the worker is idle. A build that holds no release has no
 * version to name. The rollback workflow looks for this file in the version it goes back to.
 */
export function workerSession(version: string | null) {
  return { min: 1, ...(version !== null && { application_name: `${prefix}${version}` }) }
}

/** The version a connection names, or null for any other name, such as an older worker's. */
export function versionNamedIn(applicationName: string): string | null {
  const version = applicationName.startsWith(prefix) ? applicationName.slice(prefix.length) : ''
  // The version goes to a public log, and the name is whatever the connection sent.
  return /^[\d.]+$/.test(version) ? version : null
}
