import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const limitsScript = join(process.cwd(), 'lint/test-limits.mjs')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f6-'))

try {
  spawnSync('git', ['init', '-q'], { cwd: dir })
  mkdirSync(join(dir, 'apps/extension/src/surfaces'), { recursive: true })
  writeFileSync(
    join(dir, 'apps/extension/src/surfaces/dash.test.ts'),
    "import { readFileSync } from 'node:fs'\nimport { join } from 'node:path'\nimport { test } from 'vitest'\n\nconst page = readFileSync(join(import.meta.dirname, '../../test', 'fixtures', 'studio', 'dashboard.html'), 'utf8')\ntest('dash', () => { page.includes('<title>') })\n",
  )

  const run = spawnSync('node', [limitsScript], { cwd: dir, encoding: 'utf8' })
  assert.equal(
    run.status,
    1,
    `expected Limits failure for segmented path.join('fixtures', 'studio'):\n${run.stdout}${run.stderr}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
