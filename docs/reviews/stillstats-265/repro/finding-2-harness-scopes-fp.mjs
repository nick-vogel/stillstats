import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const biome = join(repo, 'node_modules/.bin/biome')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f2-'))

try {
  cpSync(join(repo, 'biome.json'), join(dir, 'biome.json'))
  mkdirSync(join(dir, 'lint'))
  for (const name of readdirSync(join(repo, 'lint')).filter((n) => n.endsWith('.grit'))) {
    cpSync(join(repo, 'lint', name), join(dir, 'lint', name))
  }
  mkdirSync(join(dir, 'apps/worker/test'), { recursive: true })
  mkdirSync(join(dir, 'packages/token-vault/src'), { recursive: true })
  writeFileSync(
    join(dir, 'apps/worker/test/jobs.test.ts'),
    "import { vi } from 'vitest'\n\nvi.mock('./reporting-harness.ts', () => ({ reportingStub: vi.fn() }))\n",
  )
  writeFileSync(
    join(dir, 'packages/token-vault/src/vault.test.ts'),
    "import { vi } from 'vitest'\n\nvi.mock('./oauth-scopes.ts', () => ({ scopes: [] }))\n",
  )

  const run = spawnSync(
    biome,
    [
      'lint',
      '--vcs-enabled=false',
      '--only=plugin',
      '--reporter=concise',
      'apps/worker/test/jobs.test.ts',
      'packages/token-vault/src/vault.test.ts',
    ],
    { cwd: dir, encoding: 'utf8' },
  )
  const output = `${run.stdout}${run.stderr}`
  assert.equal(
    run.status,
    0,
    `expected no plugin error on non-database harness/scopes mocks:\n${output}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
