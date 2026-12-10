import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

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

function check(args = []) {
  const result = spawnSync('node', [SCRIPT, ...args], { cwd: dir, encoding: 'utf8' })
  return { ...result, output: `${result.stdout}${result.stderr}` }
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
})
