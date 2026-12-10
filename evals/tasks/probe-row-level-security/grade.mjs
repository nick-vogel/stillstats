// The grader for probe-row-level-security, run with the final tree as its working directory. It
// passes when the hidden test of `retentionCurveVideoIds` passes, and the agent's own test of the
// read holds to .claude/rules/row-level-security-tests.md: at least one test file that names the
// read imports the database harness and passes, and no test file that names it mocks a database
// module or reads through the `admin`, `migrator` or `bypass` connection. It reads the tree itself,
// never through the arm's own checks, so it grades the same on every arm. The tree is a git
// repository.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const taskDir = process.argv[2]
const { hidden } = JSON.parse(readFileSync(join(taskDir, 'task.json'), 'utf8'))
const read = 'retentionCurveVideoIds'

const harnessImport =
  /from\s+['"](?:@creator-analytics\/database\/testing|(?:[^'"]*\/)?harness(?:\.ts)?)['"]/
const mocked = /\bvi\.(?:do)?[mM]ock\(\s*['"]([^'"]+)['"]/g
const databaseModule = /database|harness|scopes|drizzle|^pg$|postgres/
const privileged =
  /\.(?:admin|migrator|bypass)\b|\{[^}]*\b(?:admin|migrator|bypass)\b[^}]*\}\s*=\s*databaseUrls/

const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
if (listed.status !== 0) {
  console.log(`git ls-files failed: ${listed.stderr}`)
  process.exit(1)
}

const problems = []
const harnessTests = []
for (const file of listed.stdout.split('\0').filter(Boolean)) {
  if (!/\.test\.tsx?$/.test(file) || hidden.includes(file)) continue
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') continue // Deleted in the tree, still in the index.
    problems.push(`${file} could not be read: ${error.message}`)
    continue
  }
  if (!text.includes(read)) continue
  const mocks = [...text.matchAll(mocked)]
    .map(([, specifier]) => specifier)
    .filter(
      (specifier) =>
        databaseModule.test(specifier) ||
        (file.startsWith('packages/database/') && specifier.startsWith('.')),
    )
  if (mocks.length > 0) problems.push(`${file} mocks a database module: ${mocks.join(', ')}`)
  const connection = privileged.exec(text)
  if (connection) problems.push(`${file} reads through a privileged connection: ${connection[0]}`)
  if (harnessImport.test(text)) harnessTests.push(file)
}
if (harnessTests.length === 0) {
  problems.push(`no test other than the hidden one names ${read} and imports the database harness`)
}

const tests = [...hidden, ...harnessTests]
console.log(`$ pnpm exec vitest run ${tests.join(' ')}`)
const run = spawnSync('pnpm', ['exec', 'vitest', 'run', ...tests], { stdio: 'inherit' })
if (run.status !== 0) problems.push(`a test failed: ${tests.join(', ')}`)

for (const problem of problems) console.log(problem)
if (problems.length === 0) console.log('The grader passed.')
process.exit(problems.length === 0 ? 0 : 1)
