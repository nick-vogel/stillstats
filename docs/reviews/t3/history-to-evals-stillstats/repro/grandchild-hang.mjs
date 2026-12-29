import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runner = fileURLToPath(new URL('../../../../../evals/history/run.mjs', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'repro-grandchild-'))
const pidFile = join(dir, 'grandchild.pid')

const isAlive = (pid) => spawnSync('kill', ['-0', String(pid)]).status === 0

let gpid
let proc

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  mkdirSync(repo, { recursive: true })
  mkdirSync(task, { recursive: true })
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'AGENTS.md'), 'rules')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')

  const agent = join(dir, 'agent.mjs')
  writeFileSync(
    agent,
    `#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn('sleep', ['30'], { stdio: 'inherit' })
writeFileSync(${JSON.stringify(pidFile)}, String(child.pid))
console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'none' }))
setInterval(() => {}, 1000)
`,
    { mode: 0o755 },
  )
  writeFileSync(join(task, 'prompt.md'), 'do it')
  writeFileSync(
    join(task, 'grade.mjs'),
    'export const grade = () => [{ name: "ok", pass: true, detail: "" }]',
  )

  proc = spawn(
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
    { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let exited = false
  proc.on('close', () => {
    exited = true
  })

  const waitPid = Date.now()
  while (!existsSync(pidFile) && Date.now() - waitPid < 5000) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  gpid = Number(readFileSync(pidFile, 'utf8'))

  proc.kill('SIGTERM')
  const waitExit = Date.now()
  while (!exited && Date.now() - waitExit < 6500) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }

  const grandchildAlive = isAlive(gpid)
  if (!exited || grandchildAlive) {
    console.error(`FAIL: exited=${exited}, grandchildAlive=${grandchildAlive} (pid=${gpid})`)
    process.exit(1)
  }
  console.log('PASS: runner exited and grandchild was terminated')
} finally {
  if (gpid) {
    try {
      process.kill(gpid, 'SIGKILL')
    } catch {}
  }
  if (proc) {
    try {
      proc.kill('SIGKILL')
    } catch {}
  }
  await new Promise((resolve) => setTimeout(resolve, 100))
  rmSync(dir, { recursive: true, force: true })
}
