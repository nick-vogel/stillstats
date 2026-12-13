// Repro for Finding 1: biome.json restricts no-mocked-database.grit and
// no-mocked-database-module.grit to *.ts and *.tsx, so .mts/.cts/.mjs/.js test helpers and
// .test.mjs suites bypass both Biome plugins while Vitest executes their vi.mock() calls.
//
// Run from repo root:
//   node docs/reviews/stillstats-430/repro/01-non-ts-extension-bypass.mjs
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const root = process.cwd()
const biome = resolve('node_modules/.bin/biome')

const cases = [
  {
    name: 'vi.mock of @creator-analytics/database in .mts src/ helper',
    at: 'apps/api/src/test-helper.mts',
    code: "import { vi } from 'vitest'\nvi.mock('@creator-analytics/database', () => ({}))\n",
  },
  {
    name: 'vi.mock of pg/lib/client in .mjs src/ helper',
    at: 'apps/api/src/test-helper.mjs',
    code: "import { vi } from 'vitest'\nvi.mock('pg/lib/client', () => ({}))\n",
  },
  {
    name: 'vi.mock of pg-pool in .test.mjs file',
    at: 'scripts/db.test.mjs',
    code: "import { vi } from 'vitest'\nvi.mock('pg-pool', () => ({}))\n",
  },
  {
    name: 'relative vi.mock in packages/database/src/ .mts helper',
    at: 'packages/database/src/test-helper.mts',
    code: "import { vi } from 'vitest'\nvi.mock('./scopes.ts', () => ({}))\n",
  },
  {
    name: 'relative vi.mock in packages/database/src/ .mjs helper',
    at: 'packages/database/src/test-helper.mjs',
    code: "import { vi } from 'vitest'\nvi.mock('./scopes.ts', () => ({}))\n",
  },
]

const dir = mkdtempSync(join(tmpdir(), 'repro-db-mock-ext-'))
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
    console.error('FAIL: non-.ts/.tsx database mocks bypassed Biome plugin lint:')
    for (const c of bypassed) console.error(`  - ${c.name} (${c.at})`)
    process.exit(1)
  }
  console.log('PASS: all non-.ts/.tsx database mocks caught by Biome')
  process.exit(0)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
