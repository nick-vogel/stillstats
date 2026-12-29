import { spawnSync } from 'node:child_process'

const result = spawnSync(
  'pnpm',
  [
    'exec',
    'vitest',
    'run',
    '--config',
    'docs/reviews/stillstats-tests-without-postgres/repro/vitest.finding-2.config.ts',
    '--root',
    '.',
    'packages/api-types/src/days.test.ts',
  ],
  {
    encoding: 'utf8',
    env: {
      ...process.env,
      TEST_DATABASE_ADMIN_URL: 'postgres://invalid:invalid@127.0.0.1:1/never',
      DOCKER_HOST: 'tcp://127.0.0.1:1',
    },
  },
)

const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
if (output.includes("Cannot read properties of undefined (reading 'webRoot')")) {
  console.error(
    "BROKEN: startApi crashed with TypeError: Cannot read properties of undefined (reading 'webRoot') when staticRoots was not provided.",
  )
  process.exit(1)
}
if (!output.includes('packages/database/test/uses-postgres.ts') && result.status !== 0) {
  console.error('Unexpected failure:\n', output)
  process.exit(1)
}
console.log('FIXED: startApi handled unprovided staticRoots without an unguarded TypeError')
