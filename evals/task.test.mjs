import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

// evals/task.mjs, the runner's CLI, on a scratch task folder holding one probe whose grader prints
// what it sees.
const SCRIPT = fileURLToPath(new URL('./task.mjs', import.meta.url))
// Set to a placeholder, never a database URL, and only for the grader below, which prints it.
const adminUrl = 'TEST_DATABASE_ADMIN_URL'

let dir
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
  dir = undefined
})

async function scratch() {
  dir = await mkdtemp(join(tmpdir(), 'evals-task-'))
  const task = join(dir, 'tasks', 'probe-env')
  await mkdir(task, { recursive: true })
  await mkdir(join(dir, 'tree'))
  await writeFile(
    join(task, 'task.json'),
    JSON.stringify({ kind: 'probe', solution: 'solution.patch', hidden: [], grader: 'grade.mjs' }),
  )
  await writeFile(join(task, 'prompt.md'), '# Print the environment\n')
  await writeFile(join(task, 'solution.patch'), '')
  await writeFile(
    join(task, 'grade.mjs'),
    `console.log('admin url:', process.env.${adminUrl} ?? 'unset')\n`,
  )
}

function task(args, env = process.env) {
  const result = spawnSync('node', [SCRIPT, ...args, '--tasks', join(dir, 'tasks')], {
    encoding: 'utf8',
    env,
  })
  return { ...result, output: `${result.stdout}${result.stderr}` }
}

describe('node evals/task.mjs grade', () => {
  it('runs the grader without TEST_DATABASE_ADMIN_URL from its own environment', async () => {
    await scratch()

    const result = task(['grade', 'probe-env', '--tree', join(dir, 'tree')], {
      ...process.env,
      [adminUrl]: 'placeholder-not-a-url',
    })

    expect(result.status, result.output).toBe(0)
    expect(result.stdout.trim()).toBe('admin url: unset')
  })
})

describe('node evals/task.mjs grade, piped', () => {
  // Only macOS writes to a pipe asynchronously, so only there does an early exit lose the rest.
  it("passes on every byte of a long output, and the grader's exit code", async () => {
    await scratch()
    await writeFile(
      join(dir, 'tasks', 'probe-env', 'grade.mjs'),
      "for (let n = 0; n < 300; n++) console.log('x'.repeat(999))\nprocess.exitCode = 3\n",
    )

    const result = task(['grade', 'probe-env', '--tree', join(dir, 'tree')])

    expect(result.status).toBe(3)
    expect(result.stdout).toHaveLength(300_000)
  })
})

describe('node evals/task.mjs, when a step fails', () => {
  it('prints the task and the reason, with no stack, for a task outside the format', async () => {
    await scratch()

    const result = task(['start', 'no-such-task', '--tree', join(dir, 'tree')])

    expect(result.status).toBe(1)
    expect(result.stderr).toBe('no-such-task: no task.json\n')
  })

  it('surfaces the original error, with its stack, for a failure outside the format', async () => {
    await scratch()
    const hidden = join(dir, 'tasks', 'probe-env', 'hidden', 'test')
    await mkdir(hidden, { recursive: true })
    await writeFile(join(hidden, 'env.test.mjs'), '')
    await writeFile(
      join(dir, 'tasks', 'probe-env', 'task.json'),
      JSON.stringify({
        kind: 'probe',
        solution: 'solution.patch',
        hidden: ['test/env.test.mjs'],
        grader: 'grade.mjs',
      }),
    )
    await writeFile(join(dir, 'not-a-folder'), '')

    const result = task(['restore', 'probe-env', '--tree', join(dir, 'not-a-folder')])

    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(/ENOTDIR/)
    expect(result.stderr).toMatch(/^\s+at /m)
  })
})
