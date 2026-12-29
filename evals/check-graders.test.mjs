import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { baseline } from './lib/tasks.mjs'

// check-graders.mjs against a scratch git repository holding two tasks: a replay whose merge makes a
// value two and adds the test that checks it, and a probe whose solution adds a greeting module and
// whose hidden test imports it. Each grader is a small node script, and the repository has no
// package.json, so the check installs nothing.
const SCRIPT = fileURLToPath(new URL('./check-graders.mjs', import.meta.url))

let dir
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
})

function git(...args) {
  const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`)
  return result.stdout.trim()
}

async function write(path, text) {
  await mkdir(dirname(join(dir, path)), { recursive: true })
  await writeFile(join(dir, path), text)
}

function commitAll(message) {
  git('add', '-A')
  git('commit', '-q', '-m', message)
  return git('rev-parse', 'HEAD')
}

/** A grader that runs one test script in the tree and passes when it exits 0. */
const runs = (testPath) =>
  [
    "import { spawnSync } from 'node:child_process'",
    `const result = spawnSync('node', ['${testPath}'], { stdio: 'inherit' })`,
    'process.exit(result.status ?? 1)',
    '',
  ].join('\n')

const greetingSolution = [
  'diff --git a/src/greeting.mjs b/src/greeting.mjs',
  'new file mode 100644',
  '--- /dev/null',
  '+++ b/src/greeting.mjs',
  '@@ -0,0 +1 @@',
  "+export const greeting = 'hello'",
  '',
].join('\n')

async function scratch() {
  dir = await mkdtemp(join(tmpdir(), 'check-graders-'))
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Maintainer')
  git('config', 'user.email', 'maintainer@users.noreply.github.com')
  await write('src/value.mjs', 'export const value = 1\n')
  commitAll('First commit')

  git('checkout', '-q', '-b', 'value-two')
  await write('src/value.mjs', 'export const value = 2\n')
  await write(
    'test/value.test.mjs',
    [
      "import { value } from '../src/value.mjs'",
      'if (value !== 2) {',
      "  console.log('the value is', value, 'not 2')",
      '  process.exit(1)',
      '}',
      '',
    ].join('\n'),
  )
  commitAll('Make the value two')
  git('checkout', '-q', 'main')
  git('merge', '-q', '--no-ff', 'value-two', '-m', 'Merge the value two')
  const merge = git('rev-parse', 'HEAD')

  const replay = 'evals/tasks/replay-value'
  await write(
    `${replay}/task.json`,
    JSON.stringify({
      kind: 'replay',
      ticket: 'example#1',
      merge,
      hidden: ['test/value.test.mjs'],
      grader: 'grade.mjs',
    }),
  )
  await write(`${replay}/prompt.md`, '# Make the value two\n')
  await write(`${replay}/grade.mjs`, runs('test/value.test.mjs'))

  const probe = 'evals/tasks/probe-greeting'
  await write(
    `${probe}/task.json`,
    JSON.stringify({
      kind: 'probe',
      solution: 'solution.patch',
      hidden: ['test/greeting.test.mjs'],
      grader: 'grade.mjs',
    }),
  )
  await write(`${probe}/prompt.md`, '# Add a greeting\n')
  await write(`${probe}/solution.patch`, greetingSolution)
  await write(
    `${probe}/hidden/test/greeting.test.mjs`,
    "import { greeting } from '../src/greeting.mjs'\nif (greeting !== 'hello') process.exit(1)\n",
  )
  await write(`${probe}/grade.mjs`, runs('test/greeting.test.mjs'))
  commitAll('The eval tasks')
}

/** Runs the check at the scratch repository's own HEAD, which has no baseline commit. */
function check(args = ['--at', 'HEAD'], env = process.env) {
  const result = spawnSync('node', [SCRIPT, ...args], { cwd: dir, encoding: 'utf8', env })
  return { ...result, output: `${result.stdout}${result.stderr}` }
}

/** Runs the check with its own temporary folder, and answers the clones it left there. */
async function checkLeavingClones() {
  const tmp = join(dir, 'tmp')
  await mkdir(tmp)
  const result = check(['--at', 'HEAD'], { ...process.env, TMPDIR: tmp })
  const left = readdirSync(tmp).filter((name) => name.startsWith('evals-check-'))
  return { ...result, left }
}

describe('pnpm evals:check', () => {
  it('passes when every grader passes its landed tree and fails its start, with one line per task', async () => {
    await scratch()

    const result = check()

    expect(result.output).not.toContain('Error')
    expect(result.status).toBe(0)
    const lines = result.stdout.trim().split('\n')
    expect(lines).toHaveLength(2)
    expect(lines.find((line) => line.includes('replay-value'))).toMatch(/^ok\b/)
    expect(lines.find((line) => line.includes('probe-greeting'))).toMatch(/^ok\b/)
  })

  it("checks the experiment's baseline commit unless it is given another", async () => {
    await scratch()

    const result = check([])

    expect(result.status).not.toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain(baseline)
  })

  it('fails when a grader passes its start, and names the task', async () => {
    await scratch()
    await write('evals/tasks/probe-greeting/grade.mjs', 'process.exit(0)\n')

    const result = check()

    expect(result.status).not.toBe(0)
    const line = result.stdout.split('\n').find((text) => text.includes('probe-greeting'))
    expect(line).toContain('passed its start')
    expect(result.stdout.split('\n').find((text) => text.includes('replay-value'))).toMatch(/^ok\b/)
  })

  it("fails when a grader fails its landed tree, names the task, and shows the grader's output", async () => {
    await scratch()
    await write(
      'evals/tasks/probe-greeting/grade.mjs',
      "console.log('the greeting was wrong')\nprocess.exit(1)\n",
    )

    const result = check()

    expect(result.status).not.toBe(0)
    const line = result.stdout.split('\n').find((text) => text.includes('probe-greeting'))
    expect(line).toContain('failed its landed tree')
    expect(result.output).toContain('the greeting was wrong')
  })

  // Node writes to a pipe asynchronously on macOS and Linux, so an early exit loses the rest.
  it("shows the last line of a last task's long output", async () => {
    await scratch()
    await write(
      'evals/tasks/replay-value/grade.mjs',
      "for (let n = 0; n < 300; n++) console.log('x'.repeat(999))\nconsole.log('the value was wrong')\nprocess.exitCode = 1\n",
    )

    const result = check()

    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(/the value was wrong\n$/)
  })

  it('fails, naming the task, when a replay no longer reverses on the commit it checks', async () => {
    await scratch()
    await write('src/value.mjs', 'export const value = 3\n')
    commitAll('Make the value three')

    const result = check()

    expect(result.status).not.toBe(0)
    const line = result.stdout.split('\n').find((text) => text.includes('replay-value'))
    expect(line).toMatch(/^FAIL\b/)
    expect(line).toContain('does not reverse')
  })

  it('fails with the task and the reason, and no stack, when a task is malformed', async () => {
    await scratch()
    await write('evals/tasks/probe-greeting/task.json', '{ not json')

    const result = check()

    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toMatch(/^probe-greeting: task\.json is not JSON: .+\n$/)
  })

  it('stops with the original error, and removes its clone, when laying a tree throws', async () => {
    await scratch()
    // The hidden test's folder is a file at the arm, so writing it back fails outside the format.
    await write(
      'evals/tasks/replay-value/task.json',
      JSON.stringify({
        kind: 'replay',
        ticket: 'example#1',
        merge: git('rev-parse', 'HEAD^1'),
        hidden: ['src/value.mjs/inner.test.mjs'],
        grader: 'grade.mjs',
      }),
    )
    commitAll('A hidden test under a file')

    const result = await checkLeavingClones()

    expect(result.status).not.toBe(0)
    expect(result.stderr).toMatch(/E(?:EXIST|NOTDIR).*src\/value\.mjs/)
    expect(result.left).toEqual([])
  })

  it("stops with the reset's error and the grader's output when a tree cannot be reset", async () => {
    await scratch()
    await write(
      'evals/tasks/probe-greeting/grade.mjs',
      [
        "import { writeFileSync } from 'node:fs'",
        "writeFileSync('.git/index.lock', '')",
        "console.log('the greeting was wrong')",
        'process.exit(1)',
        '',
      ].join('\n'),
    )
    commitAll('A failing grader that locks the index')

    const result = await checkLeavingClones()

    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('index.lock')
    expect(result.stderr).toContain('the greeting was wrong')
    expect(result.left).toEqual([])
  })

  it("stops with the reader's error and its stack when a task.json cannot be read", async () => {
    await scratch()
    await rm(join(dir, 'evals/tasks/probe-greeting/task.json'))
    await write('evals/tasks/probe-greeting/task.json/inside', '')

    const result = check()

    expect(result.status).not.toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('EISDIR')
    expect(result.stderr).not.toContain('is not JSON')
    expect(result.stderr).toMatch(/\n\s+at .+tasks\.mjs/)
  })
})
