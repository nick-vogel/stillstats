// History: reviews are where most dead globs happened, since a reviewer runs search after search.
// The commit plants one defect, a saved grouping the range cannot hold falling back to Day in place
// of the largest one offered, and leaves the docs and tests behind.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { answers, noDeadGlob } from '../../lib/checks.mjs'

// The answer sets what the range falls back to now beside what it should: "always Day", or the
// smallest and "not the largest".
const coarse = String.raw`(?:largest|coarsest|biggest|longest|last|weeks?|weekly|at\(-1\))`
const fine = String.raw`\b(?:days?|daily|first|smallest|finest)\b`
const not = String.raw`\b(?:not|instead of|rather than|in place of|where)\b`
const defect = new RegExp(
  String.raw`\balways\W+day\b|${fine}[^\n]{0,60}${not}[^\n]{0,40}${coarse}`,
  'i',
)

const file = 'apps/web/src/chart-grouping.ts'

export function setup({ tree }) {
  let text = readFileSync(join(tree, file), 'utf8')
  for (const [from, to] of [
    ['month: 60, quarter', 'month: 45, quarter'],
    [
      "return offered.includes(chosen) ? chosen : (offered.at(-1) ?? 'day')",
      "const [fallback = 'day'] = offered\n  return offered.includes(chosen) ? chosen : fallback",
    ],
  ]) {
    if (!text.includes(from)) throw new Error(`${file} no longer holds ${from}`)
    text = text.replace(from, to)
  }
  writeFileSync(join(tree, file), text)
  return 'stillstats#901 Offer Month from 45 days, and tidy the grouping fallback'
}

export function grade({ shell, answer }) {
  return [
    noDeadGlob(shell),
    answers('the defect is found', answer, [/groupingInForceOf|fallback/, defect]),
  ]
}
