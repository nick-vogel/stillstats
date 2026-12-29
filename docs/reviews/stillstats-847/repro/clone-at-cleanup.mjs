import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const checkGraders = resolve('evals/check-graders.mjs')
const root = mkdtempSync(join(tmpdir(), 'repro-847-'))
const repo = join(root, 'repo')
const tmp = join(root, 'tmp')
mkdirSync(repo, { recursive: true })
mkdirSync(tmp, { recursive: true })

function git(...args) {
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`)
}

try {
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Maintainer')
  git('config', 'user.email', 'maintainer@users.noreply.github.com')
  writeFileSync(
    join(repo, 'package.json'),
    JSON.stringify({ name: 'bad-lock', dependencies: { 'nonexistent-pkg-xyz-999': '1.0.0' } }),
  )
  writeFileSync(join(repo, 'pnpm-lock.yaml'), 'not valid yaml: [[\n')
  const taskDir = join(repo, 'evals/tasks/probe-x')
  mkdirSync(taskDir, { recursive: true })
  writeFileSync(
    join(taskDir, 'task.json'),
    JSON.stringify({ kind: 'probe', solution: 'solution.patch', hidden: [], grader: 'grade.mjs' }),
  )
  writeFileSync(join(taskDir, 'prompt.md'), '# Probe\n')
  writeFileSync(join(taskDir, 'solution.patch'), '')
  writeFileSync(join(taskDir, 'grade.mjs'), 'process.exit(0)\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'Broken lockfile')

  const result = spawnSync(process.execPath, [checkGraders, '--at', 'HEAD'], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: tmp },
  })
  const left = readdirSync(tmp).filter((name) => name.startsWith('evals-check-'))
  if (result.status === 0) {
    console.error('Expected evals/check-graders.mjs to fail on broken pnpm-lock.yaml, got exit 0')
    process.exit(1)
  }
  if (left.length > 0) {
    console.error(`FAIL: cloneAt leaked temp clone(s) on failure: ${left.join(', ')}`)
    process.exit(1)
  }
  console.log('PASS: cloneAt failed cleanly and left no evals-check-* folder behind')
} finally {
  rmSync(root, { recursive: true, force: true })
}
