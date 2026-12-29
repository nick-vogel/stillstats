import { execFile, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const launcherUrl = new URL(
  '../../../../apps/site/test/screenshot/headless-chrome.ts',
  import.meta.url,
).href
const folder = mkdtempSync(join(tmpdir(), 'repro-exit-throw-'))
const fakeChrome = join(folder, 'fake-chrome')
writeFileSync(fakeChrome, `#!${process.execPath}\nsetInterval(() => {}, 1000)\n`)
chmodSync(fakeChrome, 0o755)

const prefix = `repro-throw-${process.pid}-`
let p1 = ''
let p2 = ''
let lockedDir = ''

try {
  const child = spawn(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
       import { join } from 'node:path'
       const { launchChrome } = await import(${JSON.stringify(launcherUrl)})
       const c1 = await launchChrome(${JSON.stringify(prefix)}, { executable: ${JSON.stringify(fakeChrome)} })
       const c2 = await launchChrome(${JSON.stringify(prefix)}, { executable: ${JSON.stringify(fakeChrome)} })
       const locked = join(c1.profile, 'locked')
       mkdirSync(locked)
       writeFileSync(join(locked, 'f'), 'x')
       chmodSync(locked, 0o500)
       console.log(JSON.stringify([c1.profile, c2.profile, locked]))
       setInterval(() => {}, 1000)`,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let stderr = ''
  child.stderr.on('data', (chunk) => {
    stderr += String(chunk)
  })
  ;[p1, p2, lockedDir] = await new Promise((resolve, reject) => {
    let out = ''
    child.stdout.on('data', (chunk) => {
      out += String(chunk)
      if (out.includes('\n')) resolve(JSON.parse(out.trim()))
    })
    child.on('exit', (code) => reject(new Error(`Exited early (${code}): ${stderr}`)))
  })

  const exited = new Promise((resolve) => child.on('exit', (code, sig) => resolve({ code, sig })))
  child.kill('SIGTERM')
  await exited
  await new Promise((resolve) => setTimeout(resolve, 300))

  const { stdout } = await execFileAsync('ps', ['-axww', '-o', 'pid=,ppid=,command='], {
    maxBuffer: 64 * 1024 * 1024,
  })
  const surviving = stdout.split('\n').filter((line) => line.includes(prefix))

  if (surviving.length > 0 || existsSync(p2)) {
    console.error(
      `FAIL: second Chrome survived (${surviving.length} proc(s), p2 exists: ${existsSync(p2)})`,
    )
    for (const line of surviving) console.error(' ', line.trim())
    process.exitCode = 1
  } else {
    console.log('PASS: both Chromes stopped and second profile removed')
  }
} finally {
  const { stdout } = await execFileAsync('ps', ['-axww', '-o', 'pid=,command='], {
    maxBuffer: 64 * 1024 * 1024,
  })
  for (const line of stdout.split('\n')) {
    if (!line.includes(prefix)) continue
    const pid = Number.parseInt(line.trim(), 10)
    if (pid && pid !== process.pid) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // Already dead.
      }
    }
  }
  if (lockedDir) {
    try {
      chmodSync(lockedDir, 0o700)
    } catch {
      // Already removed.
    }
  }
  if (p1) rmSync(p1, { recursive: true, force: true })
  if (p2) rmSync(p2, { recursive: true, force: true })
  rmSync(folder, { recursive: true, force: true })
}
