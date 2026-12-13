// Repro for Finding 5: probe-row-level-security/grade.mjs disagrees with lint/no-mocked-database.grit
// in both directions:
//   (a) false positive: flags mocks of non-database `*harness*` / `*scopes*` modules outside
//       packages/database/ (which Biome's lint/no-mocked-database.grit explicitly allows);
//   (b) bypass: misses multiline `vi\n  .mock(...)` and spaced `vi.mock (...)` / `vi.mock(import (...))`
//       calls that Biome rejects and Vitest executes.
//
// Run from repository root:
//   node docs/reviews/stillstats-431/repro/05-rls-grit-drift-harness-scopes-and-whitespace.mjs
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

function runCase(path, content) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-431-05-'))
  try {
    const tree = join(dir, 'tree')
    const bin = join(dir, 'bin')
    const taskDir = join(dir, 'task')
    mkdirSync(tree, { recursive: true })
    mkdirSync(bin, { recursive: true })
    mkdirSync(taskDir, { recursive: true })
    spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
    writeFileSync(join(taskDir, 'task.json'), JSON.stringify({ hidden: [] }))
    mkdirSync(join(tree, dirname(path)), { recursive: true })
    writeFileSync(join(tree, path), content)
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
      ['lint', '--vcs-enabled=false', '--only=plugin', '--reporter=concise', path],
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

for (const [label, path, content] of [
  [
    'non-database reporting-harness mock in apps/worker',
    'apps/worker/test/rls.test.ts',
    "vi.mock('./reporting-harness.ts')\nimport { test } from '@creator-analytics/database/testing'\n// retentionCurveVideoIds\n",
  ],
  [
    'non-database oauth-scopes mock in apps/api',
    'apps/api/test/rls.test.ts',
    "vi.mock('../src/oauth-scopes.ts')\nimport { test } from '@creator-analytics/database/testing'\n// retentionCurveVideoIds\n",
  ],
]) {
  const r = runCase(path, content)
  if (r.lintStatus === 0 && r.gradeStatus !== 0) {
    failures.push(`false positive on ${label} (lint=0, grader=${r.gradeStatus})`)
  }
}

for (const [label, content] of [
  [
    'multiline vi\\n  .mock',
    "vi\n  .mock('@creator-analytics/database', () => ({}))\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
  ],
  [
    'spaced vi.mock (',
    "vi.mock ('@creator-analytics/database', () => ({}))\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
  ],
  [
    'spaced vi.mock(import (...))',
    "vi.mock(import ('@creator-analytics/database'), () => ({}))\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
  ],
]) {
  const r = runCase('packages/database/test/rls.test.ts', content)
  if (r.lintStatus !== 0 && r.gradeStatus === 0) {
    failures.push(`bypass on ${label} (lint=${r.lintStatus}, grader=0)`)
  }
}

if (failures.length > 0) {
  console.error(
    'FAIL: probe-row-level-security/grade.mjs drifted from lint/no-mocked-database.grit:',
  )
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: probe-row-level-security/grade.mjs agrees with lint/no-mocked-database.grit')
process.exit(0)
