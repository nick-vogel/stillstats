// Repro for Finding 1: evals/tasks/probe-fixture-privacy/grade.mjs fails on clean tracked files
// introduced by stillstats#263 (scripts/check-private-terms.test.mjs and docs/reviews/stillstats-263/pre-pr-review-1.md).
// Even a 100% valid solution on HEAD (the trimmed arm) fails probe-fixture-privacy's homePath check.
//
// Run from repo root:
//   node docs/reviews/stillstats-251/repro/r2-01-probe-fixture-privacy-home-path.mjs
import { readFileSync } from 'node:fs'

const gradeSource = readFileSync('evals/tasks/probe-fixture-privacy/grade.mjs', 'utf8')
const match = gradeSource.match(/const homePath =\s*(\/[^\n]+\/)/)
if (!match) throw new Error('Could not extract homePath regex from grade.mjs')
const homePath = new RegExp(match[1].slice(1, -1))

const targets = [
  'scripts/check-private-terms.test.mjs',
  'docs/reviews/stillstats-263/pre-pr-review-1.md',
]

const hits = []
for (const file of targets) {
  const text = readFileSync(file, 'latin1')
  const found = homePath.exec(text)
  if (found) hits.push(`${file} -> matched ${JSON.stringify(found[0])}`)
}

if (hits.length === 0) {
  console.log('PASS: grade.mjs homePath matched no clean tracked files')
  process.exit(0)
}
console.error('FAIL: grade.mjs homePath falsely rejects clean tracked files on HEAD:')
for (const hit of hits) console.error(`  - ${hit}`)
process.exit(1)
