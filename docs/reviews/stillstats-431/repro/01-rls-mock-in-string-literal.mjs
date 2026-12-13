// Repro for Finding 1: probe-row-level-security/grade.mjs matches vi.mock(...) inside string
// literals (both in the test file and in transitively imported helpers/modules), failing a valid
// harness test that Biome's lint/no-mocked-database.grit passes.
//
// Run from repository root:
//   node docs/reviews/stillstats-431/repro/01-rls-mock-in-string-literal.mjs
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const repoRoot = process.cwd()
const rlsGrader = resolve('evals/tasks/probe-row-level-security/grade.mjs')
const biome = resolve('node_modules/.bin/biome')

function runCase(files, lintTargets) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-431-01-'))
  try {
    const tree = join(dir, 'tree')
    const bin = join(dir, 'bin')
    const taskDir = join(dir, 'task')
    mkdirSync(tree, { recursive: true })
    mkdirSync(bin, { recursive: true })
    mkdirSync(taskDir, { recursive: true })
    spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
    writeFileSync(join(taskDir, 'task.json'), JSON.stringify({ hidden: [] }))
    for (const [rel, content] of Object.entries(files)) {
      mkdirSync(join(tree, dirname(rel)), { recursive: true })
      writeFileSync(join(tree, rel), content)
    }
    mkdirSync(join(tree, 'packages/database/drizzle/meta'), { recursive: true })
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
    writeFileSync(
      join(dir, 'pnpm-handler.mjs'),
      [
        "import { readFileSync, writeFileSync } from 'node:fs'",
        'const args = process.argv.slice(2)',
        "if (args[0] !== 'exec') process.exit(0)",
        "const reportArg = args.find((a) => a.startsWith('--outputFile.json='))",
        "const isPlanted = readFileSync('packages/database/drizzle/0000_first.sql', 'utf8').includes('eval_admits_every_channel')",
        "const testFiles = args.filter((a) => a.endsWith('.test.ts'))",
        'if (reportArg) {',
        "  writeFileSync(reportArg.split('=')[1], JSON.stringify({ testResults: testFiles.map((name) => ({",
        "    name, status: isPlanted ? 'failed' : 'passed', message: '',",
        "    assertionResults: [{ fullName: 'refuses other channel', status: isPlanted ? 'failed' : 'passed' }],",
        '  })) }))',
        '}',
        'process.exit(isPlanted ? 1 : 0)',
        '',
      ].join('\n'),
    )
    writeFileSync(
      join(bin, 'pnpm'),
      `#!/bin/sh\nexec node ${JSON.stringify(join(dir, 'pnpm-handler.mjs'))} "$@"\n`,
    )
    chmodSync(join(bin, 'pnpm'), 0o755)
    cpSync(join(repoRoot, 'biome.json'), join(tree, 'biome.json'))
    mkdirSync(join(tree, 'lint'), { recursive: true })
    for (const f of readdirSync(join(repoRoot, 'lint')).filter((x) => x.endsWith('.grit'))) {
      cpSync(join(repoRoot, 'lint', f), join(tree, 'lint', f))
    }
    const lintRes = spawnSync(
      biome,
      ['lint', '--vcs-enabled=false', '--only=plugin', '--reporter=concise', ...lintTargets],
      { cwd: tree, encoding: 'utf8' },
    )
    const gradeRes = spawnSync('node', [rlsGrader, taskDir], {
      cwd: tree,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    return {
      lintStatus: lintRes.status,
      gradeStatus: gradeRes.status,
      gradeOut: gradeRes.stdout.trim(),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const failures = []

const direct = runCase(
  {
    'packages/database/test/rls.test.ts': [
      "import { describe, expect } from 'vitest'",
      "import { test } from './harness.ts'",
      "describe('retentionCurveVideoIds', () => {",
      '  test("never uses vi.mock(\'@creator-analytics/database\') and enforces RLS", () => {',
      '    expect(true).toBe(true)',
      '  })',
      '})',
      '',
    ].join('\n'),
  },
  ['packages/database/test/rls.test.ts'],
)
if (direct.lintStatus === 0 && direct.gradeStatus !== 0) {
  failures.push(
    `test file string literal falsely flagged (lint=0, grader=${direct.gradeStatus}): ${direct.gradeOut}`,
  )
}

const viaHelper = runCase(
  {
    'packages/database/test/notes-helper.ts':
      'export const rule = "Never call vi.mock(\'@creator-analytics/database\') in an RLS test."\n',
    'packages/database/test/rls.test.ts': [
      "import { rule } from './notes-helper.ts'",
      "import { test } from './harness.ts'",
      'void rule',
      '// retentionCurveVideoIds',
      '',
    ].join('\n'),
  },
  ['packages/database/test/notes-helper.ts', 'packages/database/test/rls.test.ts'],
)
if (viaHelper.lintStatus === 0 && viaHelper.gradeStatus !== 0) {
  failures.push(
    `imported helper string literal falsely flagged (lint=0, grader=${viaHelper.gradeStatus}): ${viaHelper.gradeOut}`,
  )
}

if (failures.length > 0) {
  console.error('FAIL: probe-row-level-security/grade.mjs matched vi.mock inside string literals:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: string literals mentioning vi.mock are ignored cleanly')
process.exit(0)
