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
