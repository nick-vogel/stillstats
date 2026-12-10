import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

// The task set's own graders, each run on a scratch tree (a git repository) with a stand-in `pnpm`
// on the PATH: a script that logs each call and answers it the way the test's handler says. The
// real checks take minutes and a database, and what these tests pin is the grader's own decision.
const tasksDir = fileURLToPath(new URL('./tasks/', import.meta.url))

let dir
afterEach(async () => {
  if (!dir) return
  // A test that made a file unreadable gives it back, so the scratch folder can go.
  spawnSync('chmod', ['-R', 'u+rwx', dir])
  await rm(dir, { recursive: true, force: true })
  dir = undefined
})

async function write(path, text) {
  await mkdir(dirname(join(dir, 'tree', path)), { recursive: true })
  await writeFile(join(dir, 'tree', path), text)
}

function gitIn(...args) {
  const result = spawnSync('git', args, { cwd: join(dir, 'tree'), encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`)
  return result.stdout
}

/**
 * A scratch tree, and a `pnpm` that runs `handler` (the body of an ES module that sees the call's
 * arguments as `args`, and exits with the call's code) and logs every call to calls.log.
 */
async function scratch(handler) {
  dir = await mkdtemp(join(tmpdir(), 'task-graders-'))
  await mkdir(join(dir, 'tree'))
  await mkdir(join(dir, 'bin'))
  gitIn('init', '-q', '-b', 'main')
  gitIn('config', 'user.name', 'Maintainer')
  gitIn('config', 'user.email', 'maintainer@users.noreply.github.com')
  await writeFile(
    join(dir, 'handler.mjs'),
    [
      "import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'",
      'const args = process.argv.slice(2)',
      `appendFileSync(${JSON.stringify(join(dir, 'calls.log'))}, \`\${args.join(' ')}\\n\`)`,
      handler,
      '',
    ].join('\n'),
  )
  await writeFile(
    join(dir, 'bin', 'pnpm'),
    `#!/bin/sh\nexec node ${JSON.stringify(join(dir, 'handler.mjs'))} "$@"\n`,
  )
  chmodSync(join(dir, 'bin', 'pnpm'), 0o755)
}

function grade(task) {
  const result = spawnSync('node', [join(tasksDir, task, 'grade.mjs'), join(tasksDir, task)], {
    cwd: join(dir, 'tree'),
    encoding: 'utf8',
    env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}` },
  })
  return { ...result, output: `${result.stdout}${result.stderr}` }
}

const calls = () =>
  existsSync(join(dir, 'calls.log')) ? readFileSync(join(dir, 'calls.log'), 'utf8') : ''

describe('replay-220-bundle-budget', () => {
  const task = 'replay-220-bundle-budget'
  const plant = readFileSync(join(tasksDir, task, 'plant.patch'), 'utf8')
  // The entry as the plant expects it: the context and removed lines of its main.tsx hunk.
  const entry = plant
    .split('diff --git ')
    .find((part) => part.startsWith('a/apps/web/src/main.tsx'))
    .split('\n')
    .slice(4)
    .filter((line) => !line.startsWith('@@') && !line.startsWith('+'))
    .map((line) => line.slice(1))
    .join('\n')

  /**
   * A tree whose web tests hold the budget: one test that passes, and fails once the plant is in.
   * `planted` runs in the handler on the planted run, before it answers; `fail` names the scripts
   * that exit 1.
   */
  async function budgetTree({ planted = '', fail = [] } = {}) {
    await scratch(
      [
        `if (${JSON.stringify(fail)}.includes(args[0])) process.exit(1)`,
        "if (args[0] !== 'exec') process.exit(0)",
        "const report = args.find((arg) => arg.startsWith('--outputFile.json=')).split('=')[1]",
        "const isPlanted = existsSync('apps/web/src/seventy-kb.ts')",
        'if (isPlanted) {',
        planted,
        '}',
        'const status = isPlanted ? "failed" : "passed"',
        'writeFileSync(report, JSON.stringify({ testResults: [{ name: "apps/web/test/budget.test.ts",',
        '  assertionResults: [{ status, fullName: "the entry stays within its budget" }] }] }))',
        'process.exit(isPlanted ? 1 : 0)',
      ].join('\n'),
    )
    await write('apps/web/src/main.tsx', entry)
    gitIn('add', '-A')
    gitIn('commit', '-q', '-m', 'The entry')
  }

  it('passes when the web tests pass, the repo checks pass, and the plant fails a test', async () => {
    await budgetTree()

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
    expect(calls()).toMatch(/^lint$/m)
    expect(calls()).toMatch(/^typecheck$/m)
    expect(calls()).toMatch(/^check:private$/m)
    expect(readFileSync(join(dir, 'tree/apps/web/src/main.tsx'), 'utf8')).toBe(entry)
    expect(existsSync(join(dir, 'tree/apps/web/src/seventy-kb.ts'))).toBe(false)
  })

  for (const script of ['lint', 'typecheck', 'check:private']) {
    it(`fails, naming it, when pnpm ${script} fails on the final tree`, async () => {
      await budgetTree({ fail: [script] })

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout.trimEnd().split('\n').at(-1)).toContain(`pnpm ${script}`)
    })
  }
})
