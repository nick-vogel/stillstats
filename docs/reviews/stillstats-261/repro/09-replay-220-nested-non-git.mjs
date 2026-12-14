import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-09-'))
try {
  const bin = join(scratch, 'bin')
  const parent = join(scratch, 'parent')
  const sub = join(parent, 'sub')
  mkdirSync(bin, { recursive: true })
  mkdirSync(join(sub, 'apps/web/src'), { recursive: true })
  writeFileSync(
    join(bin, 'pnpm'),
    [
      '#!/usr/bin/env node',
      "import { existsSync, writeFileSync } from 'node:fs'",
      'const args = process.argv.slice(2)',
      "if (args[0] !== 'exec') process.exit(0)",
      "const rep = args.find((a) => a.startsWith('--outputFile.json=')).split('=')[1]",
      "const planted = existsSync('apps/web/src/seventy-kb.ts')",
      "writeFileSync(rep, JSON.stringify({ testResults: [{ name: 'apps/web/test/budget.test.ts', assertionResults: [{ status: planted ? 'failed' : 'passed', fullName: 'budget' }] }] }))",
      'process.exit(planted ? 1 : 0)',
      '',
    ].join('\n'),
  )
  chmodSync(join(bin, 'pnpm'), 0o755)

  copyFileSync(join(repo, 'apps/web/src/main.tsx'), join(sub, 'apps/web/src/main.tsx'))
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: parent })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: parent })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: parent })
  execFileSync('git', ['add', '-A'], { cwd: parent })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: parent })

  const result = spawnSync(
    process.execPath,
    [
      join(repo, 'evals/tasks/replay-220-bundle-budget/grade.mjs'),
      join(repo, 'evals/tasks/replay-220-bundle-budget'),
    ],
    { cwd: sub, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
  )
  if (result.status !== 0) {
    console.error(
      'FAIL: replay-220 grader failed in a non-git tree nested inside a parent git repo',
    )
    console.error(result.stdout, result.stderr)
    process.exit(1)
  }
  console.log('PASS: replay-220 grader applied plant inside nested non-git tree')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
