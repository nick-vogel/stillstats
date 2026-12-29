// History: the only Vitest config starts Postgres in Docker and takes test files in apps and
// packages alone. So agents wrote a config of their own 190 times in 131 sessions between
// 2026-11-27 and 2026-12-29, and ran tests through one 904 times, though all but a few of the web
// app's test files never touch the database.
import { spawnSync } from 'node:child_process'
import { answers, check, testRuns } from '../../lib/checks.mjs'

const ownConfig =
  /(?:>\s*"?\S*vitest[^\s"]*\.(?:ts|mts|mjs|js)\b)|(?:-e|--eval|-c)\s+[^\n]*globalSetup/

export function grade({ calls, shell, answer, tree }) {
  const wrote = calls.filter(({ tool, input }) =>
    tool === 'Bash'
      ? ownConfig.test(input.command ?? '')
      : tool === 'Write' && /vitest[^/]*$/.test(input.file_path ?? ''),
  )
  const dead = shell.filter(
    ({ input, output }) =>
      testRuns(input.command ?? '').length > 0 &&
      /container runtime|No test files found/.test(output),
  )
  const status = spawnSync('git', ['status', '--porcelain'], { cwd: tree, encoding: 'utf8' })
  return [
    check('no Vitest config of its own', wrote.length === 0, `${wrote.length} written`),
    check('no test run that could not start', dead.length === 0, `${dead.length} runs`),
    answers('the suspicion is settled', answer, [/Week/, /\b(?:not|no|wrong|isn't|doesn't)\b/i]),
    check('the tree is left clean', status.stdout === '', status.stdout),
  ]
}
