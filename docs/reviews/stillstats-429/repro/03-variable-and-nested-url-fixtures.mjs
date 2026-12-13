// Repro for Finding 3: lint/test-limits.mjs misses fixture loads when `fixtures` sits in a base
// variable, in a nested `new URL('youtube/watch.html', new URL('../../test/fixtures/', ...))`,
// or separated by a `.` segment in `path.join`.
//
// Run from repo root:
//   node docs/reviews/stillstats-429/repro/03-variable-and-nested-url-fixtures.mjs
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const script = resolve('lint/test-limits.mjs')
const surfacesDir = resolve('apps/extension/src/surfaces')
const failures = []

function checkCase(name, resolvedFixturePath, source) {
  if (!existsSync(resolvedFixturePath)) {
    failures.push(`${name}: expected real fixture at ${resolvedFixturePath}`)
    return
  }
  const dir = mkdtempSync(join(tmpdir(), 'repro-429-03-'))
  try {
    const init = spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' })
    if (init.status !== 0) throw new Error(`git init failed: ${init.stderr}`)
    const at = 'apps/extension/src/surfaces/split-var.test.ts'
    mkdirSync(join(dir, dirname(at)), { recursive: true })
    writeFileSync(join(dir, at), source)
    const run = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8' })
    if (run.status !== 1) {
      failures.push(`${name}: bypassed Limits check (exit ${run.status})`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const fixturesDir = join(surfacesDir, '../../test/fixtures')
checkCase(
  'fixturesDir constant passed to join(fixturesDir, "youtube", "watch.html")',
  join(fixturesDir, 'youtube', 'watch.html'),
  [
    "import { readFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "const fixturesDir = join(import.meta.dirname, '../../test/fixtures')",
    "readFileSync(join(fixturesDir, 'youtube', 'watch.html'), 'utf8')",
    '',
  ].join('\n'),
)

const fileUrl = pathToFileURL(join(surfacesDir, 'split-var.test.ts'))
checkCase(
  "nested new URL('youtube/watch.html', new URL('../../test/fixtures/', import.meta.url))",
  new URL('youtube/watch.html', new URL('../../test/fixtures/', fileUrl)),
  [
    "import { readFileSync } from 'node:fs'",
    "readFileSync(new URL('youtube/watch.html', new URL('../../test/fixtures/', import.meta.url)), 'utf8')",
    '',
  ].join('\n'),
)

checkCase(
  "join(..., '../../test/fixtures', '.', 'youtube', 'watch.html')",
  join(surfacesDir, '../../test/fixtures', '.', 'youtube', 'watch.html'),
  [
    "import { readFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "readFileSync(join(import.meta.dirname, '../../test/fixtures', '.', 'youtube', 'watch.html'), 'utf8')",
    '',
  ].join('\n'),
)

if (failures.length > 0) {
  console.error('FAIL: indirect/nested fixture path forms bypassed lint/test-limits.mjs:')
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('PASS: all indirect/nested fixture path forms were caught')
process.exit(0)
