import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const runner = join(import.meta.dirname, '../../../../../evals/history/run.mjs')
const dir = mkdtempSync(join(tmpdir(), 'repro-shutdown-spawn-'))
let latePid = null

const isAlive = (pid) => spawnSync('kill', ['-0', String(pid)]).status === 0

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  const readyFile = join(dir, 'ready')
  const pidFile = join(dir, 'late.pid')
  const lateScript = join(dir, 'late.mjs')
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
    lateScript,
    `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(pidFile)}, String(process.pid))\nsetInterval(() => {}, 1000)\n`,
  )
  writeFileSync(
    agent,
    `#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
process.on('SIGTERM', () => {
  const late = spawn(process.execPath, [${JSON.stringify(lateScript)}], { detached: true, stdio: 'ignore' })
  late.unref()
  setTimeout(() => process.exit(0), 200)
})
writeFileSync(${JSON.stringify(readyFile)}, '1')
setInterval(() => {}, 1000)
`,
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
  while (Date.now() < deadline && !existsSync(readyFile)) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }

  child.kill('SIGTERM')
  await ended
  await new Promise((resolve) => setTimeout(resolve, 200))
  latePid = existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8').trim()) : null

  if (latePid && isAlive(latePid)) {
    console.error(`FAIL: process group ${latePid} started during shutdown survived stop`)
    process.exit(1)
  }
  console.log('PASS: process group started during shutdown was terminated')
} finally {
  if (latePid && isAlive(latePid)) {
    try {
      process.kill(latePid, 'SIGKILL')
    } catch {}
  }
  rmSync(dir, { recursive: true, force: true })
}
