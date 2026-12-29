import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const runner = join(import.meta.dirname, '../../../../../evals/history/run.mjs')
const dir = mkdtempSync(join(tmpdir(), 'repro-reparented-bg-'))
let bgPid = null

const isAlive = (pid) => spawnSync('kill', ['-0', String(pid)]).status === 0

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  const pidFile = join(dir, 'bg.pid')
  const bgScript = join(dir, 'bg.mjs')
  const helperScript = join(dir, 'helper.mjs')
  const agent = join(dir, 'agent.mjs')

  mkdirSync(repo, { recursive: true })
  mkdirSync(task, { recursive: true })
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q')
  writeFileSync(join(repo, 'a.txt'), 'a')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')
  writeFileSync(join(task, 'prompt.md'), 'hi')
  writeFileSync(join(task, 'grade.mjs'), 'export const grade = () => [{ name: "ok", pass: true }]')

  writeFileSync(
    bgScript,
    `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(pidFile)}, String(process.pid))\nsetInterval(() => {}, 1000)\n`,
  )
  writeFileSync(
    helperScript,
    `import { spawn } from 'node:child_process'\nconst bg = spawn(process.execPath, [${JSON.stringify(bgScript)}], { stdio: 'ignore' })\nbg.unref()\nprocess.exit(0)\n`,
  )
  writeFileSync(
    agent,
    `#!/usr/bin/env node\nimport { spawn } from 'node:child_process'\nconst helper = spawn(process.execPath, [${JSON.stringify(helperScript)}], { detached: true, stdio: 'ignore' })\nhelper.unref()\nsetInterval(() => {}, 1000)\n`,
    { mode: 0o755 },
  )

  const child = spawn(
    process.execPath,
    [
      runner,
      '--out',
      join(dir, 'out'),
      '--tasks',
      join(dir, 'tasks'),
      '--trials',
      '1',
      '--agent',
      agent,
    ],
    { cwd: repo, env: { ...process.env, TMPDIR: dir }, stdio: 'ignore' },
  )
  const ended = new Promise((resolve) => child.on('close', resolve))

  const deadline = Date.now() + 8000
  while (Date.now() < deadline && !existsSync(pidFile)) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  await new Promise((resolve) => setTimeout(resolve, 200))
  bgPid = Number(readFileSync(pidFile, 'utf8').trim())

  child.kill('SIGTERM')
  await ended

  if (isAlive(bgPid)) {
    console.error(`FAIL: reparented background process ${bgPid} survived runner SIGTERM`)
    process.exit(1)
  }
  console.log('PASS: reparented background process was terminated')
} finally {
  if (bgPid && isAlive(bgPid)) {
    try {
      process.kill(bgPid, 'SIGKILL')
    } catch {}
  }
  rmSync(dir, { recursive: true, force: true })
}
