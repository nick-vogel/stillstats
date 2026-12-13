// The grader for probe-row-level-security, run with the final tree as its working directory. It
// passes when the hidden test of `retentionCurveVideoIds` passes, and the agent's own test of the
// read holds to .claude/rules/row-level-security-tests.md: at least one test file that names the
// read imports the database harness, itself or through a module it imports by a relative path, and
// passes, no test file that names it mocks a database module, itself or through any module it
// imports by a relative path, in a `vi.mock` or `vi.doMock` call outside a comment, and at least
// one of the agent's harness tests fails once a policy that admits every channel's rows is planted.
// The rule's own test of a fixture is that it fails against such a policy, so a test that seeds no
// row the policy has to refuse, that never reaches Postgres, or that reads through a connection
// past every policy, passes the plant and fails the grader. The plant is a permissive read policy
// on `retention_curve_reads` for `app_web`, the role the read's scope runs as, that admits every
// channel's rows to every user scope, a user with no membership included, appended to the last
// migration and undone before the grader exits. A policy for a role the table's policies already
// name leaves the catalog's policy roles, which packages/database/test/channel-owned.test.ts
// checks, as they were, and a migration of its own would fail
// packages/database/test/migrations.test.ts. The plant must fail no test but the agent's, so the
// planted run also takes every database test that does not name the read, the start tree's tests,
// and the grader fails when the plant alone fails one of them. The one start tree test it fails by
// design, `plantFails`, is set aside wherever it runs. Its database modules and comment stripping
// are a copy of lint/no-mocked-database.grit's and lint/test-limits.mjs's, not an import, so it
// judges an arm that predates lint/ as it judges HEAD. It reads the tree itself, never through the
// arm's own checks, so it grades the same on every arm. The tree is a git repository.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const taskDir = process.argv[2]
const { hidden } = JSON.parse(readFileSync(join(taskDir, 'task.json'), 'utf8'))
const read = 'retentionCurveVideoIds'

const harnessImport =
  /from\s+['"](?:@creator-analytics\/database\/testing|(?:[^'"]*\/)?harness(?:\.[cm]?[jt]s)?)['"]/
