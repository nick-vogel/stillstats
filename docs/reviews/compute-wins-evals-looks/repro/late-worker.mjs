import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const { runSession, stopSessions } = await import(
  resolve(process.argv[2] ?? 'evals/history/lib/run.mjs')
)
function signalWorker(pid, signal) {
  try {
    return process.kill(pid, signal)
  } catch (err) {
    if (err.code !== 'ESRCH') throw err
    return false
  }
}

const cwd = mkdtempSync(join(tmpdir(), 'history-late-'))
const agent = `
  const { spawn } = require('node:child_process')
  const { writeFileSync } = require('node:fs')
  process.once('SIGTERM', () => {
    const worker = spawn('/bin/sleep', ['20'], { detached: true, cwd: '/', stdio: 'ignore' })
    writeFileSync('worker', String(worker.pid))
    worker.unref()
    setTimeout(() => process.exit(), 350)
  })
  writeFileSync('ready', '')
  setTimeout(() => process.exit(), 15000)
`
const session = runSession({
  command: process.execPath,
  args: ['-e', agent],
  cwd,
  prompt: '',
  minutes: 0.25,
})
try {
  for (let i = 0; i < 500 && !existsSync(join(cwd, 'ready')); i++) await wait(10)
  assert.ok(existsSync(join(cwd, 'ready')))
  const start = Date.now()
  await Promise.all([stopSessions(), session])
  const worker = Number(readFileSync(join(cwd, 'worker'), 'utf8'))
  const alive = signalWorker(worker, 0)
  console.log({ elapsedMs: Date.now() - start, alive })
  assert.equal(alive, false, 'session worker still running after shutdown')
} finally {
  if (existsSync(join(cwd, 'worker'))) {
    signalWorker(Number(readFileSync(join(cwd, 'worker'), 'utf8')), 'SIGKILL')
  }
  rmSync(cwd, { recursive: true, force: true })
}
