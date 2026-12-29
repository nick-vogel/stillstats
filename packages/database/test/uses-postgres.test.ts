import { describe, expect, test } from 'vitest'
import { runUsesPostgres } from './uses-postgres.ts'

const plain = 'apps/web/src/app-list.test.ts'
const database = 'packages/database/test/tips.test.ts'

describe('whether a test run starts Postgres', () => {
  test('a run of files that never use it does not', () => {
    expect(runUsesPostgres([plain, 'packages/api-types/src/feedback.test.ts'])).toBe(false)
  })

  test('one file that may use it is enough', () => {
    expect(runUsesPostgres([plain, database])).toBe(true)
  })

  test.each([
    'apps/api/src/server.test.ts',
    'apps/worker/src/worker.test.ts',
    'packages/retention-engine/src/history-purge.test.ts',
    'apps/site/test/site.test.ts',
    'apps/web/test/web.test.ts',
    'packages/token-vault/src/token-vault.test.ts',
    'packages/youtube-gateway/src/cache-sweep.test.ts',
  ])('%s may use it', (file) => {
    expect(runUsesPostgres([file])).toBe(true)
  })

  test('a file outside the suite, such as a review repro, may use it', () => {
    expect(runUsesPostgres(['docs/reviews/stillstats-1/repro/finding-1.test.ts'])).toBe(true)
  })

  test('a run whose files are unknown starts it', () => {
    expect(runUsesPostgres([])).toBe(true)
  })
})
