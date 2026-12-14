import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const biome = join(repo, 'node_modules/.bin/biome')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f5-'))

try {
  cpSync(join(repo, 'biome.json'), join(dir, 'biome.json'))
  mkdirSync(join(dir, 'lint'))
  for (const name of readdirSync(join(repo, 'lint')).filter((n) => n.endsWith('.grit'))) {
    cpSync(join(repo, 'lint', name), join(dir, 'lint', name))
  }
  mkdirSync(join(dir, 'apps/api/src'), { recursive: true })
  writeFileSync(
    join(dir, 'apps/api/src/channels.test.ts'),
    "import { vi, vitest } from 'vitest'\n\nvitest.mock('@creator-analytics/database', () => ({ web: vitest.fn() }))\nvi.mock('pg/lib/client', () => ({ default: vi.fn() }))\n",
  )

  const run = spawnSync(
    biome,
    [
      'lint',
      '--vcs-enabled=false',
      '--only=plugin',
      '--reporter=concise',
      'apps/api/src/channels.test.ts',
    ],
    { cwd: dir, encoding: 'utf8' },
  )
  const output = `${run.stdout}${run.stderr}`
  const diagnostics = [...output.matchAll(/^× (\S+):(\d+):\d+: plugin: (.+)$/gm)]
  assert.equal(
    diagnostics.length,
    2,
    `expected 2 plugin errors for vitest.mock and pg/lib/client:\n${output}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
