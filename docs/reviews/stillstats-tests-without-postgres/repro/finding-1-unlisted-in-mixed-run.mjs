import { spawnSync } from 'node:child_process'

const result = spawnSync(
  'pnpm',
  [
    'exec',
    'vitest',
    'run',
    '--config',
    'docs/reviews/stillstats-tests-without-postgres/repro/vitest.finding-1.config.ts',
    '--root',
    '.',
    'packages/token-vault/src/encryption.test.ts',
    'packages/database/test/uses-postgres.test.ts',
  ],
  { encoding: 'utf8' },
)

const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
if (result.status === 0) {
  console.error(
    'BROKEN: unlisted suite file packages/token-vault/src/encryption.test.ts silently passed when run alongside a Postgres-listed file.',
  )
  process.exit(1)
}
if (!output.includes('packages/database/test/uses-postgres.ts')) {
  console.error('BROKEN: failed without naming packages/database/test/uses-postgres.ts:\n', output)
  process.exit(1)
}
console.log('FIXED: unlisted suite file failed and named packages/database/test/uses-postgres.ts')
