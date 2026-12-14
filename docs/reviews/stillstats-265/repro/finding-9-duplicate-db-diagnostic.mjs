import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const biome = join(repo, 'node_modules/.bin/biome')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f9-'))

try {
  cpSync(join(repo, 'biome.json'), join(dir, 'biome.json'))
  mkdirSync(join(dir, 'lint'))
  for (const name of readdirSync(join(repo, 'lint')).filter((n) => n.endsWith('.grit'))) {
    cpSync(join(repo, 'lint', name), join(dir, 'lint', name))
  }
  mkdirSync(join(dir, 'packages/database/test'), { recursive: true })
  writeFileSync(
    join(dir, 'packages/database/test/scopes.test.ts'),
    "import { vi } from 'vitest'\n\nvi.mock('./database-urls.ts')\n",
  )

  const run = spawnSync(
    biome,
    [
      'lint',
      '--vcs-enabled=false',
      '--only=plugin',
      '--reporter=concise',
      'packages/database/test/scopes.test.ts',
    ],
    { cwd: dir, encoding: 'utf8' },
  )
  const output = `${run.stdout}${run.stderr}`
  const diagnostics = [...output.matchAll(/^× (\S+):(\d+):\d+: plugin: (.+)$/gm)]
  assert.equal(
    diagnostics.length,
    1,
    `expected 1 diagnostic on line 3, got ${diagnostics.length}:\n${output}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
