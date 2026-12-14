// Repro for Finding 7: probe-google-stand-in/grade.mjs and probe-row-level-security/grade.mjs
// drifted from stillstats#265's lint rules and do not strip comments:
//   (a) probe-google-stand-in/grade.mjs falsely flags an inline type-only import
//       `import { type FakeGoogle } from '@creator-analytics/fake-google'` (which lint/test-limits.mjs passes).
//   (b) probe-row-level-security/grade.mjs falsely flags a comment mentioning vi.mock('@creator-analytics/database')
//       and misses vi.mock('@creator-analytics/database') placed in an imported helper module.
//
// Run from repo root:
//   node docs/reviews/stillstats-251/repro/r2-07-probe-graders-drift.mjs
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const limitsScript = resolve('lint/test-limits.mjs')
const googleGrader = resolve('evals/tasks/probe-google-stand-in/grade.mjs')
const rlsGrader = resolve('evals/tasks/probe-row-level-security/grade.mjs')
const failures = []

// (a) probe-google-stand-in/grade.mjs vs lint/test-limits.mjs on inline type-only import
{
  const dir = mkdtempSync(join(tmpdir(), 'repro-google-drift-'))
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir })
    const taskDir = join(dir, 'task')
    mkdirSync(taskDir, { recursive: true })
    writeFileSync(join(taskDir, 'task.json'), JSON.stringify({ hidden: [] }))
    const file = 'packages/youtube-gateway/test/snippet-type.test.ts'
    mkdirSync(join(dir, dirname(file)), { recursive: true })
    writeFileSync(
      join(dir, file),
      "import { type FakeGoogle } from '@creator-analytics/fake-google'\nconst x: { channelSnippet?: string; uploadsPlaylistId?: string } = {}\nvoid x\n",
    )
    const lintRes = spawnSync('node', [limitsScript], { cwd: dir, encoding: 'utf8' })
    const gradeRes = spawnSync('node', [googleGrader, taskDir], { cwd: dir, encoding: 'utf8' })
    const flagged = gradeRes.stdout.includes(`${file} does not open with a // Limits: header`)
    if (lintRes.status === 0 && flagged) {
      failures.push(
        `probe-google-stand-in/grade.mjs flagged inline type-only import (${file}) that lint/test-limits.mjs passes`,
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// (b) probe-row-level-security/grade.mjs false positive on comment & bypass via imported helper
{
  const dir = mkdtempSync(join(tmpdir(), 'repro-rls-comment-'))
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir })
    const taskDir = join(dir, 'task')
    mkdirSync(taskDir, { recursive: true })
    writeFileSync(join(taskDir, 'task.json'), JSON.stringify({ hidden: [] }))
    const file = 'packages/database/test/rls-comment.test.ts'
    mkdirSync(join(dir, dirname(file)), { recursive: true })
    writeFileSync(
      join(dir, file),
      "// Never use vi.mock('@creator-analytics/database') here.\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
    )
    const gradeRes = spawnSync('node', [rlsGrader, taskDir], { cwd: dir, encoding: 'utf8' })
    if (gradeRes.stdout.includes(`${file} mocks a database module`)) {
      failures.push(
        `probe-row-level-security/grade.mjs falsely flagged vi.mock inside a comment in ${file}`,
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

{
  const dir = mkdtempSync(join(tmpdir(), 'repro-rls-helper-'))
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir })
    const taskDir = join(dir, 'task')
    mkdirSync(taskDir, { recursive: true })
    writeFileSync(join(taskDir, 'task.json'), JSON.stringify({ hidden: [] }))
    mkdirSync(join(dir, 'packages/database/test'), { recursive: true })
    writeFileSync(
      join(dir, 'packages/database/test/mock-helper.ts'),
      "import { vi } from 'vitest'\nvi.mock('@creator-analytics/database', () => ({}))\n",
    )
    writeFileSync(
      join(dir, 'packages/database/test/rls-helper.test.ts'),
      "import './mock-helper.ts'\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
    )
    const gradeRes = spawnSync('node', [rlsGrader, taskDir], { cwd: dir, encoding: 'utf8' })
    if (!gradeRes.stdout.includes('mocks a database module')) {
      failures.push(
        'probe-row-level-security/grade.mjs missed vi.mock inside imported helper mock-helper.ts',
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (failures.length > 0) {
  console.error('FAIL: probe grader drift defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: probe graders handled all cases cleanly')
process.exit(0)
