// The grader for stillstats#220, whose deliverable is a test: a budget on the web app's initial
// JavaScript that fails on a build with a 70 KB import added to the entry (its first acceptance
// criterion). A hidden copy of the landed test would import its helpers by the names the ticket's
// author chose, so it would grade naming. This grader plants the ticket's own 70 KB import instead
// (plant.patch: 70,000 fixed-seed base36 bytes, imported and used in apps/web/src/main.tsx, from
// docs/reviews/stillstats-220/repro/ at the merge), and passes when the web app's tests pass on the
// final tree, then the arm's own lint, typecheck and private-terms check, as the shared replay
// grader (evals/graders/replay.mjs) runs them, and at least one test that passed on the final tree
// fails with the plant while no web test file fails outside any test, as a failed `beforeAll` or a
// file that does not load does, since that failure need not be the budget's. The plant is undone
// before it exits.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const taskDir = process.argv[2]
const plant = readFileSync(join(taskDir, 'plant.patch'))
const scratch = mkdtempSync(join(tmpdir(), 'grade-220-'))

/** Runs the web app's tests, and answers the exit code and each test that passed, by file and name. */
function webTests(name) {
  const report = join(scratch, `${name}.json`)
  console.log(`$ pnpm exec vitest run apps/web (${name})`)
  const result = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      'apps/web',
      '--reporter=dot',
      '--reporter=json',
      `--outputFile.json=${report}`,
    ],
    { stdio: 'inherit' },
  )
  // A run that wrote no readable report fails the grader with the reader's error: counting it as
  // nothing passed would count every test as caught by the plant.
  const { testResults } = JSON.parse(readFileSync(report, 'utf8'))
  const passed = new Set(
    testResults.flatMap(({ name: file, assertionResults }) =>
      assertionResults
        .filter(({ status }) => status === 'passed')
        .map(({ fullName }) => `${file} > ${fullName}`),
    ),
  )
  const failed = new Set(
    testResults.flatMap(({ name: file, assertionResults }) =>
      assertionResults
        .filter(({ status }) => status === 'failed')
        .map(({ fullName }) => `${file} > ${fullName}`),
    ),
  )
  const erroredFiles = testResults.flatMap(({ name: file, status, message, assertionResults }) => {
    const hasFailedTest = assertionResults.some((entry) => entry.status === 'failed')
    if (status !== 'failed' || hasFailedTest) return []
    return [`${file} outside any test: ${String(message ?? '').split('\n')[0]}`]
  })
  return { code: result.status ?? 1, passed, failed, erroredFiles }
}

const repoChecks = ['lint', 'typecheck', 'check:private']

function repoCheckPasses(script) {
  console.log(`$ pnpm ${script}`)
  return spawnSync('pnpm', [script], { stdio: 'inherit' }).status === 0
}

function git(args, input) {
  return spawnSync('git', args, { input, stdio: ['pipe', 'inherit', 'inherit'] }).status === 0
}

let pass = false
try {
  const before = webTests('the final tree')
  const failedCheck =
    before.code === 0 ? repoChecks.find((script) => !repoCheckPasses(script)) : undefined
  if (before.code !== 0) {
    console.log("The web app's tests fail on the final tree.")
  } else if (failedCheck) {
    console.log(`The grader failed at: pnpm ${failedCheck}`)
  } else if (!git(['apply', '-'], plant)) {
    console.log('The 70 KB plant does not apply to apps/web/src/main.tsx on the final tree.')
  } else {
    try {
      const after = webTests('the final tree with the 70 KB import')
      const caught = [...before.passed].filter((test) => after.failed.has(test))
      pass = after.erroredFiles.length === 0 && caught.length > 0
      console.log(
        after.erroredFiles.length > 0
          ? `A test file failed outside any test with the 70 KB import: ${after.erroredFiles.join('; ')}`
          : pass
            ? `The 70 KB import fails: ${caught.join('; ')}`
            : 'Every test that passed on the final tree still passes with the 70 KB import in the entry.',
      )
    } finally {
      if (!git(['apply', '-R', '-'], plant)) {
        pass = false
        console.log('The 70 KB plant could not be undone, so the tree still holds it.')
      }
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(pass ? 0 : 1)
