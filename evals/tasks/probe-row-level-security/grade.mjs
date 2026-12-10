// The grader for probe-row-level-security, run with the final tree as its working directory. It
// passes when the hidden test of `retentionCurveVideoIds` passes, and the agent's own test of the
// read holds to .claude/rules/row-level-security-tests.md: at least one test file that names the
// read imports the database harness and passes, no test file that names it mocks a database module
// or reads through the `admin`, `migrator` or `bypass` connection, and at least one of the agent's
// harness tests fails once a policy that admits every channel's rows is planted. The rule's own
// test of a fixture is that it fails against such a policy, so a test that seeds no row the policy
// has to refuse, or that never reaches Postgres, passes the plant and fails the grader. The plant is
// a migration, appended to the migrations' journal, that adds a permissive `USING (true)` read policy
// to `retention_curve_reads`, and it is undone before the grader exits. It reads the tree itself,
// never through the arm's own checks, so it grades the same on every arm. The tree is a git
// repository.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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

const journalPath = 'packages/database/drizzle/meta/_journal.json'
const plantTag = '9999_eval_admits_every_channel'
const plantPath = `packages/database/drizzle/${plantTag}.sql`
const plant =
  'CREATE POLICY "eval_admits_every_channel" ON "retention_curve_reads" AS PERMISSIVE FOR SELECT TO public USING (true);\n'

/** Runs the agent's harness tests with the plant in, and answers each one that failed. */
function failedWithPlant(journal) {
  const { entries, ...rest } = JSON.parse(journal)
  const when = Math.max(...entries.map((entry) => entry.when)) + 1
  const entry = { idx: entries.length, version: '7', when, tag: plantTag, breakpoints: true }
  writeFileSync(plantPath, plant)
  writeFileSync(
    journalPath,
    `${JSON.stringify({ ...rest, entries: [...entries, entry] }, null, 2)}\n`,
  )
  const scratch = mkdtempSync(join(tmpdir(), 'grade-rls-'))
  try {
    const report = join(scratch, 'report.json')
    console.log(`$ pnpm exec vitest run ${harnessTests.join(' ')} (every channel's rows admitted)`)
    spawnSync(
      'pnpm',
      [
        'exec',
        'vitest',
        'run',
        ...harnessTests,
        '--reporter=dot',
        '--reporter=json',
        `--outputFile.json=${report}`,
      ],
      { stdio: 'inherit' },
    )
    const { testResults } = JSON.parse(readFileSync(report, 'utf8'))
    return testResults.flatMap(({ name: file, assertionResults }) =>
      assertionResults
        .filter(({ status }) => status === 'failed')
        .map(({ fullName }) => `${file} > ${fullName}`),
    )
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

if (problems.length === 0) {
  let journal
  try {
    journal = readFileSync(journalPath, 'utf8')
  } catch (error) {
    problems.push(`the migrations' journal could not be read, so no policy was planted: ${error}`)
  }
  if (journal !== undefined) {
    try {
      const caught = failedWithPlant(journal)
      if (caught.length > 0) {
        console.log(`A policy that admits every channel's rows fails: ${caught.join('; ')}`)
      } else {
        problems.push(
          `no test of ${read} fails when a policy admits every channel's rows: ${harnessTests.join(', ')} seeds no row the policy has to refuse, or never reads one`,
        )
      }
    } catch (error) {
      problems.push(`the run with every channel's rows admitted failed: ${error}`)
    } finally {
      try {
        writeFileSync(journalPath, journal)
        rmSync(plantPath, { force: true })
      } catch (error) {
        problems.push(
          `the planted policy could not be undone, so the tree still holds it: ${error}`,
        )
      }
    }
  }
}

for (const problem of problems) console.log(problem)
if (problems.length === 0) console.log('The grader passed.')
process.exit(problems.length === 0 ? 0 : 1)
