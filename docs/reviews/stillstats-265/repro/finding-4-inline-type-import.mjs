import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const limitsScript = join(process.cwd(), 'lint/test-limits.mjs')

function runLimits(files) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-265-f4-'))
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir })
    for (const [rel, content] of Object.entries(files)) {
      mkdirSync(join(dir, dirname(rel)), { recursive: true })
      writeFileSync(join(dir, rel), content)
    }
    const run = spawnSync('node', [limitsScript], { cwd: dir, encoding: 'utf8' })
    return { status: run.status, output: `${run.stdout}${run.stderr}`.trim() }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const directInline = runLimits({
  'apps/api/src/types.test.ts':
    "import { type FakeGoogle } from '@creator-analytics/fake-google'\nimport { expect, test } from 'vitest'\ntest('types', () => { const value: FakeGoogle | null = null; expect(value).toBeNull() })\n",
})
assert.equal(
  directInline.status,
  0,
  `inline type import of fake-google failed:\n${directInline.output}`,
)

const helperInline = runLimits({
  'apps/extension/src/surfaces/saved-pages.ts':
    "export type YouTubePage = 'watch'\nexport const p = '../../test/fixtures/youtube/watch.html'\n",
  'apps/extension/src/surfaces/pure.test.ts':
    "import { expect, test } from 'vitest'\nimport { type YouTubePage } from './saved-pages.ts'\ntest('types', () => { const p: YouTubePage = 'watch'; expect(p).toBe('watch') })\n",
})
assert.equal(
  helperInline.status,
  0,
  `inline type import of saved-pages failed:\n${helperInline.output}`,
)
