// The headless Chrome behind the repository's scripts (stillstats#148). A `finally` does not run
// when a signal ends the script, as a shell's or an agent's timeout does, and the Chrome it left
// stayed up with its memory, so the script's exit stops Chrome too.
import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { mkdtemp, readFile } from 'node:fs/promises'
import { constants, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const endingSignals = ['SIGHUP', 'SIGINT', 'SIGTERM'] as const

const removeProfile = (profile: string) =>
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })

/**
 * Stops every Chrome that an earlier script left with a profile of this prefix, whatever temporary
 * folder it is in. A script killed with SIGKILL cannot stop its own. Its Chrome then belongs to
 * process 1, while the Chrome of a script that still runs, in another worktree say, belongs to that
 * script and stays.
 */
async function clearLeftChromes(prefix: string): Promise<void> {
  const { stdout } = await promisify(execFile)('ps', ['-axww', '-o', 'pid=,ppid=,command='], {
    maxBuffer: 64 * 1024 * 1024,
  })
  // `mkdtemp` ends a profile's name with six letters and digits.
  const profileOf = new RegExp(` --user-data-dir=(/.*?/${prefix}[A-Za-z0-9]{6})(?: |$)`)
  for (const line of stdout.split('\n')) {
    const [pid, parent] = line.trim().split(/\s+/, 2)
    const profile = profileOf.exec(line)?.[1]
    if (parent !== '1' || profile === undefined) continue
    try {
      process.kill(Number(pid), 'SIGKILL')
    } catch (error) {
      // ESRCH: it ended since `ps` listed it.
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
    }
    removeProfile(profile)
  }
}

/**
 * Launches headless Chrome on a new profile in the temporary folder, its name `prefix` (letters,
 * digits and hyphens) and six characters. `close`, the script's own exit and each signal that ends
 * it stop Chrome and remove the profile.
 */
export async function launchChrome(
  prefix: string,
  { executable = chromePath, flags = [] }: { executable?: string; flags?: string[] } = {},
): Promise<{ profile: string; close(): void }> {
  await clearLeftChromes(prefix)
  const profile = await mkdtemp(join(tmpdir(), prefix))
  let chrome: ChildProcess | undefined
  const stop = () => {
    chrome?.kill('SIGKILL')
    removeProfile(profile)
  }
  // An `exit` listener runs to its end before the process does, and only synchronous work counts.
  const onSignal = (signal: NodeJS.Signals) => process.exit(128 + constants.signals[signal])
  process.once('exit', stop)
  for (const signal of endingSignals) process.once(signal, onSignal)
  chrome = spawn(
    executable,
    [
      '--headless',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      ...flags,
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  return {
    profile,
    close: () => {
      process.off('exit', stop)
      for (const signal of endingSignals) process.off(signal, onSignal)
      stop()
    },
  }
}

/** Chrome writes the port it chose, and the browser's path, to DevToolsActivePort. */
export async function browserSocketUrl(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Not written yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Chrome did not open its DevTools port')
}
