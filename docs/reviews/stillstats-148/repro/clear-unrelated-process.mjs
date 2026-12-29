import { execFile, spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { launchChrome } from '../../../../apps/site/test/screenshot/headless-chrome.ts'

const execFileAsync = promisify(execFile)
const folder = mkdtempSync(join(tmpdir(), 'repro-unrelated-'))
const fakeChrome = join(folder, 'fake-chrome')
writeFileSync(fakeChrome, `#!${process.execPath}\nsetInterval(() => {}, 1000)\n`)
chmodSync(fakeChrome, 0o755)

const prefix = `repro-victim-${process.pid}-`
let victimPid = 0
let launched

try {
  // Spawn a short-lived parent that launches an unrelated process with its own --user-data-dir
  // and a later argument ending in /<prefix>AbCd12, then dies via SIGKILL so the victim gets PPID=1.
  const grandparent = spawn(
    process.execPath,
    [
      '-e',
      `const { spawn } = require('node:child_process');
       const victim = spawn(process.execPath, [
         '-e', 'setInterval(() => {}, 1000)',
         '--',
         '--user-data-dir=/tmp/unrelated-chrome-profile',
         '/tmp/${prefix}AbCd12',
       ], { stdio: 'ignore' });
       console.log(victim.pid);
       process.kill(process.pid, 'SIGKILL');`,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  )
  victimPid = Number(
    await new Promise((resolve) => {
      let out = ''
      grandparent.stdout.on('data', (chunk) => {
        out += String(chunk)
        if (out.includes('\n')) resolve(out.trim())
      })
    }),
  )
  await new Promise((resolve) => grandparent.on('exit', resolve))
  await new Promise((resolve) => setTimeout(resolve, 200))

  const { stdout: before } = await execFileAsync('ps', [
    '-p',
    String(victimPid),
    '-o',
    'pid=,ppid=,command=',
  ])
  console.log('Before launchChrome:', before.trim())

  launched = await launchChrome(prefix, { executable: fakeChrome })
  await new Promise((resolve) => setTimeout(resolve, 200))

  let alive = true
  try {
    process.kill(victimPid, 0)
  } catch {
    alive = false
  }
  if (!alive) {
    console.error(`FAIL: unrelated PPID=1 process ${victimPid} was killed by clearLeftChromes`)
    process.exitCode = 1
  } else {
    console.log(`PASS: unrelated PPID=1 process ${victimPid} survived`)
  }
} finally {
  launched?.close()
  if (victimPid) {
    try {
      process.kill(victimPid, 'SIGKILL')
    } catch {
      // Already dead.
    }
  }
  rmSync(folder, { recursive: true, force: true })
}
