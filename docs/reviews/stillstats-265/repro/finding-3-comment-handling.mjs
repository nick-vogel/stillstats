import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const limitsScript = join(process.cwd(), 'lint/test-limits.mjs')

function runLimits(files) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-265-f3-'))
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

const fakeGoogleComment = runLimits({
  'apps/api/src/pure.test.ts':
    "// Unlike tests that import from '@creator-analytics/fake-google', this test is pure.\nimport { expect, test } from 'vitest'\ntest('pure', () => { expect(1).toBe(1) })\n",
})
assert.equal(
  fakeGoogleComment.status,
  0,
  `comment mentioning fake-google failed:\n${fakeGoogleComment.output}`,
)

const relativeComment = runLimits({
  'apps/extension/src/surfaces/saved-pages.ts': "export const p = 'fixtures/youtube/watch.html'\n",
  'apps/extension/src/surfaces/testing.ts':
    "// loadYouTubePage moved; import it from './saved-pages.ts'\nexport const ok = true\n",
  'apps/extension/src/surfaces/page-watcher.test.ts':
    "import { expect, test } from 'vitest'\nimport { ok } from './testing.ts'\ntest('ok', () => { expect(ok).toBe(true) })\n",
})
assert.equal(
  relativeComment.status,
  0,
  `comment mentioning relative helper failed:\n${relativeComment.output}`,
)

const trailingComment = runLimits({
  'apps/extension/src/selectors/card.ts':
    "export const card = 'ytcd-card' // seen in test/fixtures/studio/dashboard.html\n",
  'apps/extension/src/surfaces/selectors.test.ts':
    "import { expect, test } from 'vitest'\nimport { card } from '../selectors/card.ts'\ntest('card', () => { expect(card).toBe('ytcd-card') })\n",
})
assert.equal(trailingComment.status, 0, `trailing // comment failed:\n${trailingComment.output}`)

const blockCommentLine = runLimits({
  'apps/extension/src/selectors/card.ts':
    "/*\n  Selectors from test/fixtures/studio/dashboard.html\n*/\nexport const card = 'ytcd-card'\n",
  'apps/extension/src/surfaces/selectors.test.ts':
    "import { expect, test } from 'vitest'\nimport { card } from '../selectors/card.ts'\ntest('card', () => { expect(card).toBe('ytcd-card') })\n",
})
assert.equal(
  blockCommentLine.status,
  0,
  `unstarred block comment failed:\n${blockCommentLine.output}`,
)

const codeAfterBlockComment = runLimits({
  'apps/extension/src/surfaces/dash.test.ts':
    "import { readFileSync } from 'node:fs'\nimport { join } from 'node:path'\nimport { test } from 'vitest'\n/* saved page */ const page = readFileSync(join(import.meta.dirname, '../../test/fixtures/studio/dashboard.html'), 'utf8')\ntest('dash', () => { page.includes('<title>') })\n",
})
assert.equal(
  codeAfterBlockComment.status,
  1,
  'expected failure on saved-page read after inline block comment',
)
