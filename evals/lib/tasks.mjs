// The eval task set's format, and the one implementation of it that the validity check
// (evals/check-graders.mjs) and the runner's CLI (evals/task.mjs) share.
//
// A task is a folder, evals/tasks/<id>/, holding:
//
// - `prompt.md`: what the agent is asked, word for word.
// - `task.json`: `kind`, `hidden`, `grader`, and the fields of its kind below.
//   - `hidden`: the test files, by repository path, that the agent's start lacks or holds an older
//     version of, and that are written back into the tree before it is graded.
//   - `grader`: `"replay"` for the shared replay grader (evals/graders/replay.mjs), or the name of
//     a script in the task's folder, such as `"grade.mjs"`.
// - Per kind:
//   - `"replay"`, a ticket that landed: `ticket` (`stillstats#<n>`), `merge`, the full SHA of the
//     pull request's merge commit, and `start`, an optional patch file in the folder. The start is
//     the arm commit with the merge's whole diff (`git diff <merge>^1 <merge>`, review docs
//     included) reversed, or, when the task names a `start`, the arm commit with that patch applied
//     in its place: the reversal rebuilt by hand once later commits edit the merge's lines, with
//     `merge` kept as the record of what landed. The landed tree is the arm commit as it is. A
//     hidden test is written back from the arm commit (`git show <arm>:<path>`), so an arm whose
//     own commits changed that file grades against its version.
//   - `"probe"`, a task written for the eval: `solution`, a patch file in the folder, and `start`,
//     an optional one. The start is the arm commit with `start` applied; the landed tree is the
//     start with `solution` applied. A hidden test is copied from the task's `hidden/` folder,
//     which holds the files of `hidden` at their repository paths and nothing else.
//
// Every step works on a tree: a directory holding the arm commit's files, a git repository or not.
// A grader runs as `node <grader> <task folder>` with the tree as its working directory, and passes
// when it exits 0. The arm commit and the repository it is read from are the caller's: the runner
// passes its arm, and the validity check passes the commit it checks.
//
// The set is written for one arm, the experiment's `baseline` below, and for the arms cut from it.
// `main` moves on, and a replay's start stops applying there once later commits edit the same lines.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { devNull } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The shared replay grader, run for a task whose `grader` is `"replay"`. */
export const replayGrader = fileURLToPath(new URL('../graders/replay.mjs', import.meta.url))

/** The commit the experiment starts from, as recorded on stillstats#251. */
export const baseline = '3b0c19793d3f413f5263471c6d890cc7555079a3'

/** The task set in this repository. */
export const defaultTasksDir = fileURLToPath(new URL('../tasks/', import.meta.url))

const kinds = new Set(['replay', 'probe'])

/** A task's setup or format failed; the message says which task and why. */
export class TaskError extends Error {}

function fail(id, message) {
  throw new TaskError(`${id}: ${message}`)
}

function isRepoPath(path) {
  return (
    typeof path === 'string' &&
    path !== '' &&
    !path.startsWith('/') &&
    !path.split('/').some((part) => part === '..' || part === '.' || part === '')
  )
}

function filesUnder(root) {
  if (!existsSync(root)) return []
  return readdirSync(root, { recursive: true })
    .map((name) => join(root, String(name)))
    .filter((path) => statSync(path).isFile())
    .map((path) => relative(root, path).split(sep).join('/'))
}

function taskFile(id, dir, name, field) {
  if (typeof name !== 'string' || name.includes('/') || name === '') {
    fail(id, `\`${field}\` names a file in the task's folder`)
  }
  const path = join(dir, name)
  if (!existsSync(path)) fail(id, `\`${field}\` names ${name}, which the task's folder lacks`)
  return path
}

/**
 * Reads one task folder and checks it against the format above. Throws a TaskError naming the task
 * and the first thing wrong with it.
 */
export function readTask(tasksDir, id) {
  const dir = resolve(tasksDir, id)
  const jsonPath = join(dir, 'task.json')
  if (!existsSync(jsonPath)) fail(id, 'no task.json')
  // A task.json that cannot be read throws the reader's own error, outside the format.
  const text = readFileSync(jsonPath, 'utf8')
  let json
  try {
    json = JSON.parse(text)
  } catch (error) {
    fail(id, `task.json is not JSON: ${error.message}`)
  }
  if (!existsSync(join(dir, 'prompt.md'))) fail(id, 'no prompt.md')
  if (!kinds.has(json.kind)) fail(id, '`kind` is "replay" or "probe"')
  if (!Array.isArray(json.hidden) || !json.hidden.every(isRepoPath)) {
    fail(id, '`hidden` is a list of repository paths')
  }
  const grader = json.grader === 'replay' ? replayGrader : taskFile(id, dir, json.grader, 'grader')
  const start = json.start === undefined ? undefined : taskFile(id, dir, json.start, 'start')
  const task = { id, dir, kind: json.kind, hidden: json.hidden, grader, start }

  if (json.kind === 'replay') {
    if (typeof json.ticket !== 'string' || !/^[\w-]+#\d+$/.test(json.ticket)) {
      fail(id, '`ticket` is a reference such as stillstats#279')
    }
    if (typeof json.merge !== 'string' || !/^[0-9a-f]{40}$/.test(json.merge)) {
      fail(id, "`merge` is the merge commit's full SHA")
    }
    if (json.grader === 'replay' && json.hidden.length === 0) {
      fail(id, 'the replay grader runs the hidden tests, and `hidden` is empty')
    }
    return { ...task, ticket: json.ticket, merge: json.merge }
  }

  const solution = taskFile(id, dir, json.solution, 'solution')
  const held = filesUnder(join(dir, 'hidden')).sort()
  const listed = [...json.hidden].sort()
  if (held.join('\n') !== listed.join('\n')) {
    fail(id, `\`hidden\` lists ${listed.join(', ')}, and hidden/ holds ${held.join(', ')}`)
  }
  return { ...task, solution }
}

