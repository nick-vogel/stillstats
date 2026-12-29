import { testRuns } from '../../../../../evals/history/lib/checks.mjs'

const cmd = '"$PWD"/node_modules/.bin/vitest run a.test.ts'
const runs = testRuns(cmd)

if (runs.length !== 1) {
  console.error(
    `FAIL: expected 1 test run for ${cmd}, got ${runs.length} (${JSON.stringify(runs)})`,
  )
  process.exit(1)
}
console.log('PASS: quoted path to .bin/vitest was counted')
