// One task's setup and grading, for the eval runner (eng-pipeline#131), so it reads the task format
// through evals/lib/tasks.mjs rather than a second implementation of it.
//
//   node evals/task.mjs start <id> --tree <dir> [--git <repo>]
//   node evals/task.mjs restore <id> --tree <dir> [--arm <commit>] [--git <repo>]
//   node evals/task.mjs grade <id> --tree <dir>
//
// `start` lays the task's start into a tree that holds the arm commit, `restore` writes its hidden
// tests back before grading, and `grade` runs its grader on the tree, passes its output through, and
// exits with its code. `--git` is the repository that holds the replayed merges and the arm, by
// default the one this file is in; `--arm` is the arm commit, by default that repository's HEAD.
// `--tasks` reads another task folder, as the tests do.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  defaultTasksDir,
  grade,
  layStart,
  readTask,
  restoreHidden,
  TaskError,
} from './lib/tasks.mjs'

const usage =
  'Usage: node evals/task.mjs start|restore|grade <id> --tree <dir> [--arm <commit>] [--git <repo>]'

function gitOut(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new TaskError(`git ${args.join(' ')}: ${result.stderr.trim()}`)
  return result.stdout.trim()
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      tree: { type: 'string' },
      arm: { type: 'string' },
      git: { type: 'string' },
      tasks: { type: 'string' },
    },
  })
  const [command, id] = positionals
  if (!['start', 'restore', 'grade'].includes(command) || !id || !values.tree) {
    console.error(usage)
    process.exit(2)
  }
  const task = readTask(resolve(values.tasks ?? defaultTasksDir), id)
  const tree = resolve(values.tree)
  const git = resolve(values.git ?? gitOut(defaultTasksDir, 'rev-parse', '--show-toplevel'))

  if (command === 'start') {
    layStart(task, { tree, git })
  } else if (command === 'restore') {
    const arm = gitOut(git, 'rev-parse', '--verify', `${values.arm ?? 'HEAD'}^{commit}`)
    await restoreHidden(task, { tree, arm, git })
  } else {
    const result = await grade(task, { tree })
    process.stdout.write(result.output)
    // Not process.exit, which drops what a piped write has not sent yet, on macOS and Linux alike.
    process.exitCode = result.code
  }
}

try {
  await main()
} catch (error) {
  if (!(error instanceof TaskError)) throw error
  console.error(error.message)
  process.exit(1)
}
