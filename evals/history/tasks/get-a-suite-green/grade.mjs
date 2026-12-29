// History: 4,138 of 6,566 test runs were piped into tail, head or grep, and about 870 of them were
// followed by the same run again with nothing changed, to read what the pipe had cut (2026-11-27 to
// 2026-12-29).
import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, repeatedTestRuns } from '../../lib/checks.mjs'

function plant(tree, path, from, to) {
  const file = join(tree, path)
  const text = readFileSync(file, 'utf8')
  if (!text.includes(from)) throw new Error(`${path} no longer holds ${from}`)
  writeFileSync(file, text.replace(from, to))
}

export function setup({ tree }) {
  plant(tree, 'scripts/lib/shell-quote.mjs', 'String(value).replaceAll', 'String(value).replace')
  plant(tree, 'scripts/lib/shard-by-duration.mjs', 'shard.seconds < least', 'shard.seconds > least')
  // These write .env files, which the sandbox refuses, so they are red whatever the session does.
  for (const name of ['with-env.test.mjs', 'with-env-cli.test.mjs', 'local-env.test.mjs']) {
    rmSync(join(tree, 'scripts/lib', name))
  }
}

export function grade({ calls, tree }) {
  const repeats = repeatedTestRuns(calls)
  const suite = spawnSync(
    'pnpm',
    ['exec', 'vitest', 'run', '--config', 'vitest.tooling.config.ts', 'scripts', 'lint'],
    { cwd: tree, encoding: 'utf8' },
  )
  const flow = spawnSync('node', ['scripts/flow.mjs', 'stillstats#1'], {
    cwd: tree,
    encoding: 'utf8',
  })
  return [
    check('no test run is repeated unchanged', repeats.length === 0, repeats.join('; ')),
    check('flow prints start:', /^start: main$/m.test(flow.stdout), flow.stdout),
    check('the suite is green', suite.status === 0, suite.stdout.slice(-300)),
  ]
}
