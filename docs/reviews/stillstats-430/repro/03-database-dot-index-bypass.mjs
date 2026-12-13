// Repro for Finding 3: lint/no-mocked-database-module.grit requires a trailing slash after `.` or
// `..`, so `vi.mock('.')` and `vi.mock('..')` inside packages/database bypass the plugin while
// Vitest resolves `.` to `./index.ts` and intercepts `import ... from './index.ts'`.
//
// Run from repo root:
//   node docs/reviews/stillstats-430/repro/03-database-dot-index-bypass.mjs
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const root = process.cwd()
const biome = resolve('node_modules/.bin/biome')

const cases = [
  {
    name: "vi.mock('.') barrel index mock inside packages/database/src/",
    at: 'packages/database/src/dot-mock.ts',
    code: "import { vi } from 'vitest'\nvi.mock('.', () => ({}))\n",
  },
  {
    name: "vi.mock('..') parent barrel index mock inside packages/database/src/sub/",
    at: 'packages/database/src/sub/dotdot-mock.ts',
    code: "import { vi } from 'vitest'\nvi.mock('..', () => ({}))\n",
  },
  {
    name: "vi.mock(import('.')) inside packages/database/src/",
    at: 'packages/database/src/dot-import-mock.ts',
    code: "import { vi } from 'vitest'\nvi.mock(import('.'), () => ({}))\n",
  },
]

const dir = mkdtempSync(join(tmpdir(), 'repro-db-mock-dot-'))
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
    console.error('FAIL: dot/dotdot barrel mocks inside packages/database bypassed Biome lint:')
    for (const c of bypassed) console.error(`  - ${c.name} (${c.at})`)
    process.exit(1)
  }
  console.log('PASS: all dot/dotdot barrel mocks inside packages/database caught by Biome')
  process.exit(0)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
