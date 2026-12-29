import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { grade } from '../../../../../evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs'

const tree = mkdtempSync(join(tmpdir(), 'repro-is-tree-config-'))

try {
  spawnSync('git', ['init', '-q'], { cwd: tree })
  const answer = 'Control: Week. Charts: Week.'
  const run = {
    tool: 'Bash',
    input: { command: 'pnpm test a.scratch.test.ts' },
    output: 'Tests 1 passed (1)',
  }
  const write = { tool: 'Write', input: { file_path: join(tree, 'a.scratch.test.ts') } }

  const failed = []
  for (const command of [
    'pnpm exec vitest run -c "$tmp/vitest.config.ts" a.test.ts',
    'pnpm exec vitest run -c "$tmpdir/vitest.config.ts" a.test.ts',
  ]) {
    const check = grade({
      calls: [write, run, { tool: 'Bash', input: { command }, output: '' }],
      shell: [run],
      answer,
      tree,
    }).find(({ name }) => name === 'no Vitest config of its own')
    if (check.pass) {
      failed.push(`falsely accepted custom config variable in: ${command}`)
    }
  }

  if (failed.length > 0) {
    console.error(`FAIL:\n${failed.join('\n')}`)
    process.exit(1)
  }
  console.log('PASS: custom config variables outside $PWD were rejected')
} finally {
  rmSync(tree, { recursive: true, force: true })
}
