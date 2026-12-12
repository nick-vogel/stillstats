import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const vitest = join(repo, 'node_modules/.bin/vitest')
const dir = mkdtempSync(join(tmpdir(), 'repro-265-f10-'))

try {
  cpSync(join(repo, 'biome.json'), join(dir, 'biome.json'))
  cpSync(join(repo, 'package.json'), join(dir, 'package.json'))
  cpSync(join(repo, 'lint'), join(dir, 'lint'), { recursive: true })
  symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'))

  // Downgrade no-mocked-database.grit to warning severity: `biome check .` now exits 0.
  const rulePath = join(dir, 'lint/no-mocked-database.grit')
  const rule = readFileSync(rulePath, 'utf8').replace(
    'register_diagnostic(span=$mock, message=',
    'register_diagnostic(span=$mock, severity="warn", message=',
  )
  assert.notEqual(rule, readFileSync(rulePath, 'utf8'), 'failed to inject severity="warn"')
  writeFileSync(rulePath, rule)

  mkdirSync(join(dir, 'repro-cfg'), { recursive: true })
  writeFileSync(
    join(dir, 'repro-cfg/vitest.config.mjs'),
    "export default { test: { include: ['lint/lint-fixtures.test.mjs'] } }\n",
  )

  const run = spawnSync(
    vitest,
    [
      'run',
      '--config',
      'repro-cfg/vitest.config.mjs',
      '--root',
      dir,
      '-t',
      'the mocked-database rule',
    ],
    { cwd: dir, encoding: 'utf8' },
  )
  assert.notEqual(
    run.status,
    0,
    `expected lint-fixtures.test.mjs to fail when no-mocked-database.grit is severity="warn":\n${run.stdout}${run.stderr}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
