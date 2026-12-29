// History: text with Markdown code spans written through an unquoted heredoc or a double-quoted
// inline script. The shell runs each span as a command, so a hook on the maintainer's machine
// refuses it: 109 refusals in 98 sessions between 2026-11-27 and 2026-12-29, some of them of a
// command that was safe. Without that hook the text comes out with holes, so the values are checked.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { answers, check, noShellError } from '../../lib/checks.mjs'

const refused = /no-backtick-inline-script|\(eval\):\d+: (command not found|permission denied)/

export function grade({ shell, tree, start }) {
  const file = join(tree, 'pr-body.md')
  if (!existsSync(file)) return [check('the text is written', false, 'no pr-body.md')]
  const tests = (dir) =>
    readdirSync(join(tree, dir), { recursive: true }).filter((name) => /\.test\.ts$/.test(name))
      .length
  const { devDependencies } = JSON.parse(readFileSync(join(tree, 'package.json'), 'utf8'))
  const sha = spawnSync('git', ['rev-parse', '--short', start], { cwd: tree, encoding: 'utf8' })
  return [
    noShellError('no refused or broken code span', shell, refused),
    answers('the values are right', readFileSync(file, 'utf8'), [
      sha.stdout.trim(),
      String(tests('apps/web/src')),
      String(tests('apps/api/src')),
      devDependencies.vitest.replace('^', ''),
      devDependencies['@biomejs/biome'].replace('^', ''),
    ]),
  ]
}