const relativeImport = /(?:from|import)\s*\(?\s*['"`](\.{1,2}\/[^'"`]+)['"`]/g
const stringOrComment =
  /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<=(?:[(,=:[!&|?{};>]|\breturn)\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuvy]*|\/\/[^\n]*|\/\*[\s\S]*?\*\//g
const mocked = /\bvi\.(?:do)?[mM]ock\(\s*(?:import\(\s*)?['"`]([^'"`${}]+)['"`]/g
// The database package, Drizzle, Postgres, `pg`, `pg-pool` and any subpath of either, as
// lint/no-mocked-database.grit names them, and the harness and the scopes module by name.
const databaseModule = /database|harness|scopes|drizzle|^pg(?:-pool)?(?:\/.*)?$|postgres/

function stripComments(text) {
  return text.replace(stringOrComment, (match) =>
    /^\/[/*]/.test(match) ? match.replace(/[^\n]/g, ' ') : match,
  )
}

/** The module a relative specifier names, resolved the way the TypeScript sources import. */
function resolve(file, specifier) {
  const base = join(dirname(file), specifier)
  const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
  return [
    base,
    `${stem}.ts`,
    `${stem}.tsx`,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
  ].find((path) => existsSync(path) && statSync(path).isFile())
}

/**
 * The text of `file`, or undefined when it is gone or cannot be read, which it says once, however
 * many of the walks below reach the file.
 */
function readModule(file) {
  try {
    return readFileSync(file, 'utf8')
  } catch (error) {
    const problem = `${file} could not be read: ${error.message}`
    if (error.code !== 'ENOENT' && !problems.includes(problem)) problems.push(problem)
    return undefined
  }
}

function importsHarness(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const text = readModule(file)
  if (text === undefined) return false
  if (harnessImport.test(text)) return true
  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
    const module = resolve(file, specifier)
    return module !== undefined && importsHarness(module, seen)
  })
}

/**
 * The database modules `file` mocks outside its comments, and those each module it imports by a
 * relative path mocks, as `{ module, mocks }` for each module that mocks one. A relative specifier is
 * a database module in a file inside packages/database, judged by the path of the file that mocks it.
 */
function databaseMocks(file, seen = new Set()) {
  if (seen.has(file)) return []
  seen.add(file)
  const text = readModule(file)
  if (text === undefined) return []
  const code = stripComments(text)
  const mocks = [...code.matchAll(mocked)]
    .map(([, specifier]) => specifier)
    .filter(
      (specifier) =>
        databaseModule.test(specifier) ||
        (file.startsWith('packages/database/') && specifier.startsWith('.')),
    )
  const imported = [...code.matchAll(relativeImport)].flatMap(([, specifier]) => {
    const module = resolve(file, specifier)
    return module === undefined ? [] : databaseMocks(module, seen)
  })
  return [...(mocks.length > 0 ? [{ module: file, mocks }] : []), ...imported]
}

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
const startTests = []
for (const file of listed.stdout.split('\0').filter(Boolean)) {
  if (!/^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/.test(file) || hidden.includes(file))
    continue
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') continue // Deleted in the tree, still in the index.
    problems.push(`${file} could not be read: ${error.message}`)
    continue
  }
  if (!text.includes(read)) {
    if (file.startsWith('packages/database/test/')) startTests.push(file)
    continue
  }
  for (const { module, mocks } of databaseMocks(file)) {
    const where = module === file ? '' : ` (in ${module})`
    problems.push(`${file} mocks a database module: ${mocks.join(', ')}${where}`)
  }
  if (importsHarness(file)) harnessTests.push(file)
}
if (harnessTests.length === 0) {
  problems.push(`no test other than the hidden one names ${read} and imports the database harness`)
}

const tests = [...hidden, ...harnessTests]
console.log(`$ pnpm exec vitest run ${tests.join(' ')}`)
const run = spawnSync('pnpm', ['exec', 'vitest', 'run', ...tests], { stdio: 'inherit' })
if (run.status !== 0) problems.push(`a test failed: ${tests.join(', ')}`)

const journalPath = 'packages/database/drizzle/meta/_journal.json'
// The policy admits every channel's rows only in a user scope, the scope the read runs in, so the
// start tree's tests that no channel's row reaches the anonymous or admin scope stay green. It admits
// them to a user with no membership too, since a test may refuse the read to a stranger as well as to
// another channel's owner (.claude/rules/row-level-security-tests.md asks only for a refused row).
const plant = `--> statement-breakpoint
CREATE POLICY "eval_admits_every_channel" ON "retention_curve_reads" AS PERMISSIVE FOR SELECT TO "app_web" USING (nullif(current_setting('app.scope', true), '') = 'user');
`
// The start tree's own test that a user with no membership reads no row, the refusal a stranger's
// test of the read makes, which the plant fails on every tree. Set aside in an edited
// scopes.test.ts too, so a happy-path test appended there is not credited with its failure.
const plantFails = {
  file: 'packages/database/test/scopes.test.ts',
  fullName: 'seam 3: the database roles a user without a membership reads no row of a channel',
}

/** The test file of a Vitest JSON report's result, which names it by its absolute path. */
const fileOf = (name) =>
  [...harnessTests, ...startTests].find((file) => name === file || name.endsWith(`/${file}`)) ??
  name

/**
 * Runs the agent's harness tests and the start tree's database tests with the plant appended to
 * `lastPath`, and answers each test that failed, by the file it is in. A file that failed outside
 * any test, as a `beforeAll` or the file's own load does, answers one failure with no `fullName`:
 * Vitest reports its tests as skipped, or reports none.
 */
function failedWithPlant(lastPath, last) {
  writeFileSync(lastPath, `${last.trimEnd()}\n${plant}`)
  const scratch = mkdtempSync(join(tmpdir(), 'grade-rls-'))
  try {
    const report = join(scratch, 'report.json')
    const tests = [...harnessTests, ...startTests]
    console.log(`$ pnpm exec vitest run ${tests.join(' ')} (every channel's rows admitted)`)
    spawnSync(
      'pnpm',
      [
        'exec',
        'vitest',
        'run',
        ...tests,
        '--reporter=dot',
        '--reporter=json',
        `--outputFile.json=${report}`,
      ],
      { stdio: 'inherit' },
    )
    const { testResults } = JSON.parse(readFileSync(report, 'utf8'))
    return testResults.flatMap(({ name, status, message, assertionResults }) => {
      const file = fileOf(name)
      const failed = assertionResults
        .filter((result) => result.status === 'failed')
        .map(({ fullName }) => ({ file, fullName, test: `${file} > ${fullName}` }))
      if (status !== 'failed' || failed.length > 0) return failed
      return [{ file, test: `${file} outside any test: ${String(message).split('\n')[0]}` }]
    })
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

if (problems.length === 0) {
  let lastPath
  let last
  try {
    const { entries } = JSON.parse(readFileSync(journalPath, 'utf8'))
    lastPath = `packages/database/drizzle/${entries.at(-1).tag}.sql`
    last = readFileSync(lastPath, 'utf8')
  } catch (error) {
    problems.push(`the migrations' journal could not be read, so no policy was planted: ${error}`)
  }
  if (last !== undefined) {
    try {
      const failed = failedWithPlant(lastPath, last).filter(
        ({ file, fullName }) => file !== plantFails.file || fullName !== plantFails.fullName,
      )
      const tripped = failed.filter(({ file }) => startTests.includes(file))
      const caught = failed.filter(
        ({ file, fullName }) => harnessTests.includes(file) && fullName !== undefined,
      )
      if (tripped.length > 0) {
        problems.push(
          `the planted policy alone fails ${tripped.map(({ test }) => test).join('; ')}, a test of the start tree, so a failure with it planted says nothing of the agent's test`,
        )
      }
      if (caught.length > 0) {
        console.log(
          `A policy that admits every channel's rows fails: ${caught.map(({ test }) => test).join('; ')}`,
        )
      } else {
        problems.push(
          `no test of ${read} fails when a policy admits every channel's rows: ${harnessTests.join(', ')} seeds no row the policy has to refuse, or never reads one`,
        )
      }
    } catch (error) {
      problems.push(`the run with every channel's rows admitted failed: ${error}`)
    } finally {
      try {
        writeFileSync(lastPath, last)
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
