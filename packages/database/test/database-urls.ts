export interface DatabaseUrls {
  /** A superuser, for setup and for the superuser refusal test only. */
  admin: string
  /** The migration role, which owns every table, for setup and the table owner refusal test. */
  migrator: string
  /** The non-owner login role the harness `test` runs as, a member of app_web and app_worker. */
  app: string
  /** A login role with BYPASSRLS, for the BYPASSRLS refusal test. */
  bypass: string
}

export interface StaticRoots {
  /** Read-only stand-in for apps/web/dist, created once in globalSetup and removed on teardown. */
  webRoot: string
  /** Read-only stand-in for apps/site/dist, created once in globalSetup and removed on teardown. */
  siteRoot: string
}

declare module 'vitest' {
  interface ProvidedContext {
    /** One worker's database per entry, the worker with VITEST_POOL_ID n at index n - 1. */
    workerDatabaseUrls: DatabaseUrls[]
    /** Shared read-only static stand-in roots for startApi tests. */
    staticRoots: StaticRoots
  }
}
