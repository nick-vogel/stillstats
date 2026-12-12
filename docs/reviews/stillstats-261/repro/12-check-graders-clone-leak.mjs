import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repo = process.cwd()
const scratch = mkdtempSync(join(tmpdir(), 'repro-12-'))
try {
  const testRepo = join(scratch, 'repo')
  const tmp = join(scratch, 'tmp')
  const bin = join(scratch, 'bin')
  mkdirSync(join(testRepo, 'evals/tasks/p1'), { recursive: true })
  mkdirSync(tmp, { recursive: true })
  mkdirSync(bin, { recursive: true })

  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: testRepo })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: testRepo })
  execFileSync('git', ['config', 'user.email', 'test@users.noreply.github.com'], { cwd: testRepo })
  writeFileSync(join(testRepo, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n")
  writeFileSync(
    join(testRepo, 'evals/tasks/p1/task.json'),
    JSON.stringify({ kind: 'probe', solution: 'solution.patch', hidden: [], grader: 'grade.mjs' }),
  )
  writeFileSync(join(testRepo, 'evals/tasks/p1/prompt.md'), '# p1\n')
  writeFileSync(join(testRepo, 'evals/tasks/p1/solution.patch'), '')
  writeFileSync(join(testRepo, 'evals/tasks/p1/grade.mjs'), 'process.exit(0)\n')
  execFileSync('git', ['add', '-A'], { cwd: testRepo })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: testRepo })

  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\necho "simulated pnpm install failure" >&2\nexit 1\n')
  chmodSync(join(bin, 'pnpm'), 0o755)

  spawnSync(process.execPath, [join(repo, 'evals/check-graders.mjs')], {
    cwd: testRepo,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: tmp, PATH: `${bin}:${process.env.PATH}` },
  })
  const leaked = readdirSync(tmp).filter((name) => name.startsWith('evals-check-'))
  if (leaked.length > 0) {
    console.error('FAIL: check-graders.mjs leaked temporary clone directory:', leaked.join(', '))
    process.exit(1)
  }
  console.log('PASS: no temporary clone leaked on cloneAt failure')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
