// Repro for Finding 2: lint/test-limits.mjs misses split template-literal segments whose ${...}
// interpolation contains single or double quotes.
//
// Run from repo root:
//   node docs/reviews/stillstats-429/repro/02-template-inner-quotes-segment.mjs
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
  const dir = mkdtempSync(join(tmpdir(), 'repro-429-02-'))
  try {
    const init = spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' })
    if (init.status !== 0) throw new Error(`git init failed: ${init.stderr}`)
    const at = 'apps/extension/src/surfaces/template-segment.test.ts'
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

const tpl = (body) => `\`${body}\``
const interp = (expr) => `\${${expr}}`

const pageName = undefined
const seg2Single = tpl(`youtube/${interp("name ?? 'watch'")}.html`)
checkCase(
  `2nd-segment template with single-quoted fallback (${seg2Single})`,
  join(surfacesDir, '../../test/fixtures', `youtube/${pageName ?? 'watch'}.html`),
  [
    "import { readFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    'const name: string | undefined = undefined',
    `readFileSync(join(import.meta.dirname, '../../test/fixtures', ${seg2Single}), 'utf8')`,
    '',
  ].join('\n'),
)

const tabName = ''
const seg2Double = tpl(`studio/${interp('tab || "dashboard"')}.html`)
checkCase(
  `2nd-segment template with double-quoted fallback (${seg2Double})`,
  join(surfacesDir, '../../test/fixtures', `studio/${tabName || 'dashboard'}.html`),
  [
    "import { readFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "const tab = ''",
    `readFileSync(join(import.meta.dirname, '../../test/fixtures', ${seg2Double}), 'utf8')`,
    '',
  ].join('\n'),
)

const baseDir = ''
const seg1Single = tpl(`${interp("base || '../../test'")}/fixtures`)
checkCase(
  `1st-segment template with single-quoted fallback (${seg1Single})`,
  join(surfacesDir, `${baseDir || '../../test'}/fixtures`, 'youtube', 'watch.html'),
  [
    "import { readFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "const base = ''",
    `readFileSync(join(import.meta.dirname, ${seg1Single}, 'youtube', 'watch.html'), 'utf8')`,
    '',
  ].join('\n'),
)

if (failures.length > 0) {
  console.error(
    'FAIL: split template-literal segments with inner quotes bypassed lint/test-limits.mjs:',
  )
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log('PASS: all split template-literal segments with inner quotes were caught')
process.exit(0)
