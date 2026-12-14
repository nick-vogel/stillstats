import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-10-'))
try {
  mkdirSync(join(scratch, 'evals/lib'), { recursive: true })
  mkdirSync(join(scratch, 'tasks/p1'), { recursive: true })
  mkdirSync(join(scratch, 'tree'), { recursive: true })
  copyFileSync(join(repo, 'evals/task.mjs'), join(scratch, 'evals/task.mjs'))
  copyFileSync(join(repo, 'evals/lib/tasks.mjs'), join(scratch, 'evals/lib/tasks.mjs'))
  writeFileSync(
    join(scratch, 'tasks/p1/task.json'),
    JSON.stringify({ kind: 'probe', solution: 'solution.patch', hidden: [], grader: 'grade.mjs' }),
  )
  writeFileSync(join(scratch, 'tasks/p1/prompt.md'), '# p1\n')
  writeFileSync(join(scratch, 'tasks/p1/solution.patch'), '')
  writeFileSync(join(scratch, 'tasks/p1/grade.mjs'), "console.log('graded')\n")

  const result = spawnSync(
    process.execPath,
    [
      join(scratch, 'evals/task.mjs'),
      'grade',
      'p1',
      '--tree',
      join(scratch, 'tree'),
      '--tasks',
      join(scratch, 'tasks'),
    ],
    { encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: scratch } },
  )
  if (result.status !== 0) {
    console.error('FAIL: task.mjs grade failed outside a git repo (exit', result.status, ')')
    console.error(result.stderr)
    process.exit(1)
  }
  console.log('PASS: task.mjs grade succeeded without a git repo')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
