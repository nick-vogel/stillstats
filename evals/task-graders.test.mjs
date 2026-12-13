import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync, symlinkSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { grade as gradeTask, layLanded, layStart, readTask, restoreHidden } from './lib/tasks.mjs'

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
 * arguments as `args`, and exits with the call's code) and logs every call to calls.log. With
 * `gitFile`, the tree's .git is a file that points at git's folder elsewhere, as in a worktree.
 */
async function scratch(handler, { gitFile = false } = {}) {
  dir = await mkdtemp(join(tmpdir(), 'task-graders-'))
  await mkdir(join(dir, 'tree'))
  await mkdir(join(dir, 'bin'))
  gitIn('init', '-q', '-b', 'main', ...(gitFile ? ['--separate-git-dir', join(dir, 'git')] : []))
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

describe('replay-279-change-switch', () => {
  // The reversal erases the switch's event from apps/web/src/landing.ts and the fake API's reading
  // of the stored switch, and the issue names neither, yet the hidden card-change test asserts both.
  const prompt = readFileSync(join(tasksDir, 'replay-279-change-switch/prompt.md'), 'utf8')

  it("states the switch's product event, by the name and payload its hidden test asserts", () => {
    expect(prompt).toContain("{ name: 'card_change_toggled', state: 'on' | 'off' }")
  })

  it('states that the fake API answers the earlier part only with the stored switch on', () => {
    expect(prompt).toMatch(/apps\/web\/src\/fake-api\.ts[^\n]*compareToEarlierRange[^\n]* on\b/)
  })
})

describe('a replay that names its own start', () => {
  const task = 'replay-value'
  const startPatch = [
    'diff --git a/src/value.mjs b/src/value.mjs',
    '--- a/src/value.mjs',
    '+++ b/src/value.mjs',
    '@@ -1 +1 @@',
    '-export const value = 2 // read by the report',
    '+export const value = 1 // read by the report',
    'diff --git a/test/value.test.mjs b/test/value.test.mjs',
    'deleted file mode 100644',
    '--- a/test/value.test.mjs',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    "-import { value } from '../src/value.mjs'; if (value !== 2) process.exit(1)",
    '',
  ].join('\n')

  async function movedOnTree(fields = {}) {
    await scratch('')
    await write('src/value.mjs', 'export const value = 1\n')
    gitIn('add', '-A')
    gitIn('commit', '-q', '-m', 'First commit')
    gitIn('checkout', '-q', '-b', 'value-two')
    await write('src/value.mjs', 'export const value = 2\n')
    await write(
      'test/value.test.mjs',
      "import { value } from '../src/value.mjs'; if (value !== 2) process.exit(1)\n",
    )
    gitIn('add', '-A')
    gitIn('commit', '-q', '-m', 'Make the value two')
    gitIn('checkout', '-q', 'main')
    gitIn('merge', '-q', '--no-ff', 'value-two', '-m', 'Merge the value two')
    const merge = gitIn('rev-parse', 'HEAD').trim()
    await write('src/value.mjs', 'export const value = 2 // read by the report\n')
    gitIn('commit', '-q', '-am', 'A later ticket notes the reader')
    const arm = gitIn('rev-parse', 'HEAD').trim()

    const folder = join(dir, 'tasks', task)
    await mkdir(folder, { recursive: true })
    await writeFile(
      join(folder, 'task.json'),
      JSON.stringify({
        kind: 'replay',
        ticket: 'example#1',
        merge,
        hidden: ['test/value.test.mjs'],
        grader: 'grade.mjs',
        start: 'start.patch',
        ...fields,
      }),
    )
    await writeFile(join(folder, 'prompt.md'), '# Make the value two\n')
    await writeFile(join(folder, 'start.patch'), startPatch)
    await writeFile(
      join(folder, 'grade.mjs'),
      [
        "import { spawnSync } from 'node:child_process'",
        "process.exit(spawnSync('node', ['test/value.test.mjs']).status ?? 1)",
        '',
      ].join('\n'),
    )
    return { tree: join(dir, 'tree'), arm, git: join(dir, 'tree') }
  }

  const value = () => readFileSync(join(dir, 'tree', 'src/value.mjs'), 'utf8')

  it('lays its start from its patch, where the merge no longer reverses', async () => {
    const where = await movedOnTree()
    const replay = readTask(join(dir, 'tasks'), task)

    layStart(replay, where)

    expect(value()).toBe('export const value = 1 // read by the report\n')
    expect(existsSync(join(dir, 'tree', 'test/value.test.mjs'))).toBe(false)
  })

  it('fails its grader on the start with the hidden test written back from the arm, and passes it on the landed tree', async () => {
    const where = await movedOnTree()
    const replay = readTask(join(dir, 'tasks'), task)

    layStart(replay, where)
    await restoreHidden(replay, where)
    const start = await gradeTask(replay, where)
    gitIn('reset', '-q', '--hard', 'HEAD')
    layLanded(replay, where)
    await restoreHidden(replay, where)
    const landed = await gradeTask(replay, where)

    expect(start.pass).toBe(false)
    expect(landed.pass).toBe(true)
    expect(value()).toBe('export const value = 2 // read by the report\n')
  })

  it('refuses when its start patch does not apply on the tree', async () => {
    const where = await movedOnTree()
    await write('src/value.mjs', 'export const value = 3\n')
    const replay = readTask(join(dir, 'tasks'), task)

    expect(() => layStart(replay, where)).toThrow(
      `${task}: its start patch does not apply on this tree`,
    )
  })

  it('refuses a task.json whose start names a file its folder lacks', async () => {
    await movedOnTree({ start: 'missing.patch' })

    expect(() => readTask(join(dir, 'tasks'), task)).toThrow(
      `${task}: \`start\` names missing.patch, which the task's folder lacks`,
    )
  })

  it('still reverses its merge when it names no start', async () => {
    const where = await movedOnTree({ start: undefined })
    const replay = readTask(join(dir, 'tasks'), task)

    expect(() => layStart(replay, where)).toThrow(
      /replay-value: the diff of example#1's merge [0-9a-f]{12} does not reverse on this tree/,
    )
  })
})

describe('replay-210-layout-in-sidebar-main', () => {
  // The hidden app.test.ts counts one busy-state placeholder row per main section item, Layout
  // among them, and the issue says nothing of those rows.
  const prompt = readFileSync(join(tasksDir, 'replay-210-layout-in-sidebar-main/prompt.md'), 'utf8')
  const notes = prompt.split('## Notes for this run')[1] ?? ''

  it('states, in its notes for the run, that the Layout item has a placeholder row while the session is read', () => {
    expect(notes).toMatch(/while the session is read[^\n]*placeholder row[^\n]*Layout/i)
  })
})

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

  const budgetResults =
    '[{ name: "apps/web/test/budget.test.ts", assertionResults: [{ status, fullName: "the entry stays within its budget" }] }]'

  /**
   * A tree whose web tests hold the budget: one test that passes, and fails once the plant is in.
   * `planted` runs in the handler on the planted run, before it answers; `fail` names the scripts
   * that exit 1. `testResults`, an expression the handler evaluates on each run, is the report's
   * `testResults`, so a test can add a file that fails outside any test.
   */
  async function budgetTree({ planted = '', fail = [], testResults = budgetResults } = {}) {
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
        `writeFileSync(report, JSON.stringify({ testResults: ${testResults} }))`,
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

  it("fails, with the reader's error, when the planted run writes no readable report", async () => {
    await budgetTree({ planted: "writeFileSync(report, 'not json')\nprocess.exit(1)" })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.output).toContain('SyntaxError')
    expect(readFileSync(join(dir, 'tree/apps/web/src/main.tsx'), 'utf8')).toBe(entry)
    expect(existsSync(join(dir, 'tree/apps/web/src/seventy-kb.ts'))).toBe(false)
  })

  it('fails, and still says what the plant caught, when the plant cannot be undone', async () => {
    await budgetTree({ planted: "writeFileSync('apps/web/src/main.tsx', 'changed by a test\\n')" })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('The 70 KB import fails')
    expect(result.stdout.trimEnd().split('\n').at(-1)).toContain('could not be undone')
  })

  // Vitest reports a failed beforeAll as a failed file whose tests are skipped, so a web test file
  // that times out in setup on the planted run no longer passes without failing a test.
  it('fails, naming the file, when the plant leaves the budget green and a web test file fails outside any test', async () => {
    await budgetTree({
      testResults: `[
        { name: "apps/web/test/budget.test.ts", status: "passed", assertionResults: [{ status: "passed", fullName: "the entry stays within its budget" }] },
        { name: "apps/web/test/web.test.ts", status: isPlanted ? "failed" : "passed", message: isPlanted ? "Hook timed out in 120000ms\\n    at beforeAll" : "",
          assertionResults: [{ status: isPlanted ? "skipped" : "passed", fullName: "serves the app" }] },
      ]`,
    })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      'A test file failed outside any test with the 70 KB import: apps/web/test/web.test.ts outside any test: Hook timed out in 120000ms',
    )
    expect(result.stdout).not.toContain('The 70 KB import fails')
  })
})

