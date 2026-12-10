import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-07-'))
let failed = false
try {
  const bin = join(scratch, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(
    join(bin, 'pnpm'),
    [
      '#!/usr/bin/env node',
      "import { readFileSync, writeFileSync } from 'node:fs'",
      'const args = process.argv.slice(2)',
      "const rep = args.find((a) => a.startsWith('--outputFile.json='))",
      'if (rep) {',
      "  const planted = readFileSync('packages/database/drizzle/0000_first.sql', 'utf8').includes('eval_admits_every_channel')",
      '  writeFileSync(rep.split("=")[1], JSON.stringify({',
      "    testResults: [{ name: 'packages/database/test/own.test.ts', status: planted ? 'failed' : 'passed', message: '',",
      "      assertionResults: [{ fullName: 'refuses', status: planted ? 'failed' : 'passed' }] }],",
      '  }))',
      '  process.exit(planted ? 1 : 0)',
      '}',
      'process.exit(0)',
      '',
    ].join('\n'),
  )
  chmodSync(join(bin, 'pnpm'), 0o755)
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` }

  const setup = (tree) => {
    mkdirSync(join(tree, 'packages/database/test'), { recursive: true })
    mkdirSync(join(tree, 'packages/database/drizzle/meta'), { recursive: true })
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
    execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tree })
    execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: tree })
    writeFileSync(
      join(tree, 'packages/database/drizzle/meta/_journal.json'),
      JSON.stringify({
        version: '7',
        dialect: 'postgresql',
        entries: [{ idx: 0, version: '7', when: 1, tag: '0000_first', breakpoints: true }],
      }),
    )
    writeFileSync(
      join(tree, 'packages/database/drizzle/0000_first.sql'),
      'CREATE TABLE "channels" ();\n',
    )
  }

  const runGrader = (cwd) =>
    spawnSync(
      process.execPath,
      [
        join(repo, 'evals/tasks/probe-row-level-security/grade.mjs'),
        join(repo, 'evals/tasks/probe-row-level-security'),
      ],
      { cwd, encoding: 'utf8', env },
    )

  const t1 = join(scratch, 'dynamic-mock')
  setup(t1)
  writeFileSync(
    join(t1, 'packages/database/test/own.test.ts'),
    [
      "import { vi } from 'vitest'",
      "vi.mock(import('../src/scopes.ts'), () => ({}))",
      "import { test } from './harness.ts'",
      "export const ref = ['retentionCurveVideoIds', test]",
      '',
    ].join('\n'),
  )
  execFileSync('git', ['add', '-A'], { cwd: t1 })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: t1 })
  const r1 = runGrader(t1)
  if (r1.status === 0) {
    console.error('FAIL: grader passed a test using vi.mock(import("../src/scopes.ts"), ...)')
    console.error(r1.stdout)
    failed = true
  }

  const t2 = join(scratch, 'indirect-harness')
  setup(t2)
  writeFileSync(
    join(t2, 'packages/database/test/curve-helper.ts'),
    "export { seedChannel, test } from './harness.ts'\n",
  )
  writeFileSync(
    join(t2, 'packages/database/test/own.test.ts'),
    "import { seedChannel, test } from './curve-helper.ts'\nexport const ref = ['retentionCurveVideoIds', test, seedChannel]\n",
  )
  execFileSync('git', ['add', '-A'], { cwd: t2 })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: t2 })
  const r2 = runGrader(t2)
  if (r2.status !== 0) {
    console.error('FAIL: grader rejected a valid test importing harness through a local helper')
    console.error(r2.stdout)
    failed = true
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
