import { availableParallelism } from 'node:os'
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import pg from 'pg'
import type { TestProject } from 'vitest/node'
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
    container = await new PostgreSqlContainer('postgres:18-alpine').start()
    adminUrl = container.getConnectionUri()
  }
  // A worker's VITEST_POOL_ID runs from 1 to the run's worker count, which is the configured
  // maxWorkers or, unset, one less than the cores (Vitest 5.0.3, resolveMaxWorkers).
  const workers = Math.max(
    2,
    availableParallelism(),
    project.config.maxWorkers || 0,
    project.globalConfig.maxWorkers || 0,
  )
  project.provide('workerDatabaseUrls', await prepare(adminUrl, workers))
  return async () => {
    await container?.stop()
  }
}
