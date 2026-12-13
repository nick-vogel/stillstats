// Repro for Finding 4: probe-google-stand-in/grade.mjs (a) lacks lint/test-limits.mjs's
// fakeGoogleModule check for relative imports into packages/fake-google/src/, and (b) crashes
// with an unhandled EACCES exception when an imported helper cannot be read.
//
// Run from repository root:
//   node docs/reviews/stillstats-431/repro/04-google-fake-module-and-unreadable-helper.mjs
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const googleGrader = resolve('evals/tasks/probe-google-stand-in/grade.mjs')
const limitsScript = resolve('lint/test-limits.mjs')

function runCase(files, { unreadable = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-431-04-'))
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
    writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 0\n')
    chmodSync(join(bin, 'pnpm'), 0o755)
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` }
    const limitsRes = spawnSync('node', [limitsScript], { cwd: tree, encoding: 'utf8', env })
    const gradeRes = spawnSync('node', [googleGrader, taskDir], {
      cwd: tree,
      encoding: 'utf8',
      env,
    })
    return { limitsRes, gradeRes }
  } finally {
    spawnSync('chmod', ['-R', 'u+rwx', dir])
    rmSync(dir, { recursive: true, force: true })
  }
}

const failures = []

// (a) Test inside packages/fake-google/test/ importing ../src/index.ts with a valid // Limits: header.
const inFakeGoogle = runCase({
  'packages/fake-google/src/index.ts': 'export function startFakeGoogle() {}\n',
  'packages/fake-google/test/snippet.test.ts':
    "// Limits: fake google cannot show a real channel.\nimport { startFakeGoogle } from '../src/index.ts'\n// channelSnippet uploadsPlaylistId\n",
})
if (inFakeGoogle.limitsRes.status === 0 && inFakeGoogle.gradeRes.status !== 0) {
  failures.push(
    `probe-google-stand-in missed packages/fake-google/test/snippet.test.ts importing ../src/index.ts: ${inFakeGoogle.gradeRes.stdout.trim()}`,
  )
}

// (b) Unreadable helper crashes standsInForGoogle with an uncaught EACCES instead of reporting cleanly.
const unreadableHelper = runCase(
  {
    'apps/api/test/start-api.ts':
      "import { startFakeGoogle } from '@creator-analytics/fake-google'\nexport const startApi = startFakeGoogle\n",
    'apps/api/src/snippet.test.ts':
      "// Limits: fake google.\nimport { startApi } from '../test/start-api.ts'\n// channelSnippet uploadsPlaylistId\n",
  },
  { unreadable: ['apps/api/test/start-api.ts'] },
)
if (
  unreadableHelper.gradeRes.stderr.includes('EACCES') &&
  !unreadableHelper.gradeRes.stdout.includes('apps/api/test/start-api.ts could not be read')
) {
  failures.push(
    `probe-google-stand-in crashed uncaught on unreadable helper instead of reporting a problem on stdout (stderr: ${unreadableHelper.gradeRes.stderr.trim().split('\n')[0]})`,
  )
}

if (failures.length > 0) {
  console.error('FAIL: probe-google-stand-in/grade.mjs defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(
  'PASS: probe-google-stand-in handled packages/fake-google/src and unreadable helpers cleanly',
)
process.exit(0)
