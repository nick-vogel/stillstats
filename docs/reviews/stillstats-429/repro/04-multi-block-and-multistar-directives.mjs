// Repro for Finding 4: lint/test-limits.mjs falsely rejects valid Vitest block-comment directives
// when two directives share line 1 or when a docblock opens/closes with more than two asterisks.
//
// Run from repo root:
//   node docs/reviews/stillstats-429/repro/04-multi-block-and-multistar-directives.mjs
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const script = resolve('lint/test-limits.mjs')
const failures = []

const body = [
  '// Limits: saved fixture only. Human check on live YouTube.',
  "import { readFileSync } from 'node:fs'",
  "readFileSync('test/fixtures/youtube/watch.html', 'utf8')",
  '',
].join('\n')

function checkCase(name, header) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-429-04-'))
  try {
    const init = spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' })
    if (init.status !== 0) throw new Error(`git init failed: ${init.stderr}`)
    const at = 'apps/extension/src/surfaces/directive.test.ts'
    mkdirSync(join(dir, dirname(at)), { recursive: true })
    writeFileSync(join(dir, at), `${header}\n${body}`)
    const run = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8' })
    if (run.status !== 0) {
      failures.push(`${name}: falsely failed Limits check (exit ${run.status})`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

checkCase(
  'two block-comment directives on one line',
  '/* @vitest-environment jsdom */ /* @vitest-environment-options {"url": "https://www.youtube.com/watch?v=9SvyFna2XGM"} */',
)

checkCase(
  'block-comment directive followed by line directive on one line',
  '/* @vitest-environment jsdom */ // @vitest-environment-options {"url": "https://studio.youtube.com/"}',
)

checkCase('triple-star single-line docblock directive', '/*** @vitest-environment jsdom */')

checkCase(
  'docblock directive with triple-star closing banner',
  '/**\n * @vitest-environment jsdom\n ***/',
)

if (failures.length > 0) {
  console.error(
    'FAIL: valid Vitest block-comment directives were rejected by lint/test-limits.mjs:',
  )
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('PASS: all valid Vitest block-comment directives were accepted')
process.exit(0)
