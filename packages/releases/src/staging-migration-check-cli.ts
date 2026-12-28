import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { checkStagingMigrationJson } from './staging-migration-check.ts'

/**
 * The release workflow's staging migration check. Reads GitHub's check-runs JSON answer on stdin.
 * On a pass it prints a short confirmation on stdout and exits 0. On a refusal or malformed input
 * it prints the refusal on stderr and exits 1, which stops the workflow before production migrates.
 */
const { values } = parseArgs({ options: { 'check-name': { type: 'string' } } })
const checkName = values['check-name']
if (!checkName) {
  console.error('Usage: staging-migration-check --check-name <name>')
  process.exit(1)
}
try {
  const raw = readFileSync(0, 'utf8')
  const check = checkStagingMigrationJson(raw, checkName)
  console.log(
    check.htmlUrl
      ? `The staging migration passed (${check.htmlUrl}).`
      : 'The staging migration passed.',
  )
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
