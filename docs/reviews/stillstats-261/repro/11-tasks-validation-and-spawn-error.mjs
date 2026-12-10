import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { grade, readTask, TaskError } from '../../../../evals/lib/tasks.mjs'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-11-'))
let failed = false

try {
  mkdirSync(join(scratch, 'bad-null'), { recursive: true })
  writeFileSync(join(scratch, 'bad-null/task.json'), 'null')
  writeFileSync(join(scratch, 'bad-null/prompt.md'), '# null\n')
  try {
    readTask(scratch, 'bad-null')
    console.error('FAIL: readTask accepted null task.json')
    failed = true
  } catch (error) {
    if (!(error instanceof TaskError)) {
      console.error(
        'FAIL: readTask threw non-TaskError on null task.json:',
        error.constructor.name,
        error.message,
      )
      failed = true
    }
  }

  mkdirSync(join(scratch, 'bad-dir/hidden'), { recursive: true })
  writeFileSync(
    join(scratch, 'bad-dir/task.json'),
    JSON.stringify({ kind: 'probe', solution: '.', hidden: [], grader: '..' }),
  )
  writeFileSync(join(scratch, 'bad-dir/prompt.md'), '# dir\n')
  try {
    const task = readTask(scratch, 'bad-dir')
    console.error(
      'FAIL: readTask accepted directory paths "." and "..":',
      task.solution,
      task.grader,
    )
    failed = true
  } catch (error) {
    if (!(error instanceof TaskError)) {
      console.error(
        'FAIL: readTask threw non-TaskError on "."/"..":',
        error.constructor.name,
        error.message,
      )
      failed = true
    }
  }

  let uncaught = null
  const onUncaught = (error) => {
    uncaught = error
  }
  process.once('uncaughtException', onUncaught)
  try {
    await Promise.race([
      grade(
        {
          grader: join(repo, 'evals/graders/replay.mjs'),
          dir: join(repo, 'evals/tasks/replay-210-layout-in-sidebar-main'),
        },
        { tree: join(scratch, 'missing-tree') },
      ),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ])
  } catch {
    // Rejecting the promise is the desired behaviour.
  } finally {
    process.removeListener('uncaughtException', onUncaught)
  }
  if (uncaught) {
    console.error(
      'FAIL: grade() emitted an uncaught spawn error event:',
      uncaught.code,
      uncaught.message,
    )
    failed = true
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
