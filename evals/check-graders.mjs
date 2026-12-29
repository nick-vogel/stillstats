// The grader validity check: `pnpm evals:check`. Each task's grader must pass the task's landed tree
// and fail its start, both with the hidden tests written back, or it cannot tell a solved task from
// an unsolved one. Prints one line per task on standard output and each failing grader's output on
// standard error, and exits 1 when any task fails.
//
//   node evals/check-graders.mjs [--at <commit>] [--tasks <dir>] [--task <id>]...
//
// It works in one local clone of this repository at `--at` (by default the experiment's baseline, in
// evals/lib/tasks.mjs), with no remote, from which it removes evals/ as the runner does. It installs
// the clone's packages once, and copies in the gitignored Fontshare fonts when this checkout has
// them. Between trees it resets the clone, keeping what git ignores, such as node_modules. It never
// sets TEST_DATABASE_ADMIN_URL, and grade() in evals/lib/tasks.mjs clears it for the graders, so the
// test database setup never drops a database another run is using.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  baseline,
  grade,
  layLanded,
  layStart,
  readTasks,
  restoreHidden,
  TaskError,
} from './lib/tasks.mjs'

const fonts = 'packages/visual-system/fonts'

function run(command, args, cwd, { quiet = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    // Progress goes to standard error, so standard output holds the task lines only.
    stdio: quiet ? 'pipe' : ['ignore', process.stderr, process.stderr],
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}\n${result.stderr ?? ''}`)
  }
  return (result.stdout ?? '').trim()
}

const git = (cwd, ...args) => run('git', args, cwd, { quiet: true })

/** A clone of `source` at `at`, with no remote and no evals/, ready for its first tree. */
function cloneAt(source, at) {
  const parent = mkdtempSync(join(tmpdir(), 'evals-check-'))
  const clone = join(parent, 'tree')
  // A clone from a local path copies every object, so `at` is there even when no branch holds it.
  git(parent, 'clone', '-q', '--no-checkout', source, clone)
  git(clone, 'checkout', '-q', '--detach', at)
  git(clone, 'remote', 'remove', 'origin')
  if (existsSync(join(clone, 'evals'))) {
    git(clone, 'rm', '-r', '-q', 'evals')
    git(
      clone,
      '-c',
      'user.name=evals',
      '-c',
      'user.email=evals@users.noreply.github.com',
      'commit',
      '-q',
      '--no-verify',
      '-m',
      'Remove the eval task set',
    )
  }
  if (existsSync(join(clone, 'pnpm-lock.yaml'))) {
    run('pnpm', ['install', '--frozen-lockfile'], clone)
  }
  const sourceFonts = join(source, fonts)
  if (existsSync(sourceFonts)) {
    for (const name of readdirSync(sourceFonts)) {
      const target = join(clone, fonts, name)
      if (!existsSync(target)) copyFileSync(join(sourceFonts, name), target)
    }
  }
  return { parent, clone }
}

/** Puts the clone back at its commit, keeping what git ignores. */
function reset(clone) {
  git(clone, 'reset', '-q', '--hard', 'HEAD')
  git(clone, 'clean', '-fdq')
}

/**
 * Lays one tree, writes the hidden tests back, grades it, and resets. A reset that fails stops the
 * check with its own error and with what it would otherwise hide: the error laying the tree threw,
 * or the grader's output.
 */
async function gradeTree(task, lay, { clone, arm, source }) {
  let result
  let thrown
  try {
    lay(task, { tree: clone, git: source })
    await restoreHidden(task, { tree: clone, arm, git: source })
    result = await grade(task, { tree: clone })
  } catch (error) {
    if (error instanceof TaskError) result = { error: error.message.replace(`${task.id}: `, '') }
    else thrown = error
  }
  try {
    reset(clone)
  } catch (resetError) {
    const before = thrown ? (thrown.stack ?? String(thrown)) : (result.error ?? result.output)
    throw new Error(
      `${task.id}: ${resetError.message.trim()}\nbefore the reset:\n${indent(before)}`,
    )
  }
  if (thrown) throw thrown
  return result
}

/** The last line a grader wrote, which says why it passed or failed. */
function lastLine({ output = '' }) {
  return (
    output
      .trimEnd()
      .split('\n')
      .at(-1)
      // biome-ignore lint/suspicious/noControlCharactersInRegex: terminal colour codes.
      ?.replace(/\u001b\[[0-9;]*m/g, '')
      .trim() ?? ''
  )
}

function indent(text) {
  return text
    .trimEnd()
    .split('\n')
    .map((line) => `    ${line}`)
    .join('\n')
}

async function main() {
  const { values } = parseArgs({
    options: {
      at: { type: 'string', default: baseline },
      tasks: { type: 'string' },
      task: { type: 'string', multiple: true },
    },
  })
  const source = git(process.cwd(), 'rev-parse', '--show-toplevel')
  const arm = git(source, 'rev-parse', '--verify', `${values.at}^{commit}`)
  const tasksDir = resolve(values.tasks ?? join(source, 'evals/tasks'))
  let tasks
  try {
    tasks = readTasks(tasksDir, values.task)
  } catch (error) {
    if (!(error instanceof TaskError)) throw error
    console.error(error.message)
    process.exit(1)
  }

  console.error(`Checking ${tasks.length} graders at ${arm}`)
  const { parent, clone } = cloneAt(source, arm)
  let failed = 0
  try {
    for (const task of tasks) {
      const began = Date.now()
      const landed = await gradeTree(task, layLanded, { clone, arm, source })
      const start = await gradeTree(task, layStart, { clone, arm, source })
      const seconds = Math.round((Date.now() - began) / 1000)

      const problems = []
      if (landed.error) problems.push(`its landed tree could not be laid: ${landed.error}`)
      else if (!landed.pass) problems.push(`failed its landed tree (exit ${landed.code})`)
      if (start.error) problems.push(`its start could not be laid: ${start.error}`)
      else if (start.pass) problems.push('passed its start')

      if (problems.length === 0) {
        console.log(`ok    ${task.id}: passes its landed tree, fails its start (${seconds}s)`)
        console.error(`${task.id}, the grader's last word on its landed tree: ${lastLine(landed)}`)
        console.error(`${task.id}, the grader's last word on its start: ${lastLine(start)}`)
        continue
      }
      failed += 1
      console.log(`FAIL  ${task.id}: ${problems.join('; ')} (${seconds}s)`)
      if (landed.output !== undefined && !landed.pass) {
        console.error(`${task.id}, the grader on its landed tree:\n${indent(landed.output)}`)
      }
      if (start.output !== undefined && start.pass) {
        console.error(`${task.id}, the grader on its start:\n${indent(start.output)}`)
      }
    }
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
  // Not process.exit, which drops what a piped write has not sent yet, on macOS and Linux alike.
  process.exitCode = failed === 0 ? 0 : 1
}

await main()
