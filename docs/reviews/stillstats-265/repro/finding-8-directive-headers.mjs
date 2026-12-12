import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const limitsScript = join(process.cwd(), 'lint/test-limits.mjs')

function runLimits(files) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-265-f8-'))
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

const blockDirective = runLimits({
  'apps/extension/src/surfaces/dash.test.ts':
    "/** @vitest-environment jsdom */\n// Limits: a saved page is the page as Chrome drew it. Human step: check live Studio.\nimport { readFileSync } from 'node:fs'\nreadFileSync('../../test/fixtures/studio/dashboard.html', 'utf8')\n",
})
assert.equal(
  blockDirective.status,
  0,
  `block @vitest-environment directive failed:\n${blockDirective.output}`,
)

const biomeIgnoreAll = runLimits({
  'apps/api/src/channels.test.ts':
    "// biome-ignore-all lint/suspicious/noExplicitAny: fixture\n// Limits: fake Google cannot show live quota. Human step: Nick signs in.\nimport { startFakeGoogle } from '@creator-analytics/fake-google'\nstartFakeGoogle()\n",
})
assert.equal(
  biomeIgnoreAll.status,
  0,
  `biome-ignore-all directive above Limits failed:\n${biomeIgnoreAll.output}`,
)
