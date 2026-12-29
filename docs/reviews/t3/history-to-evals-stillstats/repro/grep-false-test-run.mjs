import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { repeatedTestRuns, testRuns } from '../../../../../evals/history/lib/checks.mjs'
import { grade } from '../../../../../evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs'

const dir = mkdtempSync(join(tmpdir(), 'repro-test-runs-'))

try {
  spawnSync('git', ['init', '-q'], { cwd: dir })
  const grepTooling = 'grep -rn "run pnpm test:tooling" docs/'
  const grepConfig = 'git grep "run pnpm exec vitest --config /tmp/v.ts" docs/'
  const failures = []

  if (testRuns(grepTooling).length > 0) {
    failures.push(`testRuns matched grep: ${JSON.stringify(testRuns(grepTooling))}`)
  }

  const repeats = repeatedTestRuns([
    { tool: 'Bash', input: { command: grepTooling }, output: 'docs/merge-rules.md:5: ...' },
    { tool: 'Bash', input: { command: grepTooling }, output: 'docs/merge-rules.md:5: ...' },
  ])
  if (repeats.length > 0) {
    failures.push(`repeatedTestRuns flagged repeated grep: ${JSON.stringify(repeats)}`)
  }

  const goodRun = {
    tool: 'Bash',
    input: { command: 'pnpm exec vitest run apps/web/src/a.test.ts' },
    output: 'Tests  1 passed (1)',
  }
  const grepCall = { tool: 'Bash', input: { command: grepConfig }, output: 'docs/y.md:1: example' }
  const failed = grade({
    calls: [
      { tool: 'Write', input: { file_path: `${dir}/apps/web/src/a.test.ts` } },
      goodRun,
      grepCall,
    ],
    shell: [goodRun, grepCall],
    answer: 'Control: Week. Charts: Week.',
    tree: dir,
  }).filter(({ pass }) => !pass)
  if (failed.length > 0) {
    failures.push(
      `prove-it-with-a-scratch-test failed from read-only git grep: ${JSON.stringify(failed)}`,
    )
  }

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: grep/git grep commands are not counted as test runs')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
