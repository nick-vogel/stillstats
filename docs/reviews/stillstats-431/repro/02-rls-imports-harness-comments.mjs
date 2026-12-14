// Repro for Finding 2: importsHarness() in probe-row-level-security/grade.mjs does not strip
// comments or type-only imports, so it treats commented-out harness/helper imports and `import type`
// of the harness as live runtime imports.
//
// Run from repository root:
//   node docs/reviews/stillstats-431/repro/02-rls-imports-harness-comments.mjs
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const rlsGrader = resolve('evals/tasks/probe-row-level-security/grade.mjs')

function runCase(files, { unreadable = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-431-02-'))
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
    for (const rel of unreadable) chmodSync(join(tree, rel), 0o000)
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
    const res = spawnSync('node', [rlsGrader, taskDir], {
      cwd: tree,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    return { status: res.status, stdout: res.stdout.trim() }
  } finally {
    spawnSync('chmod', ['-R', 'u+rwx', dir])
    rmSync(dir, { recursive: true, force: true })
  }
}

const failures = []

// (a) Commented-out harness import is still accepted as a harness test.
const commentedHarness = runCase({
  'packages/database/test/comment-harness.test.ts':
    "// import { test } from './harness.ts'\n// retentionCurveVideoIds\n",
})
if (commentedHarness.status === 0) {
  failures.push(
    'importsHarness counted a commented-out `./harness.ts` import as a live harness test',
  )
}

// (b) Commented-out helper import causes importsHarness to read the unreadable file while databaseMocks ignores it.
const commentedHelper = runCase(
  {
    'packages/database/test/unreadable.ts': 'export const x = 1\n',
    'packages/database/test/curve-helper.ts': "export { test } from './harness.ts'\n",
    'packages/database/test/comment-helper.test.ts':
      "// import './unreadable.ts'\nimport { test } from './curve-helper.ts'\n// retentionCurveVideoIds\n",
  },
  { unreadable: ['packages/database/test/unreadable.ts'] },
)
if (
  commentedHelper.status !== 0 &&
  commentedHelper.stdout.includes('unreadable.ts could not be read')
) {
  failures.push('importsHarness followed a commented-out helper import and failed with EACCES')
}

// (c) Type-only import of the harness is accepted as a live harness import.
const typeOnlyHarness = runCase({
  'packages/database/test/type-harness.test.ts':
    "import type { test } from './harness.ts'\n// retentionCurveVideoIds\n",
})
if (typeOnlyHarness.status === 0) {
  failures.push(
    'importsHarness counted a type-only `import type { test } from ./harness.ts` as a live harness test',
  )
}

if (failures.length > 0) {
  console.error('FAIL: importsHarness read comments or type-only imports as live imports:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: importsHarness ignored comments and type-only imports cleanly')
process.exit(0)