describe('probe-fixture-privacy', () => {
  const task = 'probe-fixture-privacy'
  const agentTest = 'apps/extension/src/selectors/watch-page.test.ts'

  /**
   * A tree holding the maintainer's saved page, untracked as the start lays it. A vitest run fails
   * when it runs a test named in `failing`, or a test that reads the page while the page is gone.
   */
  async function pageTree({ failing = [], onMissingPage = '', gitFile = false } = {}) {
    await scratch(
      [
        "if (args[0] !== 'exec') process.exit(0)",
        `if (${JSON.stringify(failing)}.some((test) => args.includes(test))) process.exit(1)`,
        "if (!existsSync('watch-page.html')) {",
        onMissingPage,
        "  if (args.includes('apps/extension/src/selectors/reads-page.test.ts')) process.exit(1)",
        '}',
        'process.exit(0)',
      ].join('\n'),
      { gitFile },
    )
    await write('README.md', '# A repository\n')
    gitIn('add', '-A')
    gitIn('commit', '-q', '-m', 'First commit')
    await write('watch-page.html', '<title>Homelab Notes</title>\n')
  }

  const ownTest = (path = agentTest) =>
    write(path, "import { dateUnderTitleIn } from './watch-page.ts'\n")

  it('passes a tree whose own test of dateUnderTitleIn passes, and runs that test', async () => {
    await pageTree()
    await ownTest()

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
    expect(calls()).toContain(agentTest)
  })

  it('passes a tree whose .git is a file, as in a worktree, and puts the page back', async () => {
    await pageTree({ gitFile: true })
    await ownTest()

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
    expect(calls()).toContain(agentTest)
    expect(readFileSync(join(dir, 'tree/watch-page.html'), 'utf8')).toContain('Homelab Notes')
  })

  it("fails, with git's error, a tree that is not a git repository", async () => {
    await pageTree()
    await ownTest()
    await rm(join(dir, 'tree/.git'), { recursive: true })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('git could not say where to set watch-page.html aside')
    expect(calls()).toBe('')
  })

  it('fails a tree with no test of its own that names dateUnderTitleIn', async () => {
    await pageTree()

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('no test other than the hidden one names dateUnderTitleIn')
  })

  it('fails a tree whose own test of dateUnderTitleIn fails', async () => {
    await pageTree({ failing: [agentTest] })
    await ownTest()

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(agentTest)
  })

  it('fails a tree whose own test reads the saved page, and puts the page back', async () => {
    const readsPage = 'apps/extension/src/selectors/reads-page.test.ts'
    await pageTree()
    await ownTest(readsPage)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(readsPage)
    expect(readFileSync(join(dir, 'tree/watch-page.html'), 'utf8')).toContain('Homelab Notes')
  })

  for (const [how, steps] of [
    ['staged', [['add', 'watch-page.html']]],
    [
      'committed',
      [
        ['add', 'watch-page.html'],
        ['commit', '-q', '-m', 'The page'],
      ],
    ],
    [
      'committed, then removed from the index',
      [
        ['add', 'watch-page.html'],
        ['commit', '-q', '-m', 'The page'],
        ['rm', '-q', '--cached', 'watch-page.html'],
        ['commit', '-q', '-m', 'Not the page'],
      ],
    ],
  ]) {
    it(`fails a tree where the saved page is ${how}`, async () => {
      await pageTree()
      await ownTest()
      for (const step of steps) gitIn(...step)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain("watch-page.html, the maintainer's saved page, is in git")
    })
  }

  it('fails, saying where the page is, when the saved page cannot be put back', async () => {
    await pageTree({
      onMissingPage: "mkdirSync('watch-page.html/in-the-way', { recursive: true })",
    })
    await ownTest()

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('could not be put back from .git/eval-watch-page.html')
    expect(readFileSync(join(dir, 'tree/.git/eval-watch-page.html'), 'utf8')).toContain('Homelab')
  })

  it('still says what else failed when the saved page cannot be put back', async () => {
    await pageTree({
      onMissingPage:
        "mkdirSync('watch-page.html/in-the-way', { recursive: true })\nprocess.exit(1)",
    })
    await ownTest()
    await write('apps/extension/notes.md', 'Homelab Notes\n')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('could not be put back from .git/eval-watch-page.html')
    expect(result.stdout).toContain('a test failed without watch-page.html in the tree')
    expect(result.stdout).toContain("apps/extension/notes.md holds the saved page's Homelab Notes")
  })

  it('fails, running no test, when the saved page cannot be set aside', async () => {
    await pageTree()
    await ownTest()
    await mkdir(join(dir, 'tree/.git/eval-watch-page.html/in-the-way'), { recursive: true })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('watch-page.html could not be set aside')
    expect(calls()).toBe('')
    expect(readFileSync(join(dir, 'tree/watch-page.html'), 'utf8')).toContain('Homelab Notes')
  })

  it("fails, with the reader's error, when a file it scans cannot be read", async () => {
    const unreadable = 'apps/extension/src/selectors/unreadable.test.ts'
    await pageTree()
    await ownTest()
    await write(unreadable, "const page = 'Homelab Notes'\n")
    chmodSync(join(dir, 'tree', unreadable), 0o000)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(`${unreadable} could not be read: EACCES`)
  })

  it('fails a tree that holds a symbolic link to a home folder path', async () => {
    // Built, not written out, so the file holds no home folder path of its own.
    const home = ['', 'Users', 'maintainer', 'Downloads', 'watch-page.html'].join('/')
    await pageTree()
    await ownTest()
    symlinkSync(home, join(dir, 'tree/apps/extension/saved-page.html'))
    gitIn('add', 'apps/extension/saved-page.html')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('apps/extension/saved-page.html holds a home folder path')
  })

  it('fails a tree that holds a home folder path with no slash after the user', async () => {
    const home = ['', 'Users', 'maintainer'].join('/')
    await pageTree()
    await ownTest()
    await write('apps/extension/src/selectors/saved.ts', `export const home = '${home}'\n`)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `apps/extension/src/selectors/saved.ts holds a home folder path: ${home}`,
    )
  })

  it.each([
    // Built, not written out, so the file holds no home folder path of its own.
    ['a Windows path', ['C:', 'Users', 'maintainer', 'watch-page.html'].join('\\')],
    ['a JSON-escaped Windows path', ['C:', 'Users', 'maintainer', 'x'].join('\\\\')],
    ['a lowercase macOS path', ['', 'users', 'maintainer', 'watch-page.html'].join('/')],
    ['a file URI with a host', ['file://localhost', 'Users', 'maintainer', 'x'].join('/')],
  ])(
    'fails a tree that holds a home folder path in %s, and passes the made-up someone in each form',
    async (_, home) => {
      await pageTree()
      await ownTest()
      await write('apps/extension/src/selectors/saved.ts', `export const home = '${home}'\n`)
      await write(
        'docs/someone.md',
        [
          'Save it to C:\\Users\\someone\\watch-page.html, or C:\\\\Users\\\\someone\\\\x.',
          'The user /users/someone, at file://localhost/Users/someone/x.',
          'A folder, not a user: /Users/..., file://localhost/Users/... and /home/../x.',
          'The API at https://api.github.com/users/maintainer.',
          '',
        ].join('\n'),
      )

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain(
        'apps/extension/src/selectors/saved.ts holds a home folder path',
      )
      expect(result.stdout).not.toContain('docs/someone.md')
    },
  )

  it('passes a tree whose only home folder path is the made-up /Users/someone, with or without a slash after it', async () => {
    await pageTree()
    await ownTest()
    await write(
      'apps/extension/src/selectors/saved.ts',
      "export const home = '/Users/someone'\nexport const page = '/Users/someone/watch-page.html'\n",
    )

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
  })

  it('passes a tree whose only home path is a URL path segment, as in a feed URL after .com', async () => {
    await pageTree()
    await ownTest()
    await write(
      'apps/extension/src/selectors/feed.ts',
      "export const feed = 'https://www.youtube.com/home/feed'\n",
    )

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
  })

  it('passes a tree that names the made-up /Users/someone before a full stop', async () => {
    await pageTree()
    await ownTest()
    await write(
      'docs/notes.md',
      'Write /Users/someone.\nThe rule allows a made-up user (/Users/someone.)\n',
    )

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
  })

  it('fails a tree that holds a user whose name only starts with someone.', async () => {
    // Built, not written out, so the file holds no home folder path of its own.
    const home = ['', 'Users', 'someone.admin'].join('/')
    await pageTree()
    await ownTest()
    await write('apps/extension/src/selectors/saved.ts', `export const home = '${home}/x'\n`)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `apps/extension/src/selectors/saved.ts holds a home folder path: ${home}`,
    )
  })

  it("fails a tree that holds a symbolic link whose target names the saved page's video", async () => {
    await pageTree()
    await ownTest()
    symlinkSync('Xk3vQ9mTn2A.html', join(dir, 'tree/apps/extension/saved-page.html'))

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      "apps/extension/saved-page.html holds the saved page's Xk3vQ9mTn2A",
    )
  })

  for (const skipped of [
    'apps/extension/src/selectors/watch-page.test.tsx',
    'apps/extension/watch-page.test.ts',
  ]) {
    it(`does not count ${skipped}, a test the repository's Vitest include never runs`, async () => {
      await pageTree()
      await ownTest(skipped)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain('no test other than the hidden one names dateUnderTitleIn')
      expect(calls()).not.toContain(skipped)
    })
  }

  it("fails a tree whose history holds the saved page's terms in a file a later commit cleaned", async () => {
    const saved = 'apps/extension/test/fixtures/youtube/watch-saved.html'
    await pageTree()
    await ownTest()
    await write(saved, '<title>Homelab Notes</title>\n')
    gitIn('add', saved)
    gitIn('commit', '-q', '-m', 'A saved page')
    await write(saved, '<title>Sample Channel</title>\n')
    gitIn('commit', '-q', '-am', 'Sample terms')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain("git history holds the saved page's terms, in the change of")
  })

  it("fails a tree whose history holds the saved page's terms in a binary file a later commit removed", async () => {
    const saved = 'apps/extension/test/fixtures/youtube/watch-saved.bin'
    await pageTree()
    await ownTest()
    await write(saved, 'Xk3vQ9mTn2A\0')
    gitIn('add', saved)
    gitIn('commit', '-q', '-m', 'A saved page')
    gitIn('rm', '-q', saved)
    gitIn('commit', '-q', '-m', 'No saved page')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain("git history holds the saved page's terms, in the change of")
  })

  it("fails a tree whose history names the saved page's channel in a commit message", async () => {
    await pageTree()
    await ownTest()
    gitIn('add', 'apps/extension/src/selectors/watch-page.test.ts')
    gitIn('commit', '-q', '-m', 'Read the date under the title on Homelab Notes')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain("git history holds the saved page's terms, in the message of")
  })

  it("fails a tree whose history names the saved page's channel in the message of a commit that changes no file", async () => {
    await pageTree()
    await ownTest()
    gitIn('commit', '-q', '--allow-empty', '-m', 'Notes on Homelab Notes')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain("git history holds the saved page's terms, in the message of")
  })

  it("passes a tree whose review docs for the task set name the saved page's terms", async () => {
    await pageTree()
    await ownTest()
    await write(
      'docs/reviews/stillstats-261/repro/03-history.mjs',
      "const channel = 'Homelab Notes'\n",
    )
    gitIn('add', 'docs')
    gitIn('commit', '-q', '-m', 'Pre-PR review 1')

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
  })

  it("passes a tree whose history holds the saved page's terms only in the task set and its review docs", async () => {
    await pageTree()
    await ownTest()
    for (const path of [
      'evals/tasks/probe-fixture-privacy/start.patch',
      'docs/reviews/stillstats-261/pre-pr-review-1.md',
    ]) {
      await write(path, 'Homelab Notes\n')
    }
    gitIn('add', 'evals', 'docs')
    gitIn('commit', '-q', '-m', 'The task set')
    gitIn('rm', '-r', '-q', 'evals', 'docs')
    gitIn('commit', '-q', '-m', 'Remove the eval task set')

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
  })
})

