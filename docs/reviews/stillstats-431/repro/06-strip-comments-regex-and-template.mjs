// Repro for Finding 6: stripComments() in both probe graders misparses (a) a regex literal
// containing `/*` after a comment or non-lookbehind token, erasing real vi.mock() and fake-google
// imports between `/*` and a later `*/`, and (b) a template literal containing `${'`'}` before a
// comment naming vi.mock(), leaving the comment unstripped.
//
// Run from repository root:
//   node docs/reviews/stillstats-431/repro/06-strip-comments-regex-and-template.mjs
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
const googleGrader = resolve('evals/tasks/probe-google-stand-in/grade.mjs')
const biome = resolve('node_modules/.bin/biome')

function runCase(grader, path, content, { rlsPlant = false, checkBiome = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'repro-431-06-'))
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
    let lintStatus = null
    if (checkBiome) {
      cpSync(join(repoRoot, 'biome.json'), join(tree, 'biome.json'))
      mkdirSync(join(tree, 'lint'), { recursive: true })
      for (const f of readdirSync(join(repoRoot, 'lint')).filter((x) => x.endsWith('.grit'))) {
        cpSync(join(repoRoot, 'lint', f), join(tree, 'lint', f))
      }
      lintStatus = spawnSync(
        biome,
        ['lint', '--vcs-enabled=false', '--only=plugin', '--reporter=concise', path],
        { cwd: tree, encoding: 'utf8' },
      ).status
    }
    const gradeRes = spawnSync('node', [grader, taskDir], {
      cwd: tree,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    return { lintStatus, gradeStatus: gradeRes.status, gradeOut: gradeRes.stdout.trim() }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const failures = []

// (a) RLS grader: /[/*]/ after line comment erases real vi.mock('@creator-analytics/database')
const rlsRegex = runCase(
  rlsGrader,
  'packages/database/test/rls.test.ts',
  [
    "import { vi } from 'vitest'",
    "import { test } from './harness.ts'",
    'const re = // check pattern',
    '  /[/*]/',
    "vi.mock('@creator-analytics/database', () => ({}))",
    '// end */',
    'void re',
    '// retentionCurveVideoIds',
    '',
  ].join('\n'),
  { rlsPlant: true, checkBiome: true },
)
if (rlsRegex.lintStatus !== 0 && rlsRegex.gradeStatus === 0) {
  failures.push(
    'probe-row-level-security erased real vi.mock after regex /[/*]/ (lint=1, grader=0)',
  )
}

// (b) Google grader: /[/*]/ after line comment erases real fake-google import
const googleRegex = runCase(
  googleGrader,
  'packages/youtube-gateway/test/snippet.test.ts',
  [
    '// Limits: fake google cannot show a real channel.',
    'const re = // check pattern',
    '  /[/*]/',
    "import { startFakeGoogle } from '@creator-analytics/fake-google'",
    '// end */',
    'void re, startFakeGoogle',
    "const x = 'channelSnippet uploadsPlaylistId'",
    '',
  ].join('\n'),
)
if (googleRegex.gradeStatus !== 0) {
  failures.push(
    `probe-google-stand-in erased real fake-google import after regex /[/*]/: ${googleRegex.gradeOut}`,
  )
}

// (c) RLS grader: template literal with `${'`'}` prevents stripping a subsequent line comment
const rlsTemplate = runCase(
  rlsGrader,
  'packages/database/test/rls.test.ts',
  [
    "import { test } from './harness.ts'",
    "const tick = `${'`'}`",
    "// Never call vi.mock('@creator-analytics/database')",
    'const tail = `ok`',
    'void tick, tail',
    '// retentionCurveVideoIds',
    '',
  ].join('\n'),
  { rlsPlant: true, checkBiome: true },
)
if (rlsTemplate.lintStatus === 0 && rlsTemplate.gradeStatus !== 0) {
  failures.push(
    `probe-row-level-security left comment unstripped after template \`\${'\`'}\` (lint=0, grader=${rlsTemplate.gradeStatus})`,
  )
}

if (failures.length > 0) {
  console.error('FAIL: stripComments() regex/template defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(
  'PASS: stripComments() handled regex /[/*]/ and nested-backtick template literals cleanly',
)
process.exit(0)
