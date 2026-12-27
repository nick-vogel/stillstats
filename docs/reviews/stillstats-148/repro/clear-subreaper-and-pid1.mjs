import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const repoRoot = process.cwd()

const subreaperScript = `
import { execFile, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const folder = mkdtempSync(join(tmpdir(), 'repro-subreaper-'))
const fake = join(folder, 'fake-chrome')
writeFileSync(fake, '#!' + process.execPath + '\\nsetInterval(() => {}, 1000)\\n')
chmodSync(fake, 0o755)
const prefix = 'repro-subreaper-'
const launcher = 'file:///work/apps/site/test/screenshot/headless-chrome.ts'
const script = spawn(process.execPath, [
  '--input-type=module', '--eval',
  'const { launchChrome } = await import(' + JSON.stringify(launcher) + ');' +
  'const { profile } = await launchChrome(' + JSON.stringify(prefix) + ');' +
  'console.log(profile); setInterval(() => {}, 1000);',
], { env: { ...process.env, CHROME_PATH: fake }, stdio: ['ignore', 'pipe', 'inherit'] })
const profile = await new Promise((resolve) => script.stdout.on('data', (d) => resolve(String(d).trim())))
script.kill('SIGKILL')
await new Promise((resolve) => script.on('exit', resolve))
await new Promise((resolve) => setTimeout(resolve, 200))

const { launchChrome } = await import(launcher)
const next = await launchChrome(prefix, { executable: fake })
await new Promise((resolve) => setTimeout(resolve, 200))
const { stdout } = await promisify(execFile)('ps', ['-axww', '-o', 'pid=,ppid=,command='])
const alive = stdout.split('\\n').filter((line) => line.includes('--user-data-dir=') && line.includes('/' + prefix))
const orphanAlive = alive.some((line) => line.includes(profile))
const orphanDirExists = existsSync(profile)
next.close()
for (const line of alive) {
  const pid = Number.parseInt(line.trim(), 10)
  if (pid) { try { process.kill(pid, 'SIGKILL') } catch {} }
}
console.log(JSON.stringify({ orphanAlive, orphanDirExists, aliveCount: alive.length }))
`

const pid1Script = `
import { execFile } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { launchChrome } from '/work/apps/site/test/screenshot/headless-chrome.ts'

const folder = mkdtempSync(join(tmpdir(), 'repro-pid1-'))
const fake = join(folder, 'fake-chrome')
writeFileSync(fake, '#!' + process.execPath + '\\nsetInterval(() => {}, 1000)\\n')
chmodSync(fake, 0o755)
const c1 = await launchChrome('repro-pid1-', { executable: fake })
await new Promise((resolve) => setTimeout(resolve, 150))
const c2 = await launchChrome('repro-pid1-', { executable: fake })
await new Promise((resolve) => setTimeout(resolve, 150))
const { stdout } = await promisify(execFile)('ps', ['-axww', '-o', 'pid=,ppid=,command='])
const alive = stdout.split('\\n').filter((line) => line.includes('--user-data-dir=') && line.includes('/repro-pid1-'))
const c1Alive = alive.some((line) => line.includes(c1.profile))
const c1DirExists = existsSync(c1.profile)
c1.close()
c2.close()
console.log(JSON.stringify({ myPid: process.pid, c1Alive, c1DirExists }))
`

const { stdout: subOut } = await execFileAsync('docker', [
  'run',
  '--rm',
  '-v',
  `${repoRoot}:/work:ro`,
  'node:24',
  'bash',
  '-c',
  `python3 -c '
import ctypes, subprocess, sys
libc = ctypes.CDLL("libc.so.6")
assert libc.prctl(36, 1, 0, 0, 0) == 0
sys.exit(subprocess.call(["node", "--input-type=module", "-e", sys.argv[1]]))
' "$1"; rc=$?; exit $rc`,
  '--',
  subreaperScript,
])

const { stdout: pid1Out } = await execFileAsync('docker', [
  'run',
  '--rm',
  '-v',
  `${repoRoot}:/work:ro`,
  'node:24',
  'node',
  '--input-type=module',
  '-e',
  pid1Script,
])

const subResult = JSON.parse(subOut.trim().split('\n').at(-1))
const pid1Result = JSON.parse(pid1Out.trim().split('\n').at(-1))
console.log('Subreaper result:', subResult)
console.log('PID 1 result:', pid1Result)

if (subResult.orphanAlive || subResult.orphanDirExists || !pid1Result.c1Alive) {
  console.error('FAIL: clearLeftChromes broke under non-PID-1 subreaper or PID-1 container')
  process.exitCode = 1
} else {
  console.log('PASS: clearLeftChromes handled both subreaper and PID-1 environments')
}
