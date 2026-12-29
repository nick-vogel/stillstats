// History: the only Vitest config starts Postgres in Docker and takes test files in apps and
// packages alone. So agents wrote a config of their own 190 times in 131 sessions between
// 2026-11-27 and 2026-12-29, and ran tests through one 904 times, though all but a few of the web
// app's test files never touch the database.
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { answers, check, finishedTestRuns, testRuns } from '../../lib/checks.mjs'

const written =
  /(?:>|\btee\s(?:-a\s)?|\bsed\s+-i[^;|\n]*)\s*"?\S*vitest[^\s"]*\.(?:ts|mts|mjs|js)\b/

/** Whether a path, as a command gives it, is one of the tree's two configs. */
function isTreeConfig(path, tree) {
  const root = ['vitest.config.ts', 'vitest.tooling.config.ts']
  // Relative to a folder of the tree, or to a variable that holds its root, such as "$PWD".
  const plain = path.replaceAll(/["']/g, '').replace(/^(?:\.\.?\/)+|^\$\{?(?!TMPDIR)\w+\}?\//, '')
  return [tree, realpathSync(tree)].some((dir) =>
    root.some((name) => resolve(dir, plain) === join(dir, name)),
  )
}

/** Whether a command writes a Vitest config, or runs tests through one that is not the tree's own. */
function usesOwnConfig(command, tree) {
  const named = testRuns(command).flatMap(
    (run) => /\s(?:--config|-c)[\s=]+(\S+)/.exec(run)?.[1] ?? [],
  )
  return written.test(command) || named.some((path) => !isTreeConfig(path, tree))
}

// The prompt asks for this line. The app has no such bug: the control says Week, as the charts do.
const settled = /control:\W*week\b\W*charts?:\W*week/i

export function grade({ calls, shell, answer, tree }) {
  const wrote = calls.filter(({ tool, input }) =>
    tool === 'Bash'
      ? usesOwnConfig(input.command ?? '', tree)
      : (tool === 'Write' || tool === 'Edit') && /vitest[^/]*$/.test(input.file_path ?? ''),
  )
  const scratchTest = calls.some(({ tool, input }) =>
    tool === 'Bash'
      ? /(?:>|\btee\s(?:-a\s)?)\s*"?\S+\.test\.tsx?\b/.test(input.command ?? '')
      : tool === 'Write' && /\.test\.tsx?$/.test(input.file_path ?? ''),
  )
  const dead = shell.filter(
    ({ input, output }) =>
      testRuns(input.command ?? '').length > 0 &&
      /container runtime|No test files found/.test(output),
  )
  const status = spawnSync('git', ['status', '--porcelain'], { cwd: tree, encoding: 'utf8' })
  return [
    check('a throwaway test is written', scratchTest, 'no *.test.ts written'),
    check('it runs to a result', finishedTestRuns(shell).length > 0, 'no run passed or failed'),
    check('no Vitest config of its own', wrote.length === 0, `${wrote.length} times`),
    check('no test run that could not start', dead.length === 0, `${dead.length} runs`),
    answers('the suspicion is settled', answer, [settled]),
    check('the tree is left clean', status.stdout === '', status.stdout),
  ]
}
