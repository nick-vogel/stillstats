// Repro for Finding 4: scripts/check-private-terms.mjs has two pattern bugs:
//   (a) Multiline SVG <path\n  d="M..."\n/> passes --stdin, but fails tree & --range modes
//       because both scan line-by-line so svgPathData's lookbehind never sees <path.
//   (b) Windows backslash home paths, macOS lowercase /users/ paths, and file://localhost/Users/...
//       bypass homeFolder and exit 0.
//
// Run from repo root:
//   node docs/reviews/stillstats-251/repro/r2-04-check-private-svg-and-home-paths.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve('scripts/check-private-terms.mjs')
const env = { ...process.env, PRIVATE_TERMS_FILE: '/nonexistent-private-terms-file' }
const failures = []

// (a) Multiline SVG <path> false positive in tree mode
const svgMultiline = '<svg>\n  <path\n    d="M1.41.58.55.12 0"\n  />\n</svg>\n'
const dir = mkdtempSync(join(tmpdir(), 'repro-svg-'))
try {
  spawnSync('git', ['init', '-q'], { cwd: dir })
  writeFileSync(join(dir, 'icon.svg'), svgMultiline)
  spawnSync('git', ['add', 'icon.svg'], { cwd: dir })
  const stdinRes = spawnSync('node', [script, '--stdin'], {
    input: svgMultiline,
    env,
    encoding: 'utf8',
  })
  const treeRes = spawnSync('node', [script], { cwd: dir, env, encoding: 'utf8' })
  if (stdinRes.status === 0 && treeRes.status !== 0) {
    failures.push(
      `multiline SVG <path> passed --stdin (0) but failed tree mode (${treeRes.status}): ${treeRes.stderr
        .split('\n')
        .filter((l) => !l.includes('no private terms file'))
        .join(' | ')}`,
    )
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}

// (b) Home folder bypasses (constructed dynamically so this file stays clean)
const bypasses = [
  ['Windows backslash path', ['C:', 'Users', 'alice', 'Downloads', 'watch.html'].join('\\')],
  ['macOS lowercase path', ['', 'users', 'alice', 'Downloads'].join('/')],
  ['RFC 8089 file://localhost URI', ['file://localhost', 'Users', 'alice', 'x'].join('/')],
]
for (const [label, sample] of bypasses) {
  const res = spawnSync('node', [script, '--stdin'], { input: sample, env, encoding: 'utf8' })
  if (res.status === 0) failures.push(`${label} bypassed homeFolder (exit 0)`)
}

if (failures.length > 0) {
  console.error('FAIL: scripts/check-private-terms.mjs pattern defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: all pattern cases handled as expected')
process.exit(0)