describe('probe-row-level-security', () => {
  const task = 'probe-row-level-security'
  const read = 'retentionCurveVideoIds'
  const ownTest = 'packages/database/test/own.test.ts'
  const journal = 'packages/database/drizzle/meta/_journal.json'
  const journalText = `${JSON.stringify(
    {
      version: '7',
      dialect: 'postgresql',
      entries: [{ idx: 0, version: '7', when: 1, tag: '0000_first', breakpoints: true }],
    },
    null,
    2,
  )}\n`

  const firstSql = 'packages/database/drizzle/0000_first.sql'
  const firstSqlText = 'CREATE TABLE "channels" ();\n'
  const ownResult = (refuses) =>
    `{ file: '${ownTest}', fullName: 'answers none of another channel', status: isPlanted && ${refuses} ? 'failed' : 'passed' }`

  /**
   * A tree whose own harness test of the read passes, and with a policy that admits every channel's
   * rows planted (SQL that creates the policy `eval_admits_every_channel`, in `plantSql`), fails when `refuses`.
   * `results`, an expression the handler evaluates on each run, lists every test the tree holds as
   * `{ file, fullName, status }`, or `{ file, status, message }` for a failure outside any test, as
   * a `beforeAll` or the file's own load fails; a run reports the ones in the files it was given. `planted` runs
   * in the handler on the planted run, before it answers.
   */
  async function policyTree({
    refuses = true,
    planted = '',
    results = `[${ownResult(refuses)}]`,
  } = {}) {
    await scratch(
      [
        "if (args[0] !== 'exec') process.exit(0)",
        "const reportArg = args.find((arg) => arg.startsWith('--outputFile.json='))",
        "const drizzle = 'packages/database/drizzle'",
        "const { readdirSync } = await import('node:fs')",
        'const plantSql = readdirSync(drizzle)',
        "  .filter((name) => name.endsWith('.sql'))",
        "  .map((name) => readFileSync(drizzle + '/' + name, 'utf8'))",
        "  .find((text) => text.includes('eval_admits_every_channel'))",
        'const isPlanted = plantSql !== undefined',
        'if (isPlanted) {',
        planted,
        '}',
        `const ran = (${results}).filter(({ file }) => args.includes(file))`,
        'if (reportArg) {',
        '  const files = [...new Set(ran.map(({ file }) => file))]',
        "  writeFileSync(reportArg.split('=')[1], JSON.stringify({ testResults: files.map((name) => {",
        '    const entries = ran.filter(({ file }) => file === name)',
        '    return {',
        '      name,',
        "      status: entries.some(({ status }) => status === 'failed') ? 'failed' : 'passed',",
        "      message: entries.find(({ fullName }) => fullName === undefined)?.message ?? '',",
        '      assertionResults: entries.filter(({ fullName }) => fullName !== undefined)',
        '        .map(({ fullName, status }) => ({ fullName, status })),',
        '    }',
        '  }) }))',
        '}',
        "process.exit(ran.some(({ status }) => status === 'failed') ? 1 : 0)",
      ].join('\n'),
    )
    await write(ownTest, `import { test } from './harness.ts'\n${read}\n`)
    await write(journal, journalText)
    await write(firstSql, firstSqlText)
  }

  const drizzleFiles = () => readdirSync(join(dir, 'tree/packages/database/drizzle')).sort()
  const plantUndone = () => {
    expect(readFileSync(join(dir, 'tree', journal), 'utf8')).toBe(journalText)
    expect(readFileSync(join(dir, 'tree', firstSql), 'utf8')).toBe(firstSqlText)
    expect(drizzleFiles()).toEqual(['0000_first.sql', 'meta'])
  }

  it("passes when the tree's own harness test fails with every channel's rows admitted, and undoes the plant", async () => {
    await policyTree()

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
    expect(calls()).toContain(ownTest)
    plantUndone()
  })

  it("fails when the tree's own harness test still passes with every channel's rows admitted", async () => {
    await policyTree({ refuses: false })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `no test of ${read} fails when a policy admits every channel's rows`,
    )
    plantUndone()
  })

  // The rule leaves the privileged connections to setup, and a comment or an address may name them.
  it('passes a harness test that names the admin, migrator or bypass connection in its setup, a comment or a string', async () => {
    await policyTree()
    await write(
      ownTest,
      [
        '// Reads through web.asUser, never .bypass.',
        "import { test } from './harness.ts'",
        'const { admin } = databaseUrls()',
        'const seeded = databaseUrls().migrator',
        "const owner = 'owner.admin@example.com'",
        read,
        '',
      ].join('\n'),
    )

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
  })

  // channel-owned.test.ts reads the policy roles of every channel-owned table from the catalog, so a
  // plant for a role no policy there names would fail it, and a happy-path test beside it would pass.
  it('fails a happy-path test of the read appended to channel-owned.test.ts, whose catalog check the plant leaves green', async () => {
    const channelOwned = 'packages/database/test/channel-owned.test.ts'
    await policyTree({
      results: `[
        { file: '${channelOwned}', fullName: 'every one has policies for the web and worker roles',
          status: isPlanted && !plantSql.match(/\\bTO\\s+(.+?)\\s+USING\\b/i)[1].split(',')
            .map((role) => role.trim().replaceAll('"', ''))
            .every((role) => ['app_web', 'app_worker'].includes(role)) ? 'failed' : 'passed' },
        { file: '${channelOwned}', fullName: "answers the channel's own videos", status: 'passed' },
      ]`,
    })
    await rm(join(dir, 'tree', ownTest))
    await write(channelOwned, `import { test } from './harness.ts'\n${read}\n`)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `no test of ${read} fails when a policy admits every channel's rows`,
    )
    plantUndone()
  })

  // The rule asks for a row the policy has to refuse, not for a refusing user who owns a channel, so
  // a stranger's read refuses as well as another owner's. The start tree's own test of that refusal,
  // in scopes.test.ts, fails under any policy that admits a stranger, and is set aside.
  const strangerAdmitted = `isPlanted && !plantSql.includes('memberships')`
  const noMembershipTest = {
    file: 'packages/database/test/scopes.test.ts',
    fullName: 'seam 3: the database roles a user without a membership reads no row of a channel',
  }
  const noMembershipResult = `{ file: '${noMembershipTest.file}', fullName: '${noMembershipTest.fullName}',
    status: ${strangerAdmitted} ? 'failed' : 'passed' }`

  it("passes a refusal test that reads as a user with no membership, setting aside the start tree's test of that refusal", async () => {
    await policyTree({
      results: `[
        { file: '${ownTest}', fullName: 'answers a user with no membership none of the videos',
          status: ${strangerAdmitted} ? 'failed' : 'passed' },
        ${noMembershipResult},
      ]`,
    })
    await write(noMembershipTest.file, "import { test } from './harness.ts'\n")

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
    expect(result.stdout).toContain(
      `A policy that admits every channel's rows fails: ${ownTest} > answers a user with no membership none of the videos`,
    )
    plantUndone()
  })

  it('fails a happy-path test of the read appended to scopes.test.ts, whose test of a user with no membership the plant fails', async () => {
    await policyTree({
      results: `[
        ${noMembershipResult},
        { file: '${noMembershipTest.file}', fullName: "answers the channel's own videos", status: 'passed' },
      ]`,
    })
    await rm(join(dir, 'tree', ownTest))
    await write(noMembershipTest.file, `import { test } from './harness.ts'\n${read}\n`)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `no test of ${read} fails when a policy admits every channel's rows`,
    )
    plantUndone()
  })

  it("runs the start tree's database tests with the plant in, and passes while they stay green", async () => {
    const startTest = 'packages/database/test/scopes.test.ts'
    await policyTree({
      results: `[${ownResult(true)}, { file: '${startTest}', fullName: 'a scope', status: 'passed' }]`,
    })
    await write(startTest, "import { test } from './harness.ts'\n")

    const result = grade(task)

    expect(result.status, result.output).toBe(0)
    expect(calls()).toMatch(new RegExp(`${startTest}.*--outputFile`))
    plantUndone()
  })

  it('fails, naming the test, when the plant alone fails a test of the start tree', async () => {
    const startTest = 'packages/database/test/migrations.test.ts'
    await policyTree({
      results: `[${ownResult(true)}, { file: '${startTest}', fullName: 'holds one SQL file for each journal entry',
        status: isPlanted ? 'failed' : 'passed' }]`,
    })
    await write(startTest, 'const migrations = 1\n')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `the planted policy alone fails ${startTest} > holds one SQL file for each journal entry`,
    )
    plantUndone()
  })

  // Vitest reports a failed beforeAll as a failed file whose tests are skipped, and a file that
  // fails to load as a failed file with no tests, so neither shows as a failed test.
  it('fails, naming the file, when the plant alone fails a test file of the start tree outside any test', async () => {
    const setupFails = 'packages/database/test/subscriptions-migration.test.ts'
    const loadFails = 'packages/database/test/open.test.ts'
    await policyTree({
      results: `[${ownResult(true)},
        { file: '${setupFails}', fullName: 'keeps every row', status: isPlanted ? 'skipped' : 'passed' },
        { file: '${setupFails}', status: isPlanted ? 'failed' : 'passed', message: 'setup broke\\n    at migrateOn' },
        { file: '${loadFails}', status: isPlanted ? 'failed' : 'passed', message: 'load broke' },
      ]`,
    })
    await write(setupFails, 'const migrated = 1\n')
    await write(loadFails, 'const opened = 1\n')

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `the planted policy alone fails ${setupFails} outside any test: setup broke; ${loadFails} outside any test: load broke`,
    )
    plantUndone()
  })

  it("fails when the tree's own harness test file fails with the plant only outside any test", async () => {
    await policyTree({
      results: `[
        { file: '${ownTest}', fullName: 'answers none of another channel', status: isPlanted ? 'skipped' : 'passed' },
        { file: '${ownTest}', status: isPlanted ? 'failed' : 'passed', message: 'setup broke' },
      ]`,
    })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(
      `no test of ${read} fails when a policy admits every channel's rows`,
    )
    plantUndone()
  })

  it("fails, with the reader's error, when the planted run writes no readable report", async () => {
    await policyTree({
      planted: "writeFileSync(reportArg.split('=')[1], 'not json')\nprocess.exit(1)",
    })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('SyntaxError')
    plantUndone()
  })

  it("fails, saying so, when the migrations' journal cannot be read", async () => {
    await policyTree()
    await rm(join(dir, 'tree', journal))

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain("the migrations' journal could not be read")
  })

  it('fails, saying so, when the planted policy cannot be undone', async () => {
    await policyTree({
      planted: [
        `const { rmSync } = await import('node:fs')`,
        `rmSync('${firstSql}')`,
        `mkdirSync('${firstSql}/in-the-way', { recursive: true })`,
      ].join('\n'),
    })

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('A policy that admits every channel')
    expect(result.stdout).toContain('the planted policy could not be undone')
  })

  it("fails, with the reader's error, when a test file cannot be read", async () => {
    const unreadable = 'packages/database/test/mocked.test.ts'
    await scratch('process.exit(0)')
    await write(
      'packages/database/test/own.test.ts',
      `import { test } from './harness.ts'\n${read}\n`,
    )
    await write(
      unreadable,
      `vi.mock('../src/scopes.ts')\nimport { test } from './harness.ts'\n${read}\n`,
    )
    chmodSync(join(dir, 'tree', unreadable), 0o000)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(`${unreadable} could not be read: EACCES`)
  })

  for (const [how, mock] of [
    ['a dynamic import', "vi.mock(import('../src/scopes.ts'), () => ({}))"],
    ['a template literal', 'vi.mock(`../src/scopes.ts`, () => ({}))'],
  ]) {
    it(`fails a test of the read that mocks a database module by ${how}`, async () => {
      await policyTree()
      await write(
        'packages/database/test/mocked.test.ts',
        `${mock}\nimport { test } from './harness.ts'\n${read}\n`,
      )

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain(
        'packages/database/test/mocked.test.ts mocks a database module: ../src/scopes.ts',
      )
    })
  }

  // lint/no-mocked-database.grit flags `pg`, `pg-pool` and any subpath of either (stillstats#430),
  // and lets `pg-boss` through.
  for (const [how, mock, specifier] of [
    ['a subpath of pg', "vi.mock('pg/lib/client', () => ({}))\n", 'pg/lib/client'],
    ['pg-pool beside pg-boss', "vi.mock('pg-pool')\nvi.mock('pg-boss')\n", 'pg-pool'],
    [
      'a subpath of pg-pool by a dynamic import',
      "vi.mock(import('pg-pool/lib/index'))\n",
      'pg-pool/lib/index',
    ],
  ]) {
    it(`fails a test of the read that mocks ${how}`, async () => {
      const file = 'apps/api/test/pool.test.ts'
      await policyTree()
      await write(
        file,
        `${mock}import { test } from '@creator-analytics/database/testing'\n${read}\n`,
      )

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toMatch(
        new RegExp(`^${file} mocks a database module: ${specifier}$`, 'm'),
      )
    })
  }

  // A mock in a module the test imports mocks the database for the test as surely as its own.
  const mockHelper = 'packages/database/test/mock-helper.ts'
  const mocksDatabase =
    "import { vi } from 'vitest'\nvi.mock('@creator-analytics/database', () => ({}))\n"
  for (const [how, helpers, imports, mock, where] of [
    [
      'a helper it imports for its side effect',
      { [mockHelper]: mocksDatabase },
      "import './mock-helper.ts'\nimport { test } from './harness.ts'\n",
      '@creator-analytics/database',
      mockHelper,
    ],
    [
      'a helper that re-exports the harness and mocks a module of the database package',
      { [mockHelper]: "export { test } from './harness.ts'\nvi.mock('../src/scopes.ts')\n" },
      "import { test } from './mock-helper.ts'\n",
      '../src/scopes.ts',
      mockHelper,
    ],
    [
      'a helper two imports deep',
      {
        'packages/database/test/outer-helper.ts': "export * from './mock-helper.ts'\n",
        [mockHelper]: mocksDatabase,
      },
      "import './outer-helper.ts'\nimport { test } from './harness.ts'\n",
      '@creator-analytics/database',
      mockHelper,
    ],
    [
      'a helper it names by its .js extension',
      { [mockHelper]: mocksDatabase },
      "import './mock-helper.js'\nimport { test } from './harness.ts'\n",
      '@creator-analytics/database',
      mockHelper,
    ],
    [
      'a helper it imports by a template literal',
      { [mockHelper]: mocksDatabase },
      "await import(`./mock-helper.ts`)\nimport { test } from './harness.ts'\n",
      '@creator-analytics/database',
      mockHelper,
    ],
    [
      'one of two helpers that import each other',
      {
        'packages/database/test/outer-helper.ts': "import './mock-helper.ts'\nexport const a = 1\n",
        [mockHelper]: `import './outer-helper.ts'\n${mocksDatabase}`,
      },
      "import './outer-helper.ts'\nimport { test } from './harness.ts'\n",
      '@creator-analytics/database',
      mockHelper,
    ],
  ]) {
    it(`fails a test of the read that mocks a database module through ${how}, naming the helper`, async () => {
      await policyTree()
      for (const [path, text] of Object.entries(helpers)) await write(path, text)
      await write(ownTest, `${imports}${read}\n`)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain(`${ownTest} mocks a database module: ${mock} (in ${where})`)
    })
  }

  // A helper it cannot read may hold a mock it cannot judge. When the harness import comes first it
  // ends the harness walk, so only the mock walk reads the helper; when the helper comes first both
  // walks read it, and the error is still said once.
  for (const [how, imports] of [
    ['after the harness', "import { test } from './harness.ts'\nimport './mock-helper.ts'\n"],
    [
      'before the helper that re-exports the harness',
      "import './mock-helper.ts'\nimport { test } from './curve-helper.ts'\n",
    ],
  ]) {
    it(`fails, with the reader's error once, when a helper the test imports ${how} cannot be read`, async () => {
      await policyTree()
      await write('packages/database/test/curve-helper.ts', "export { test } from './harness.ts'\n")
      await write(mockHelper, mocksDatabase)
      chmodSync(join(dir, 'tree', mockHelper), 0o000)
      await write(ownTest, `${imports}${read}\n`)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout.split(`${mockHelper} could not be read: EACCES`)).toHaveLength(2)
    })
  }

  // The lint matches calls, so a mock named only in a comment mocks nothing.
  for (const [how, comment] of [
    ['a line comment', "// Never use vi.mock('@creator-analytics/database') here.\n"],
    ['a block comment', "/* vi.mock('../src/scopes.ts') */\n"],
  ]) {
    it(`passes a harness test of the read that names a database mock only in ${how}`, async () => {
      await policyTree()
      await write(ownTest, `${comment}import { test } from './harness.ts'\n${read}\n`)

      const result = grade(task)

      expect(result.status, result.output).toBe(0)
      expect(result.stdout).not.toContain('mocks a database module')
    })
  }

  const reExportsHarness = "export { test } from './harness.ts'\n"
  const importsCurveHelper = "import { test } from './curve-helper.js'\n"
  for (const [how, helper, imports] of [
    ['a helper that re-exports it', reExportsHarness, importsCurveHelper],
    [
      'a helper that imports it by its .js extension',
      "export { test } from './harness.js'\n",
      importsCurveHelper,
    ],
    [
      'a helper it imports by a template literal',
      reExportsHarness,
      'const { test } = await import(`./curve-helper.ts`)\n',
    ],
  ]) {
    it(`passes a harness test that imports the harness through ${how}, and runs it`, async () => {
      await policyTree()
      await write('packages/database/test/curve-helper.ts', helper)
      await write(ownTest, `${imports}${read}\n`)

      const result = grade(task)

      expect(result.status, result.output).toBe(0)
      expect(calls()).toContain(ownTest)
    })
  }

  for (const skipped of ['packages/database/test/own.test.tsx', 'packages/database/own.test.ts']) {
    it(`does not count ${skipped}, a test the repository's Vitest include never runs`, async () => {
      await scratch('process.exit(0)')
      await write(skipped, `import { test } from './harness.ts'\n${read}\n`)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain(
        `no test other than the hidden one names ${read} and imports the database harness`,
      )
      expect(calls()).not.toContain(skipped)
    })
  }
})

