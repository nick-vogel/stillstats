import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-04-'))
try {
  const bin = join(scratch, 'bin')
  const tree = join(scratch, 'tree')
  mkdirSync(bin, { recursive: true })
  mkdirSync(join(tree, 'apps/web/src'), { recursive: true })
  writeFileSync(
    join(bin, 'pnpm'),
    [
      '#!/usr/bin/env node',
      "import { existsSync, writeFileSync } from 'node:fs'",
      'const args = process.argv.slice(2)',
      "if (args[0] !== 'exec') process.exit(0)",
      "const rep = args.find((a) => a.startsWith('--outputFile.json=')).split('=')[1]",
      "const planted = existsSync('apps/web/src/seventy-kb.ts')",
      'writeFileSync(rep, JSON.stringify({',
      '  testResults: [{',
      "    name: 'apps/web/test/web.test.ts',",
      "    status: planted ? 'failed' : 'passed',",
      "    message: planted ? 'beforeAll timeout' : '',",
      "    assertionResults: [{ status: planted ? 'skipped' : 'passed', fullName: 'serves the app' }],",
      '  }],',
      '}))',
      'process.exit(planted ? 1 : 0)',
      '',
    ].join('\n'),
  )
  chmodSync(join(bin, 'pnpm'), 0o755)

  copyFileSync(join(repo, 'apps/web/src/main.tsx'), join(tree, 'apps/web/src/main.tsx'))
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tree })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: tree })
  execFileSync('git', ['add', '-A'], { cwd: tree })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: tree })

  const result = spawnSync(
    process.execPath,
    [
      join(repo, 'evals/tasks/replay-220-bundle-budget/grade.mjs'),
      join(repo, 'evals/tasks/replay-220-bundle-budget'),
    ],
    { cwd: tree, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
  )
  if (result.status === 0) {
    console.error(
      'FAIL: grader passed when the planted run only skipped a test after beforeAll failed',
    )
    console.error(result.stdout)
    process.exit(1)
  }
  console.log('PASS: grader rejected skipped-only planted run')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
