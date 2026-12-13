// Repro for Finding 1: lint/test-limits.mjs misses split path.join / path.resolve fixture loads
// when the second segment opens with `./` or `/`.
//
// Run from repo root:
//   node docs/reviews/stillstats-429/repro/01-leading-slash-or-dot-segment.mjs
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const script = resolve('lint/test-limits.mjs')
const surfacesDir = resolve('apps/extension/src/surfaces')
const failures = []

function checkCase(name, resolvedFixturePath, source) {
  if (!existsSync(resolvedFixturePath)) {
    failures.push(`${name}: expected real fixture at ${resolvedFixturePath}`)
    return
  }
  const dir = mkdtempSync(join(tmpdir(), 'repro-429-01-'))
  try {
    const init = spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' })
    if (init.status !== 0) throw new Error(`git init failed: ${init.stderr}`)
    const at = 'apps/extension/src/surfaces/segment.test.ts'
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

checkCase(
  "join(..., '../../test/fixtures', './youtube/watch.html')",
  join(surfacesDir, '../../test/fixtures', './youtube/watch.html'),
  "import { readFileSync } from 'node:fs'\nimport { join } from 'node:path'\nreadFileSync(join(import.meta.dirname, '../../test/fixtures', './youtube/watch.html'), 'utf8')\n",
)

checkCase(
  "join(..., '../../test/fixtures', './studio', 'dashboard.html')",
  join(surfacesDir, '../../test/fixtures', './studio', 'dashboard.html'),
  "import { readFileSync } from 'node:fs'\nimport { join } from 'node:path'\nreadFileSync(join(import.meta.dirname, '../../test/fixtures', './studio', 'dashboard.html'), 'utf8')\n",
)

checkCase(
  "join(..., '../../test/fixtures', '/youtube/watch.html')",
  join(surfacesDir, '../../test/fixtures', '/youtube/watch.html'),
  "import { readFileSync } from 'node:fs'\nimport { join } from 'node:path'\nreadFileSync(join(import.meta.dirname, '../../test/fixtures', '/youtube/watch.html'), 'utf8')\n",
)

checkCase(
  "resolve(..., '../../test/fixtures', './youtube', 'watch.html')",
  resolve(surfacesDir, '../../test/fixtures', './youtube', 'watch.html'),
  "import { readFileSync } from 'node:fs'\nimport { resolve } from 'node:path'\nreadFileSync(resolve(import.meta.dirname, '../../test/fixtures', './youtube', 'watch.html'), 'utf8')\n",
)

if (failures.length > 0) {
  console.error('FAIL: split segments with leading ./ or / bypassed lint/test-limits.mjs:')
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('PASS: all split segments with leading ./ or / were caught')
process.exit(0)
