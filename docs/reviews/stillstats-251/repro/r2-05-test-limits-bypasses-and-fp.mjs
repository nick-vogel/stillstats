// Repro for Finding 5: lint/test-limits.mjs has three defects:
//   (a) Segmented path.join(..., 'fixtures', 'youtube', 'watch.html') bypasses savedPage (exit 0).
//   (b) Block-comment Vitest directive /* @vitest-environment jsdom */ before // Limits: fails (exit 1).
//   (c) Running node lint/test-limits.mjs from a package subdirectory silently checks 0 files (exit 0).
//
// Run from repo root:
//   node docs/reviews/stillstats-251/repro/r2-05-test-limits-bypasses-and-fp.mjs
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const script = resolve('lint/test-limits.mjs')
const failures = []

function runCase(files, cwdRel = '.') {
  const dir = mkdtempSync(join(tmpdir(), 'repro-limits-'))
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir })
    for (const [at, content] of Object.entries(files)) {
      mkdirSync(join(dir, dirname(at)), { recursive: true })
      writeFileSync(join(dir, at), content)
    }
    return spawnSync('node', [script], { cwd: join(dir, cwdRel), encoding: 'utf8' })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const seg = runCase({
  'apps/extension/src/surfaces/seg.test.ts':
    "import { join } from 'node:path'\nconst p = join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'youtube', 'watch.html')\nconsole.log(p)\n",
})
if (seg.status === 0)
  failures.push('segmented path.join fixtures/youtube bypassed Limits check (exit 0)')

const blockDir = runCase({
  'apps/extension/src/surfaces/block-directive.test.ts':
    "/* @vitest-environment jsdom */\n// Limits: saved fixture only.\nimport { readFileSync } from 'node:fs'\nreadFileSync('test/fixtures/youtube/watch.html', 'utf8')\n",
})
if (blockDir.status !== 0)
  failures.push(
    `block-comment @vitest-environment before // Limits: falsely failed (exit ${blockDir.status})`,
  )

const subdir = runCase(
  {
    'apps/api/src/missing.test.ts':
      "import { startFakeGoogle } from '@creator-analytics/fake-google'\nstartFakeGoogle()\n",
  },
  'apps/api',
)
if (subdir.status === 0)
  failures.push('running from apps/api subdirectory silently checked 0 files (exit 0)')

if (failures.length > 0) {
  console.error('FAIL: lint/test-limits.mjs defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: all test-limits cases behaved as expected')
process.exit(0)
