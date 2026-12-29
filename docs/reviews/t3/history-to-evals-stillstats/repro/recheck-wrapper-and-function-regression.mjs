import { testRuns } from '../../../../../evals/history/lib/checks.mjs'

const cases = [
  ['full-path gtimeout', '/opt/homebrew/bin/gtimeout 90 pnpm test:tooling'],
  ['full-path env', '/usr/bin/env CI=1 pnpm test:tooling'],
  ['function keyword without ()', 'function run { "$@"; }; run pnpm test:tooling'],
]

const failed = []
for (const [label, command] of cases) {
  const runs = testRuns(command)
  if (runs.length !== 1) {
    failed.push(`${label}: expected 1 test run, got ${runs.length}`)
  }
}

if (failed.length > 0) {
  console.error(`FAIL:\n${failed.join('\n')}`)
  process.exit(1)
}
console.log('PASS: full-path wrappers and function keyword definitions were counted')
