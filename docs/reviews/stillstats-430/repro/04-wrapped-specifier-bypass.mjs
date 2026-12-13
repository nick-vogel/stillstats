// Repro for Finding 4: lint/no-mocked-database.grit and lint/no-mocked-database-module.grit match
// only bare string literals and import(...) expressions, so parenthesized or `as const` specifiers
// bypass both plugins while Vitest hoists and executes them identically.
//
// Run from repo root:
//   node docs/reviews/stillstats-430/repro/04-wrapped-specifier-bypass.mjs
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const root = process.cwd()
const biome = resolve('node_modules/.bin/biome')

const cases = [
  {
    name: 'parenthesized pg-pool specifier',
    at: 'apps/api/src/paren-pg-pool.test.ts',
    code: "import { vi } from 'vitest'\nvi.mock(('pg-pool'), () => ({}))\n",
  },
  {
    name: 'as const pg/lib/client specifier',
    at: 'apps/api/src/as-const-pg.test.ts',
    code: "import { vi } from 'vitest'\nvi.mock('pg/lib/client' as const, () => ({}))\n",
  },
  {
    name: 'parenthesized relative specifier inside packages/database',
    at: 'packages/database/src/paren-rel.ts',
    code: "import { vi } from 'vitest'\nvi.mock(('./scopes.ts'), () => ({}))\n",
  },
]

const dir = mkdtempSync(join(tmpdir(), 'repro-db-mock-wrapped-'))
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
    console.error('FAIL: wrapped database mock specifiers bypassed Biome plugin lint:')
    for (const c of bypassed) console.error(`  - ${c.name} (${c.at})`)
    process.exit(1)
  }
  console.log('PASS: all wrapped database mock specifiers caught by Biome')
  process.exit(0)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
