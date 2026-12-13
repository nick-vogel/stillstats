// Repro for Finding 6: lint/no-mocked-database.grit + biome.json allow database mocks in
// src/ test helpers (like apps/api/src/test-helper.ts, matching repo helpers under src/) and
// bypass exact `pg` check via `pg/lib/client` or `pg-pool`.
//
// Run from repo root:
//   node docs/reviews/stillstats-251/repro/r2-06-no-mocked-database-bypasses.mjs
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const root = process.cwd()
const biome = resolve('node_modules/.bin/biome')

const cases = [
  {
    name: 'vi.mock of @creator-analytics/database in src/ helper',
    at: 'apps/api/src/test-helper.ts',
    code: "import { vi } from 'vitest'\nvi.mock('@creator-analytics/database', () => ({}))\n",
  },
  {
    name: 'vi.mock of pg/lib/client subpath',
    at: 'apps/api/src/pg-subpath.test.ts',
    code: "import { vi } from 'vitest'\nvi.mock('pg/lib/client', () => ({}))\n",
  },
  {
    name: 'vi.mock of pg-pool',
    at: 'apps/api/src/pg-pool.test.ts',
    code: "import { vi } from 'vitest'\nvi.mock('pg-pool', () => ({}))\n",
  },
]

const dir = mkdtempSync(join(tmpdir(), 'repro-db-mock-'))
try {
  cpSync(join(root, 'biome.json'), join(dir, 'biome.json'))
  mkdirSync(join(dir, 'lint'))
  for (const name of readdirSync(join(root, 'lint')).filter((n) => n.endsWith('.grit'))) {
    cpSync(join(root, 'lint', name), join(dir, 'lint', name))
  }
  for (const { at, code } of cases) {
    mkdirSync(join(dir, dirname(at)), { recursive: true })
    writeFileSync(join(dir, at), code)
  }
  const run = spawnSync(
    biome,
    [
      'lint',
      '--vcs-enabled=false',
      '--only=plugin',
      '--reporter=concise',
      ...cases.map((c) => c.at),
    ],
    { cwd: dir, encoding: 'utf8' },
  )
  const output = `${run.stdout}${run.stderr}`
  const bypassed = cases.filter(({ at }) => !output.includes(at))
  if (bypassed.length > 0) {
    console.error('FAIL: database mocks bypassed Biome plugin lint:')
    for (const c of bypassed) console.error(`  - ${c.name} (${c.at})`)
    process.exit(1)
  }
  console.log('PASS: all database mock variants caught by Biome')
  process.exit(0)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