/** Every task in the folder, in name order, or the ones named. */
export function readTasks(tasksDir, ids) {
  const names =
    ids && ids.length > 0
      ? ids
      : readdirSync(tasksDir, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort()
  return names.map((id) => readTask(tasksDir, id))
}

function gitIn(cwd, args, input) {
  return spawnSync('git', args, {
    cwd,
    input,
    maxBuffer: 512 * 1024 * 1024,
    // Never reach a repository above the tree, which would apply a patch relative to its root.
    env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(resolve(cwd)) },
  })
}

function applyPatch(task, tree, patch, { reverse = false, what }) {
  const args = ['apply', '--binary', '--whitespace=nowarn', ...(reverse ? ['-R'] : [])]
  const result = gitIn(tree, [...args, '-'], patch)
  if (result.status !== 0) {
    fail(task.id, `${what}:\n${String(result.stderr).trim()}`)
  }
}

function mergeDiff(task, git) {
  if (!git) fail(task.id, 'a replay needs the repository that holds its merge (--git)')
  const result = gitIn(git, ['diff', '--binary', `${task.merge}^1`, task.merge])
  if (result.status !== 0) {
    fail(task.id, `the merge ${task.merge} is not in ${git}: ${String(result.stderr).trim()}`)
  }
  return result.stdout
}

/**
 * Lays the task's start into a tree that holds the arm commit: its start patch applied when it
 * names one, or else a replay's merge reversed. Refuses when the patch or the reversal does not
 * apply.
 */
export function layStart(task, { tree, git }) {
  if (task.kind === 'replay' && !task.start) {
    applyPatch(task, tree, mergeDiff(task, git), {
      reverse: true,
      what: `the diff of ${task.ticket}'s merge ${task.merge.slice(0, 12)} does not reverse on this tree`,
    })
  } else if (task.start) {
    applyPatch(task, tree, readFileSync(task.start), {
      what: 'its start patch does not apply on this tree',
    })
  }
}

/**
 * Lays the task's landed tree into a tree that holds the arm commit: the arm itself for a replay,
 * and the start with the solution applied for a probe. The hidden tests are written back after.
 */
export function layLanded(task, { tree, git }) {
  if (task.kind === 'probe') {
    layStart(task, { tree, git })
    applyPatch(task, tree, readFileSync(task.solution), {
      what: 'its solution patch does not apply on its start',
    })
  }
}

/**
 * Writes the task's hidden tests into the tree, over whatever the agent left at those paths: a
 * replay's from the arm commit in `git`, a probe's from its hidden/ folder.
 */
export async function restoreHidden(task, { tree, arm, git }) {
  for (const path of task.hidden) {
    const target = join(tree, path)
    await mkdir(dirname(target), { recursive: true })
    if (task.kind === 'probe') {
      await copyFile(join(task.dir, 'hidden', path), target)
      continue
    }
    if (!arm || !git) fail(task.id, 'a replay writes its hidden tests from the arm (--arm, --git)')
    const shown = gitIn(git, ['show', `${arm}:${path}`])
    if (shown.status !== 0) fail(task.id, `the arm ${arm} holds no ${path}`)
    await writeFile(target, shown.stdout)
  }
}

/**
 * Runs the task's grader on the tree. Resolves with whether it passed, its exit code, and its
 * standard output and error together, in the order it wrote them. The grader never sees
 * TEST_DATABASE_ADMIN_URL: with it set, the test database setup drops a database another run is
 * using. It reads an empty list of private terms, as the machine's own list is no part of the tree
 * and changes over time, so the same tree could pass one day and fail the next.
 */
export function grade(task, { tree }) {
  const { TEST_DATABASE_ADMIN_URL: _, ...env } = process.env
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [task.grader, task.dir], {
      cwd: tree,
      env: { ...env, PRIVATE_TERMS_FILE: devNull },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const chunks = []
    child.stdout.on('data', (chunk) => chunks.push(chunk))
    child.stderr.on('data', (chunk) => chunks.push(chunk))
    child.on('close', (code, signal) => {
      const exit = code ?? (signal ? 1 : 0)
      resolvePromise({ pass: exit === 0, code: exit, output: Buffer.concat(chunks).toString() })
    })
  })
}
