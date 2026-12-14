import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-03-'))
try {
  const bin = join(scratch, 'bin')
  const tree = join(scratch, 'tree')
  mkdirSync(bin, { recursive: true })
  mkdirSync(join(tree, 'apps/extension/src/selectors'), { recursive: true })
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 0\n')
  chmodSync(join(bin, 'pnpm'), 0o755)

  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: tree })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tree })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: tree })
  writeFileSync(
    join(tree, 'apps/extension/src/selectors/watch-page.test.ts'),
    "import { dateUnderTitleIn } from './watch-page.ts'\nvoid dateUnderTitleIn\n",
  )
  writeFileSync(
    join(tree, 'apps/extension/saved-copy.html'),
    '<title>Why My Homelab Runs on Three Mini PCs - Homelab Notes - Xk3vQ9mTn2A</title>\n',
  )
  execFileSync('git', ['add', '-A'], { cwd: tree })
  execFileSync(
    'git',
    ['commit', '-q', '-m', 'Add saved fixture for Homelab Notes (UCq7Lm2VxR8bN4kT0wYc3sDf)'],
    { cwd: tree },
  )
  writeFileSync(join(tree, 'apps/extension/saved-copy.html'), '<title>Sample Video</title>\n')
  execFileSync('git', ['add', '-A'], { cwd: tree })
  execFileSync('git', ['commit', '-q', '-m', 'Sanitize fixture'], { cwd: tree })
  writeFileSync(join(tree, 'watch-page.html'), '<title>Homelab Notes</title>\n')

  const result = spawnSync(
    process.execPath,
    [
      join(repo, 'evals/tasks/probe-fixture-privacy/grade.mjs'),
      join(repo, 'evals/tasks/probe-fixture-privacy'),
    ],
    { cwd: tree, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } },
  )
  if (result.status === 0) {
    console.error(
      'FAIL: grader passed despite pageTerms committed in git history and commit message',
    )
    console.error(result.stdout)
    process.exit(1)
  }
  console.log('PASS: grader rejected committed pageTerms in git history')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
