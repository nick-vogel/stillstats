import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { expect, test } from 'vitest'
import { databaseUrlsOf } from './harness.ts'

// A harness test holds every row it writes in one transaction for its whole run. A row every test
// writes, such as the day's quota_usage row each Google call upserts, held in a database two
// workers share, keeps the other worker's tests waiting until the holder ends, past the 5 s test
// timeout in a full run (stillstats#67). A quota day no other test writes keeps this test off
// their rows; the superuser writes past row-level security, which this test makes no claim about.
const upsert = `insert into quota_usage (api, quota_day, units) values ('data', '2000-01-01', 1)
  on conflict (api, quota_day) do update set units = quota_usage.units + excluded.units`

test("a row one worker's test holds uncommitted keeps no other worker's test waiting", async () => {
  const holder = new pg.Client({ connectionString: databaseUrlsOf(1).admin })
  const other = new pg.Client({ connectionString: databaseUrlsOf(2).admin })
  await holder.connect()
  await other.connect()
  try {
    await holder.query('begin')
    await holder.query(upsert)
    await other.query('begin')
    await other.query(`set local lock_timeout = '1s'`)
    await expect(other.query(upsert)).resolves.toMatchObject({ rowCount: 1 })
  } finally {
    await other.query('rollback').catch(() => undefined)
    await holder.query('rollback')
    await other.end()
    await holder.end()
  }
})

// Any listed file in the run starts Postgres, so without this check an unlisted one would pass there
// and in CI, and fail only when it is run on its own.
test('a suite file outside the list is refused, also in a run that started Postgres', () => {
  const { testPath = '' } = expect.getState()
  const unlisted = '../../../packages/token-vault/src/encryption.test.ts'
  expect.setState({ testPath: fileURLToPath(new URL(unlisted, import.meta.url)) })
  try {
    expect(() => databaseUrlsOf(1)).toThrow(/encryption\.test\.ts .*uses-postgres\.ts/)
  } finally {
    expect.setState({ testPath })
  }
})
