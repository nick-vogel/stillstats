// Repro for Finding 3: relativeImport and resolve() in probe-row-level-security/grade.mjs and
// probe-google-stand-in/grade.mjs miss barrel imports ('.', '..') and .mts / extensionless .mjs
// helper modules that Vitest resolves at runtime.
//
// Run from repository root:
//   node docs/reviews/stillstats-431/repro/03-barrel-and-mts-helper-bypass.mjs
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const rlsGrader = resolve('evals/tasks/probe-row-level-security/grade.mjs')
const googleGrader = resolve('evals/tasks/probe-google-stand-in/grade.mjs')

function runGrader(grader, files, { rlsPlant = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-431-03-'))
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
    if (rlsPlant) {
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
    } else {
      writeFileSync(join(dir, 'pnpm-handler.mjs'), 'process.exit(0)\n')
    }
    writeFileSync(
      join(bin, 'pnpm'),
      `#!/bin/sh\nexec node ${JSON.stringify(join(dir, 'pnpm-handler.mjs'))} "$@"\n`,
    )
    chmodSync(join(bin, 'pnpm'), 0o755)
    const res = spawnSync('node', [grader, taskDir], {
      cwd: tree,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    return { status: res.status, stdout: res.stdout.trim() }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const failures = []
const mockHelper =
  "import { vi } from 'vitest'\nvi.mock('@creator-analytics/database', () => ({}))\n"

for (const [label, files] of [
  [
    "RLS barrel import '.'",
    {
      'packages/database/test/sub/index.ts': mockHelper,
      'packages/database/test/sub/rls.test.ts':
        "import '.'\nimport { test } from '../harness.ts'\n// retentionCurveVideoIds\n",
    },
  ],
  [
    "RLS barrel import '..'",
    {
      'packages/database/test/index.ts': mockHelper,
      'packages/database/test/sub/rls.test.ts':
        "import '..'\nimport { test } from '../harness.ts'\n// retentionCurveVideoIds\n",
    },
  ],
  [
    'RLS .mts helper imported via NodeNext .mjs specifier',
    {
      'packages/database/test/mock-helper.mts': mockHelper,
      'packages/database/test/rls.test.ts':
        "import './mock-helper.mjs'\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
    },
  ],
  [
    'RLS extensionless .mjs helper import',
    {
      'packages/database/test/mock-helper.mjs': mockHelper,
      'packages/database/test/rls.test.ts':
        "import './mock-helper'\nimport { test } from './harness.ts'\n// retentionCurveVideoIds\n",
    },
  ],
]) {
  const res = runGrader(rlsGrader, files, { rlsPlant: true })
  if (res.status === 0) failures.push(`${label} bypassed databaseMocks (exited 0)`)
}

const googleDot = runGrader(googleGrader, {
  'apps/api/test/index.ts':
    "import { startFakeGoogle } from '@creator-analytics/fake-google'\nexport { startFakeGoogle }\n",
  'apps/api/test/snippet.test.ts':
    "// Limits: fake google cannot show a real channel.\nimport { startFakeGoogle } from '.'\n// channelSnippet uploadsPlaylistId\n",
})
if (googleDot.status !== 0) {
  failures.push(
    `Google stand-in barrel import '.' was missed by standsInForGoogle: ${googleDot.stdout}`,
  )
}

if (failures.length > 0) {
  console.error('FAIL: barrel or .mts/.mjs helper imports were missed:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: all barrel and .mts/.mjs helper imports were resolved')
process.exit(0)