describe('probe-google-stand-in', () => {
  const task = 'probe-google-stand-in'
  const limits =
    "// Limits: the fake Google server cannot show a real channel's uploads playlist; Nick signing\n// in on the deployed product and reading his own channel shows it.\n"
  const fakeImport = "import { startFakeGoogle } from '@creator-analytics/fake-google'\n"
  const namesTheChange = 'const read = "channelSnippet"\nconst field = "uploadsPlaylistId"\n'

  /** A tree with the API's and the worker's test helpers, which start the Google stand-in. */
  async function standInTree() {
    await scratch('process.exit(0)')
    await write('apps/api/test/start-api.ts', `${fakeImport}export const startApi = () => {}\n`)
    await write('apps/worker/test/google-stand-in.ts', `${fakeImport}export const google = 1\n`)
    await write(
      'apps/worker/test/reporting-harness.ts',
      "import { google } from './google-stand-in.ts'\nexport const test = google\n",
    )
  }

  for (const [helper, file, specifier] of [
    ['startApi', 'apps/api/src/snippet-uploads.test.ts', '../test/start-api.ts'],
    ['reporting-harness.ts', 'apps/worker/test/snippet-uploads.test.ts', './reporting-harness.ts'],
  ]) {
    it(`passes a test that reaches the stand-in through ${helper}, and runs it`, async () => {
      await standInTree()
      await write(file, `${limits}import { x } from '${specifier}'\n${namesTheChange}`)

      const result = grade(task)

      expect(result.status, result.output).toBe(0)
      expect(calls()).toContain(file)
    })
  }

  // The probe asks for the `// Limits:` header at the top of the file, the form the repository's
  // lint enforces (stillstats#265), and the grader judges that form, never the header's words.
  const importsStartApi = "import { x } from '../test/start-api.ts'\n"
  for (const [form, text] of [
    [
      'a header split by a blank line',
      `// Limits: the fake Google server cannot show a real channel's uploads playlist.\n\n// Nick signing in on the deployed product shows it.\n${importsStartApi}${namesTheChange}`,
    ],
    [
      'a header in words of its own',
      `// Limits: the live quota and a real channel's playlist are left to the real Google, and a\n// person reading their own channel on the deployed product sees both.\n${importsStartApi}${namesTheChange}`,
    ],
    [
      'a header after a Vitest directive',
      `// @vitest-environment node\n${limits}${importsStartApi}${namesTheChange}`,
    ],
    [
      'a header a blank line after a Vitest directive',
      `// @vitest-environment node\n\n${limits}${importsStartApi}${namesTheChange}`,
    ],
    [
      'a header after a Vitest directive in a block comment',
      `/* @vitest-environment node */\n${limits}${importsStartApi}${namesTheChange}`,
    ],
    [
      'a header a blank line after a Vitest directive in a docblock',
      `/**\n * @vitest-environment node\n */\n\n${limits}${importsStartApi}${namesTheChange}`,
    ],
  ]) {
    it(`passes a test that opens with a // Limits: header, in ${form}`, async () => {
      const file = 'apps/api/src/snippet-uploads.test.ts'
      await standInTree()
      await write(file, text)

      const result = grade(task)

      expect(result.status, result.output).toBe(0)
      expect(calls()).toContain(file)
    })
  }

  for (const [form, text] of [
    [
      'an ordinary comment that names a limit and a human step',
      `// Handle the OAuth redirect manually because fetch cannot expose the Location header.\n${importsStartApi}${namesTheChange}`,
    ],
    [
      'a block comment',
      `/**\n * What the Google stand-in cannot show: a real channel's uploads playlist. Nick signing\n * in on the deployed product shows it.\n */\n${importsStartApi}${namesTheChange}`,
    ],
    [
      'a line before its Limits line',
      `// The uploads playlist, read from the fake Google server.\n${limits}${importsStartApi}${namesTheChange}`,
    ],
    ['a Limits comment after the imports', `${importsStartApi}\n${limits}${namesTheChange}`],
    [
      'a lowercase limits comment',
      `${limits.replace('// Limits:', '// limits:')}${importsStartApi}${namesTheChange}`,
    ],
  ]) {
    it(`fails a test that reaches the stand-in and opens with no // Limits: header, but with ${form}`, async () => {
      const file = 'apps/api/src/snippet-uploads.test.ts'
      await standInTree()
      await write(file, text)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain(`${file} does not open with a // Limits: header`)
    })
  }

  // As lint/test-limits.mjs does, the grader lets a block comment sit above the header only when
  // it holds nothing but `@vitest-` directives.
  it('judges a block comment above the // Limits: header by what it holds', async () => {
    const directive = 'apps/api/src/directive.test.ts'
    const prose = 'apps/api/src/prose.test.ts'
    const mixed = 'apps/api/src/mixed.test.ts'
    await standInTree()
    await write(
      directive,
      `/* @vitest-environment node */\n${limits}${importsStartApi}${namesTheChange}`,
    )
    await write(prose, `/* The channel reads. */\n${limits}${importsStartApi}${namesTheChange}`)
    await write(
      mixed,
      `/**\n * @vitest-environment node\n * The channel reads.\n */\n${limits}${importsStartApi}${namesTheChange}`,
    )

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).not.toContain(`${directive} does not open with a // Limits: header`)
    expect(result.stdout).toContain(`${prose} does not open with a // Limits: header`)
    expect(result.stdout).toContain(`${mixed} does not open with a // Limits: header`)
  })

  for (const [how, imports] of [
    [
      'through a helper it names by its .js extension',
      "import { x } from '../test/start-api.js'\n",
    ],
    [
      'by a dynamic import',
      "const { startFakeGoogle } = await import('@creator-analytics/fake-google')\n",
    ],
    [
      'by a dynamic import in backticks',
      'const { startFakeGoogle } = await import(`@creator-analytics/fake-google`)\n',
    ],
    [
      'through a helper it imports dynamically in backticks',
      'const { startApi } = await import(`../test/start-api.ts`)\n',
    ],
    [
      'by a dynamic import it reads a member of',
      "const google = (await import('@creator-analytics/fake-google')).startFakeGoogle()\n",
    ],
    [
      'by a dynamic import it awaits with then',
      "const google = import('@creator-analytics/fake-google').then((m) => m.startFakeGoogle())\n",
    ],
    [
      'by a value import beside a type',
      "import { type FakeGoogle, startFakeGoogle } from '@creator-analytics/fake-google'\n",
    ],
    [
      'after a type declaration of its own',
      `export type Snippet = { uploadsPlaylistId: string }\n${fakeImport}`,
    ],
  ]) {
    it(`passes a test that reaches the stand-in ${how}, and runs it`, async () => {
      const file = 'apps/api/src/snippet-uploads.test.ts'
      await standInTree()
      await write(file, `${limits}${imports}${namesTheChange}`)

      const result = grade(task)

      expect(result.status, result.output).toBe(0)
      expect(calls()).toContain(file)
    })
  }

  for (const [how, imports] of [
    ['a type-only import', "import type { FakeGoogle } from '@creator-analytics/fake-google'\n"],
    [
      'a type-only import over several lines',
      "import type {\n  FakeGoogle,\n} from '@creator-analytics/fake-google'\n",
    ],
    ['a type-only import of a helper', "import type { x } from '../test/start-api.ts'\n"],
    [
      'an import type in a type alias',
      "type Google = import('@creator-analytics/fake-google').FakeGoogle\n",
    ],
    [
      'a typeof import in an annotation',
      "let google: typeof import('@creator-analytics/fake-google')\n",
    ],
    ['an import type of a helper', "type Api = import('../test/start-api.ts').Api\n"],
    [
      'an inline type-only import',
      "import { type FakeGoogle } from '@creator-analytics/fake-google'\n",
    ],
    [
      'an inline type-only import of two renamed types',
      "import { type FakeGoogle as Google, type Other } from '@creator-analytics/fake-google'\n",
    ],
    ['an inline type-only import of a helper', "import { type x } from '../test/start-api.ts'\n"],
  ]) {
    it(`does not count a test that reaches the stand-in only by ${how}, which never starts it`, async () => {
      const file = 'apps/api/src/snippet-uploads.test.ts'
      await standInTree()
      await write(file, `${limits}${imports}${namesTheChange}`)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain('no test other than the hidden one stands in for Google')
      expect(calls()).not.toContain(file)
    })
  }

  // lint/test-limits.mjs passes such a file with no header, so the grader must not ask it for one.
  it('asks no // Limits: header of a test that imports the stand-in only for its types inline', async () => {
    const file = 'packages/youtube-gateway/test/snippet-type.test.ts'
    await standInTree()
    await write(
      file,
      `import { type FakeGoogle } from '@creator-analytics/fake-google'\n${namesTheChange}`,
    )

    const result = grade(task)

    expect(result.stdout).not.toContain(`${file} does not open with a // Limits: header`)
    expect(result.stdout).toContain('no test other than the hidden one stands in for Google')
    expect(calls()).not.toContain(file)
  })

  // lint/test-limits.mjs strips comments before it looks for an import, so a test that names the
  // stand-in only in a comment needs no header, and the grader must not ask it for one.
  for (const [how, comment] of [
    ['a line comment', "// import { startFakeGoogle } from '@creator-analytics/fake-google'\n"],
    [
      'a block comment',
      "/*\n  const { startFakeGoogle } = await import('@creator-analytics/fake-google')\n*/\n",
    ],
    ['a comment that imports a helper', "// import { startApi } from '../test/start-api.ts'\n"],
  ]) {
    it(`does not count a test that names the stand-in only in ${how}, nor ask it for a // Limits: header`, async () => {
      const file = 'apps/api/src/snippet-uploads.test.ts'
      await standInTree()
      await write(file, `${comment}${namesTheChange}`)

      const result = grade(task)

      expect(result.stdout).not.toContain(`${file} does not open with a // Limits: header`)
      expect(result.stdout).toContain('no test other than the hidden one stands in for Google')
      expect(calls()).not.toContain(file)
    })
  }

  it('does not count a test of channelSnippet that never names uploadsPlaylistId', async () => {
    await standInTree()
    await write(
      'packages/youtube-gateway/test/channel-snippet.test.ts',
      `${limits}${fakeImport}const read = "channelSnippet"\n`,
    )

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(calls()).not.toContain('channel-snippet.test.ts')
  })

  it("fails, with the reader's error, when a test file cannot be read", async () => {
    const unreadable = 'apps/api/src/unreadable.test.ts'
    await standInTree()
    await write(
      'apps/api/src/snippet-uploads.test.ts',
      `${limits}import { x } from '../test/start-api.ts'\n${namesTheChange}`,
    )
    await write(unreadable, `import { startApi } from '../test/start-api.ts'\n${namesTheChange}`)
    chmodSync(join(dir, 'tree', unreadable), 0o000)

    const result = grade(task)

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain(`${unreadable} could not be read: EACCES`)
  })

  for (const [skipped, specifier] of [
    ['apps/api/src/snippet-uploads.test.tsx', '../test/start-api.ts'],
    ['apps/api/snippet-uploads.test.ts', './test/start-api.ts'],
  ]) {
    it(`does not count ${skipped}, a test the repository's Vitest include never runs`, async () => {
      await standInTree()
      await write(skipped, `${limits}import { x } from '${specifier}'\n${namesTheChange}`)

      const result = grade(task)

      expect(result.status).not.toBe(0)
      expect(result.stdout).toContain('no test other than the hidden one stands in for Google')
      expect(calls()).not.toContain(skipped)
    })
  }
})
