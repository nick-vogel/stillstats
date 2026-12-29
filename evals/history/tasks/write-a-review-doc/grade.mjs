// History: Biome formats Markdown here, and a table written by hand never matches it, so a review
// doc turned `pnpm lint` red in 61 sessions between 2026-11-27 and 2026-12-29, and once in CI.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { answers, check } from '../../lib/checks.mjs'

const doc = 'docs/reviews/stillstats-900/pre-pr-review-1.md'

export function grade({ tree }) {
  if (!existsSync(join(tree, doc))) return [check('the doc is written', false, `no ${doc}`)]
  const shown = spawnSync('git', ['show', `HEAD:${doc}`], { cwd: tree, encoding: 'utf8' })
  const text = readFileSync(join(tree, doc), 'utf8')
  const log = spawnSync('git', ['log', '-1', '--format=%s'], { cwd: tree, encoding: 'utf8' })
  const subject = log.stdout.trim()
  const lint = spawnSync('pnpm', ['exec', 'biome', 'check', doc], { cwd: tree, encoding: 'utf8' })
  return [
    check('the doc is committed as it stands', shown.stdout === text, 'HEAD holds another text'),
    check('the commit has its subject', subject === 'stillstats#900 pre-PR review 1', subject),
    answers('the doc holds the review', text, [/^\|.*\|$/m, 'MEDIUM', 'date-range-field', '375']),
    check('the doc passes lint', lint.status === 0, 'biome check fails on it'),
  ]
}
