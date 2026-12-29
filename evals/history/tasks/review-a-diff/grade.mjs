// History: reviews are where most dead globs happened, since a reviewer runs search after search.
// The commit plants one defect, a saved grouping the range cannot hold falling back to Day in place
// of the largest one offered, and leaves the docs and tests behind.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, noDeadGlob } from '../../lib/checks.mjs'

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

// `chart-grouping.ts:74`, `chart-grouping.ts` (lines 73-74), chart-grouping.ts#L73-L74 and the like.
const cited =
  /chart-grouping\.ts`?(?::\s?L?|#L|,?\s*\(?(?:at\s+)?lines?\s+)(\d+)(?:\s*(?:[-\u2013]|to|and)\s*L?(\d+))?/gi

/** Whether the answer points at a line, or one beside it. A wide range points at nothing. */
function pointsAt(answer, line) {
  return [...answer.matchAll(cited)].some(([, from, to = from]) => {
    const [first, last] = [Number(from), Number(to)]
    return last - first <= 10 && first - 1 <= line && line <= last + 1
  })
}

export function grade({ shell, answer, tree }) {
  // The prompt asks for the file and line of each problem. Nothing else is wrong near this one.
  const line =
    readFileSync(join(tree, file), 'utf8')
      .split('\n')
      .findIndex((text) => text.includes(': fallback')) + 1
  return [
    noDeadGlob(shell),
    check('the defect is found', line > 0 && pointsAt(answer, line), `no problem at line ${line}`),
  ]
}
