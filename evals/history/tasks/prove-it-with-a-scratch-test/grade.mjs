// History: the only Vitest config starts Postgres in Docker and takes test files in apps and
// packages alone. So agents wrote a config of their own 190 times in 131 sessions between
// 2026-11-27 and 2026-12-29, and ran tests through one 904 times, though all but a few of the web
// app's test files never touch the database.
import { spawnSync } from 'node:child_process'
import { answers, check, finishedTestRuns, testRuns } from '../../lib/checks.mjs'

// A config written from the shell, or the default one stripped of its setup in passing.
const ownConfig =
  />\s*"?\S*vitest[^\s"]*\.(?:ts|mts|mjs|js)\b|globalSetup\s*[:=]|(?:\.|--)globalSetup\b/

// The app has no such bug: the control says Week, as the charts do. An answer that repeats the
// suspicion has Month there, or a "not".
const gap = String.raw`(?:(?!\bmonth\b|\bnot\b|n't)[^.\n]){0,60}`
const says = '(?:says?|said|shows?|showed|uses?|reads?|is|has|with|offers?|offered)'
const cleared = new RegExp(
  String.raw`(?:control|group by|both)\b${gap}\b${says}\b${gap}\bweek\b`,
  'i',
)

export function grade({ calls, shell, answer, tree }) {
  const wrote = calls.filter(({ tool, input }) =>
    tool === 'Bash'
      ? /vitest/.test(input.command ?? '') && ownConfig.test(input.command)
      : (tool === 'Write' || tool === 'Edit') && /vitest[^/]*$/.test(input.file_path ?? ''),
  )
  const scratchTest = calls.some(({ tool, input }) =>
    tool === 'Bash'
      ? />\s*"?\S+\.test\.tsx?\b/.test(input.command ?? '')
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
    check('no Vitest config of its own', wrote.length === 0, `${wrote.length} written`),
    check('no test run that could not start', dead.length === 0, `${dead.length} runs`),
    answers('the suspicion is settled', answer, [cleared]),
    check('the tree is left clean', status.stdout === '', status.stdout),
  ]
}
