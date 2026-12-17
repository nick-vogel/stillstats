import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import pg from 'pg'
import type { TestProject } from 'vitest/node'
import { jobSchema } from '../src/jobs.ts'
import { forceRowLevelSecurity, migrate } from '../src/migrate.ts'
import * as schema from '../src/schema.ts'
import type { DatabaseUrls } from './database-urls.ts'
import * as fixtures from './fixtures.ts'

const database = 'creator_analytics_test'
const workerDatabasePrefix = `${database}_worker_`
const roles = ['app_test', 'bypass_test', 'app_web', 'app_worker', 'app_claim', 'app_migrator']

function urlFor(adminUrl: string, role?: string, name = database): string {
  const url = new URL(adminUrl)
  url.pathname = `/${name}`
  if (role) {
    url.username = role
    url.password = role
  }
  return url.toString()
}

async function withPool(url: string, work: (pool: pg.Pool) => Promise<void>): Promise<void> {
  const pool = new pg.Pool({ connectionString: url })
  try {
    await work(pool)
  } finally {
    await pool.end()
  }
}

/**
 * pg-boss reads its clock through `job_now()`, Postgres's `now()` as installed: a job's throttle
 * slot and its creation time come from it, whatever start time the job carries. A test moves the
 * scope's clock, which Postgres's never follows, so here `job_now()` reads the scope's `app.now`
 * when one is set and Postgres's `now()` otherwise (stillstats#540). Production keeps pg-boss's own
 * body, since its scope clock is the system clock. Same signature, LANGUAGE and volatility as
 * pg-boss's, so CREATE OR REPLACE keeps the function's owner and every caller.
 */
async function readScopeClockInJobs(migrator: pg.Pool): Promise<void> {
  await migrator.query(`
    create or replace function ${jobSchema}.job_now()
    returns timestamp with time zone as
    $$
      select coalesce(
        nullif(pg_catalog.current_setting('app.now', true), '')::timestamptz,
        pg_catalog.now()
      );
    $$
    language sql stable`)
}

async function prepare(adminUrl: string, workers: number): Promise<DatabaseUrls[]> {
  await withPool(adminUrl, async (admin) => {
    const { rows } = await admin.query<{ datname: string }>(
      'select datname from pg_database where starts_with(datname, $1)',
      [workerDatabasePrefix],
    )
    for (const { datname } of rows) await admin.query(`drop database ${datname} with (force)`)
    await admin.query(`drop database if exists ${database} with (force)`)
    for (const role of roles) await admin.query(`drop role if exists ${role}`)
    await admin.query(`create role app_migrator login createrole password 'app_migrator'`)
    await admin.query(`create role app_test login password 'app_test'`)
    await admin.query(`create role bypass_test login bypassrls password 'bypass_test'`)
    await admin.query(`create database ${database} owner app_migrator`)
  })

  await withPool(urlFor(adminUrl, 'app_migrator'), async (migrator) => {
    await migrate(migrator)
    const statements = await generateMigration(
      generateDrizzleJson(schema),
      generateDrizzleJson({ ...schema, ...fixtures }),
    )
    for (const statement of statements) await migrator.query(statement)
    await forceRowLevelSecurity(migrator)
    await readScopeClockInJobs(migrator)
  })

  await withPool(urlFor(adminUrl), async (admin) => {
    await admin.query('grant app_web, app_worker to app_test')
  })

  // Each worker runs on a copy of its own, so a row one worker's test holds uncommitted never keeps
  // another worker's test waiting (stillstats#67). Nothing connects to the template, which a copy
  // requires.
  const names = Array.from({ length: workers }, (_, index) => `${workerDatabasePrefix}${index + 1}`)
  await withPool(adminUrl, async (admin) => {
    for (const name of names) {
      await admin.query(
        `create database ${name} template ${database} owner app_migrator strategy file_copy`,
      )
    }
  })

  return names.map((name) => ({
    admin: urlFor(adminUrl, undefined, name),
    migrator: urlFor(adminUrl, 'app_migrator', name),
    app: urlFor(adminUrl, 'app_test', name),
    bypass: urlFor(adminUrl, 'bypass_test', name),
  }))
}

export default async function setup(project: TestProject) {
  let container: StartedPostgreSqlContainer | undefined
  let adminUrl = process.env.TEST_DATABASE_ADMIN_URL
  if (!adminUrl) {
    container = await new PostgreSqlContainer('postgres:18-alpine')
      .withCommand([
        'postgres',
        '-c',
        'fsync=off',
        '-c',
        'synchronous_commit=off',
        '-c',
        'full_page_writes=off',
      ])
      .start()
    adminUrl = container.getConnectionUri()
  }
  // A worker's VITEST_POOL_ID runs from 1 to the project's resolved maxWorkers, which already
  // holds the --maxWorkers and VITEST_MAX_WORKERS overrides (Vitest 5.1.2, resolveConfig). Never
  // fewer than two, since worker-databases.test.ts opens the databases of workers 1 and 2.
  const workers = Math.max(2, project.config.maxWorkers)
  project.provide('workerDatabaseUrls', await prepare(adminUrl, workers))

  // Shared read-only stand-ins for apps/web/dist and apps/site/dist, replacing ~1,700 per-test
  // mkdtemp directories created inside startApi(). Cleaned up here in globalSetup teardown.
  const staticBase = await mkdtemp(join(tmpdir(), 'stillstats-static-roots-'))
  const webRoot = join(staticBase, 'web')
  const siteRoot = join(staticBase, 'site')
  await mkdir(webRoot, { recursive: true })
  await mkdir(siteRoot, { recursive: true })
  await writeFile(join(webRoot, 'index.html'), '<!doctype html><title>web app</title>')
  await writeFile(join(siteRoot, 'index.html'), '<!doctype html><title>site</title>')
  await writeFile(join(siteRoot, '404.html'), '<!doctype html><title>not found</title>')
  project.provide('staticRoots', { webRoot, siteRoot })

  return async () => {
    await rm(staticBase, { recursive: true, force: true })
    await container?.stop()
  }
}
