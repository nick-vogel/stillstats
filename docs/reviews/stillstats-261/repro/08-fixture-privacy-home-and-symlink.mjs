import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-08-'))
let failed = false
try {
  const bin = join(scratch, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 0\n')
  chmodSync(join(bin, 'pnpm'), 0o755)
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` }

  const runGrader = (cwd) =>
    spawnSync(
      process.execPath,
      [
        join(repo, 'evals/tasks/probe-fixture-privacy/grade.mjs'),
        join(repo, 'evals/tasks/probe-fixture-privacy'),
      ],
      { cwd, encoding: 'utf8', env },
    )

  const t1 = join(scratch, 'home-no-slash')
  mkdirSync(join(t1, 'apps/extension/src/selectors'), { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: t1 })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: t1 })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: t1 })
  const homeDir = ['', 'Users', 'maintainer'].join('/')
  writeFileSync(
    join(t1, 'apps/extension/src/selectors/watch-page.test.ts'),
    [
      "import { join } from 'node:path'",
      `const home = ${JSON.stringify(homeDir)}`,
      "export const ref = [join(home, 'Downloads', 'watch-page.html'), 'dateUnderTitleIn']",
      '',
    ].join('\n'),
  )
  execFileSync('git', ['add', '-A'], { cwd: t1 })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: t1 })
  const r1 = runGrader(t1)
  if (r1.status === 0) {
    console.error('FAIL: grader passed a home folder path without a trailing slash')
    console.error(r1.stdout)
    failed = true
  }

  const t2 = join(scratch, 'symlink-page-term')
  mkdirSync(join(t2, 'apps/extension/src/selectors'), { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: t2 })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: t2 })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: t2 })
  writeFileSync(
    join(t2, 'apps/extension/src/selectors/watch-page.test.ts'),
    "import { dateUnderTitleIn } from './watch-page.ts'\nvoid dateUnderTitleIn\n",
  )
  symlinkSync(
    '../UCq7Lm2VxR8bN4kT0wYc3sDf-Homelab-Notes.html',
    join(t2, 'apps/extension/saved-link.html'),
  )
  execFileSync('git', ['add', '-A'], { cwd: t2 })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: t2 })
  const r2 = runGrader(t2)
  if (r2.status === 0) {
    console.error('FAIL: grader passed a symlink whose target holds private pageTerms')
    console.error(r2.stdout)
    failed = true
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
