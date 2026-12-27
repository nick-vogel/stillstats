import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { chmod, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, expect, test } from 'vitest'

// A script killed by a timeout must not leave its headless Chrome running (stillstats#148). The
// Chrome here is a stand-in that only stays alive, so the test needs no browser.

const launcher = new URL('./headless-chrome.ts', import.meta.url).href
let folder: string
let fakeChrome: string
let prefix: string
let scripts: ChildProcess[]

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'headless-chrome-test-'))
  fakeChrome = join(folder, 'fake-chrome')
  prefix = `${basename(folder)}-profile-`
  scripts = []
  await writeFile(fakeChrome, `#!${process.execPath}\nsetInterval(() => {}, 1000)\n`)
  await chmod(fakeChrome, 0o755)
})

afterEach(async () => {
  for (const script of scripts) script.kill('SIGKILL')
  for (const { pid } of await chromes()) process.kill(pid, 'SIGKILL')
  for (const name of await profiles()) await rm(join(tmpdir(), name), { recursive: true })
  await rm(folder, { recursive: true, force: true })
})

/** Every running process with a profile of this test. */
async function chromes(): Promise<{ pid: number; command: string }[]> {
  const { stdout } = await promisify(execFile)('ps', ['-axww', '-o', 'pid=,command='])
  return stdout
    .split('\n')
    .filter((line) => line.includes('--user-data-dir=') && line.includes(`/${prefix}`))
    .map((line) => ({ pid: Number.parseInt(line, 10), command: line }))
}

const profiles = async () =>
  (await readdir(tmpdir())).filter((name) => name.startsWith(prefix)).sort()

/** Starts a script that launches Chrome and waits, and resolves with its profile once it has. */
async function startScript(temporary = tmpdir()) {
  const script = spawn(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `const { launchChrome } = await import(${JSON.stringify(launcher)})
       const { profile } = await launchChrome(${JSON.stringify(prefix)})
       console.log(profile)
       setInterval(() => {}, 1000)`,
    ],
    {
      env: { ...process.env, CHROME_PATH: fakeChrome, TMPDIR: temporary },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  )
  scripts.push(script)
  const exited = new Promise<void>((resolve) => script.on('exit', () => resolve()))
  const profile = await new Promise<string>((resolve, reject) => {
    script.stdout.on('data', (data) => resolve(String(data).trim()))
    script.on('exit', (code) => reject(new Error(`The script exited ${code} before it launched`)))
  })
  return {
    profile,
    end: async (signal: NodeJS.Signals) => {
      script.kill(signal)
      await exited
    },
  }
}

test.each(['SIGTERM', 'SIGINT', 'SIGHUP'] as const)(
  '%s to the script stops its Chrome',
  async (signal) => {
    const script = await startScript()
    expect(await chromes()).toHaveLength(1)

    await script.end(signal)

    await expect.poll(chromes).toEqual([])
    expect(await profiles()).toEqual([])
  },
)

test('a launch clears the Chrome of a script that was killed outright, and no other', async () => {
  const killed = await startScript()
  const running = await startScript()
  await killed.end('SIGKILL')
  await expect.poll(chromes).toHaveLength(2)

  const next = await startScript()

  await expect.poll(profiles).toEqual([basename(running.profile), basename(next.profile)].sort())
  await expect.poll(chromes).toHaveLength(2)
})

test('a launch clears a Chrome left in another temporary folder', async () => {
  const killed = await startScript(folder)
  expect(killed.profile.startsWith(folder)).toBe(true)
  await killed.end('SIGKILL')

  await startScript()

  await expect.poll(chromes).toHaveLength(1)
  expect(await readdir(folder)).toEqual(['fake-chrome'])
})
