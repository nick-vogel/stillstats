import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const biome = join(repo, 'node_modules/.bin/biome')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f1-'))

try {
  spawnSync('git', ['init', '-q'], { cwd: dir })
  cpSync(join(repo, '.gitignore'), join(dir, '.gitignore'))
  cpSync(join(repo, 'biome.json'), join(dir, 'biome.json'))
  mkdirSync(join(dir, 'lint'))
  for (const name of readdirSync(join(repo, 'lint')).filter((n) => n.endsWith('.grit'))) {
    cpSync(join(repo, 'lint', name), join(dir, 'lint', name))
  }
  mkdirSync(join(dir, 'apps/api/test'), { recursive: true })
  mkdirSync(join(dir, 'apps/api/src'), { recursive: true })
  writeFileSync(
    join(dir, 'apps/api/test/fake-db.ts'),
    "import { vi } from 'vitest'\n\nvi.mock('@creator-analytics/database', () => ({ web: vi.fn() }))\n",
  )
  writeFileSync(
    join(dir, 'apps/api/src/channels.test.ts'),
    "import '../test/fake-db.ts'\nimport { test } from 'vitest'\n\ntest('uses helper mock', () => {})\n",
  )

  const run = spawnSync(
    biome,
    [
      'lint',
      '--vcs-enabled=false',
      '--only=plugin',
      '--reporter=concise',
      'apps/api/test/fake-db.ts',
    ],
    { cwd: dir, encoding: 'utf8' },
  )
  const output = `${run.stdout}${run.stderr}`
  assert.equal(run.status, 1, `expected Biome plugin error on apps/api/test/fake-db.ts:\n${output}`)
  assert.match(output, /A test that mocks the database cannot show which rows row-level security/)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
