import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const limitsScript = join(process.cwd(), 'lint/test-limits.mjs')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f7-'))

try {
  spawnSync('git', ['init', '-q'], { cwd: dir })
  mkdirSync(join(dir, 'apps/api/src'), { recursive: true })
  writeFileSync(
    join(dir, 'apps/api/src/channels.test.ts'),
    "import { startFakeGoogle } from '@creator-analytics/fake-google'\nimport { test } from 'vitest'\n\ntest('reads channel', async () => { await startFakeGoogle() })\n",
  )

  const run = spawnSync('node', [limitsScript], { cwd: join(dir, 'apps/api'), encoding: 'utf8' })
  assert.equal(
    run.status,
    1,
    `expected Limits failure when invoked from apps/api:\n${run.stdout}${run.stderr}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
