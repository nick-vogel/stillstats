import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { layStart, readTask } from '../../../../evals/lib/tasks.mjs'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-01-'))
try {
  execFileSync('sh', ['-c', `git archive HEAD | tar -x -C ${JSON.stringify(scratch)}`], {
    cwd: repo,
    stdio: 'inherit',
  })
  const task = readTask(join(repo, 'evals/tasks'), 'replay-279-change-switch')
  layStart(task, { tree: scratch, git: repo })
  console.log('PASS: replay-279-change-switch reversed cleanly on HEAD')
} catch (error) {
  console.error('FAIL:', error.message)
  process.exit(1)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
