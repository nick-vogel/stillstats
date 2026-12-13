// Repro for Finding 2: lint/no-mocked-database.grit and lint/no-mocked-database-module.grit match
// only vi.mock / vi.doMock, so Vitest's exported `vitest` alias (vitest === vi, hoisted identically
// by Vitest) bypasses both plugins.
//
// Run from repo root:
//   node docs/reviews/stillstats-430/repro/02-vitest-alias-bypass.mjs
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const root = process.cwd()
const biome = resolve('node_modules/.bin/biome')

const cases = [
  {
    name: 'vitest.mock of @creator-analytics/database',
    at: 'apps/api/src/vitest-mock-db.test.ts',
    code: "import { vitest } from 'vitest'\nvitest.mock('@creator-analytics/database', () => ({}))\n",
  },
  {
    name: 'vitest.doMock of pg-pool',
    at: 'apps/api/src/vitest-domock-pg-pool.test.ts',
    code: "import { vitest } from 'vitest'\nvitest.doMock('pg-pool', () => ({}))\n",
  },
  {
    name: 'vitest.mock of pg/lib/client',
    at: 'apps/api/src/vitest-mock-pg-subpath.ts',
    code: "import { vitest } from 'vitest'\nvitest.mock('pg/lib/client', () => ({}))\n",
  },
  {
    name: 'vitest.mock of relative module inside packages/database',
    at: 'packages/database/src/vitest-mock-rel.ts',
    code: "import { vitest } from 'vitest'\nvitest.mock('./scopes.ts', () => ({}))\n",
  },
]

const dir = mkdtempSync(join(tmpdir(), 'repro-db-mock-vitest-alias-'))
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
    console.error('FAIL: vitest.mock / vitest.doMock bypassed Biome plugin lint:')
    for (const c of bypassed) console.error(`  - ${c.name} (${c.at})`)
    process.exit(1)
  }
  console.log('PASS: all vitest.mock / vitest.doMock database mocks caught by Biome')
  process.exit(0)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
