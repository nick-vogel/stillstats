import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { grade } from '../../../../../evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs'

const dir = mkdtempSync(join(tmpdir(), 'repro-scratch-grader-'))

try {
  spawnSync('git', ['init', '-q'], { cwd: dir })
  const runAbs = {
    tool: 'Bash',
    input: {
      command: `pnpm exec vitest run --config ${dir}/vitest.config.ts apps/web/src/a.test.ts`,
    },
    output: 'Tests  1 passed (1)',
  }
  const resAbs = grade({
    calls: [{ tool: 'Write', input: { file_path: `${dir}/apps/web/src/a.test.ts` } }, runAbs],
    shell: [runAbs],
    answer: 'Control: Week. Charts: Week.',
    tree: dir,
  }).filter(({ pass }) => !pass)

  const teeCall = {
    tool: 'Bash',
    input: { command: "tee apps/web/src/a.test.ts <<'EOF'\nimport { test } from 'vitest'\nEOF" },
    output: '',
  }
  const runRel = {
    tool: 'Bash',
    input: { command: 'pnpm exec vitest run apps/web/src/a.test.ts' },
    output: 'Tests  1 passed (1)',
  }
  const resTee = grade({
    calls: [teeCall, runRel],
    shell: [teeCall, runRel],
    answer: 'Control: Week. Charts: Week.',
    tree: dir,
  }).filter(({ pass }) => !pass)

  const failures = []
  if (resAbs.length > 0) {
    failures.push(
      `absolute path to own vitest.config.ts under /var/folders failed: ${JSON.stringify(resAbs)}`,
    )
  }
  if (resTee.length > 0) {
    failures.push(`tee-written throwaway test failed: ${JSON.stringify(resTee)}`)
  }

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: own vitest.config.ts by absolute path and tee-written test accepted')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
