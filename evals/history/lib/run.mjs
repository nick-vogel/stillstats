// Builds the environment of one history eval run, and runs Claude Code in it.
//
// The template is the working tree as it stands, uncommitted edits included, so an edit to
// AGENTS.md, a rule, a skill or a script is measured before it is committed. `--arm` takes a commit
// in its place. Neither holds evals/, any git history or a remote, so a session cannot read the
// graders, find an answer in the log, or push.
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

/** Runs a command to its end and answers its standard output, or throws with what it wrote. */
export function sh(command, args, { cwd, env, input } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    input,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')}: ${result.stderr || result.error || ''}`)
  }
  return result.stdout.trim()
}

/** The git tree of the working tree, untracked files included, without touching the real index. */
function workingTree(repo, scratch) {
  const env = { GIT_INDEX_FILE: join(scratch, 'index') }
  sh('git', ['read-tree', 'HEAD'], { cwd: repo, env })
  sh('git', ['add', '--all'], { cwd: repo, env })
  return sh('git', ['write-tree'], { cwd: repo, env })
}

const author = [
  '-c',
  'user.name=evals',
  '-c',
  'user.email=evals@users.noreply.github.com',
  '-c',
  'commit.gpgsign=false',
]

/** Commits everything in the tree, so a grader's `git diff` shows the session's work alone. */
export function commitAll(tree, message) {
  sh('git', ['add', '--all'], { cwd: tree })
  sh('git', [...author, 'commit', '-q', '--allow-empty', '--no-verify', '-m', message], {
    cwd: tree,
  })
}

/** The review folders that speak of these evals, which would tell a session what it is graded on. */
function reviewsOfTheEvals(repo, tree) {
  // Not `sh`: git grep ends with 1 when it finds none.
  const { stdout } = spawnSync(
    'git',
    ['grep', '-lz', '--full-name', '-F', 'evals/history', tree, '--', 'docs/reviews'],
    { cwd: repo, encoding: 'utf8' },
  )
  const files = stdout
    .split('\0')
    .filter(Boolean)
    .map((entry) => entry.slice(entry.indexOf(':') + 1))
  // A repro sits in `repro/` in its review's folder. A file with no folder of its own goes alone.
  const folders = files.map((file) => dirname(file).replace(/\/repro(?:\/.*)?$/, ''))
  return new Set(folders.map((folder, at) => (folder === 'docs/reviews' ? files[at] : folder)))
}

/** Writes the arm's files to `<scratch>/template`, installs its packages, and commits it. */
export function buildTemplate({ repo, arm, scratch }) {
  const template = join(scratch, 'template')
  mkdirSync(template, { recursive: true })
  const tree = arm
    ? sh('git', ['rev-parse', '--verify', `${arm}^{tree}`], { cwd: repo })
    : workingTree(repo, scratch)
  const archive = join(scratch, 'arm.tar')
  sh('git', ['archive', '--format=tar', `--output=${archive}`, tree], { cwd: repo })
  sh('tar', ['-xf', archive, '-C', template])
  rmSync(archive)
  for (const path of ['evals', ...reviewsOfTheEvals(repo, tree)]) {
    rmSync(join(template, path), { recursive: true, force: true })
  }
  sh('git', ['init', '-q', '-b', 'main'], { cwd: template })
  // A session cannot read the keys that a user's own settings may sign commits with.
  sh('git', ['config', 'commit.gpgsign', 'false'], { cwd: template })
  if (existsSync(join(template, 'pnpm-lock.yaml'))) {
    sh('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], { cwd: template })
  }
  // The Fontshare fonts are gitignored (.claude/rules/public-repository.md), and tests need them.
  const fonts = 'packages/visual-system/fonts'
  if (existsSync(join(repo, fonts))) {
    for (const name of readdirSync(join(repo, fonts))) {
      if (!existsSync(join(template, fonts, name))) {
        copyFileSync(join(repo, fonts, name), join(template, fonts, name))
      }
    }
  }
  commitAll(template, 'The tree the session starts from')
  return { template, tree }
}

// clonefile(2) copies a whole folder in one call: 1 second for this repository's 50,000 files, where
// `cp -Rc` calls it for each file and takes 12. Node has no binding for it, and macOS has Python.
const cloneFolder = `
import ctypes, os, sys
libc = ctypes.CDLL(None, use_errno=True)
if libc.clonefile(sys.argv[1].encode(), sys.argv[2].encode(), 0):
    sys.exit(os.strerror(ctypes.get_errno()))
`

/** A private copy of the template for one run. On macOS the copy shares its blocks until written. */
export function copyTemplate(template, target) {
  if (process.platform === 'darwin') sh('python3', ['-c', cloneFolder, template, target])
  else cpSync(template, target, { recursive: true, verbatimSymlinks: true })
}

// What a session gets of this process's environment. Everything else stays out: a token or a database
// URL, what the session that started this one set, and ANTHROPIC_API_KEY, which would bill the API in
// place of the signed-in plan.
const keptEnv =
  /^(PATH|HOME|USER|LOGNAME|SHELL|TMPDIR|LANG|LC_\w+|TERM|COLORTERM|TZ|PNPM_HOME|CLAUDE_CONFIG_DIR)$/

export function sessionEnv(env = process.env) {
  const kept = Object.entries(env).filter(([name]) => keptEnv.test(name))
  return { ...Object.fromEntries(kept), CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' }
}

/**
 * What a session may reach. It runs in `bypassPermissions`, as the real ones do, since that mode's
 * own reminder tells the model which shell commands to prefer. So settings that hold in every mode
 * are the fence: the file tools stay inside the run's tree, and Bash stays in the sandbox, which
 * writes only there and reaches no host. Claude Code still reads its own files under ~/.claude, such
 * as the skills. `closed` names the folders no tool may read wherever they are: this repository,
 * which holds the graders and the history, and the results.
 */
export function sessionSettings({
  closed = [],
  home = homedir(),
  config = process.env.CLAUDE_CONFIG_DIR,
} = {}) {
  // The transcripts hold how earlier sessions solved the same work. The rest hold credentials.
  const paths = [
    ...(config ? [join(resolve(config), 'projects')] : []),
    ...['.claude/projects', '.config', '.ssh', '.aws', '.gnupg', '.kube', '.docker', '.t3'].map(
      (path) => join(home, path),
    ),
    ...closed,
  ]
  return {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      network: { allowedDomains: [], strictAllowlist: true, allowLocalBinding: true },
      filesystem: { denyRead: paths },
    },
    permissions: {
      blockReadsOutsideWorkingDirectories: true,
      blockWritesOutsideWorkingDirectories: true,
      // A rule for an absolute path starts with two slashes.
      deny: ['Edit(~/**)', ...paths.map((path) => `Read(/${path}/**)`)],
    },
  }
}

export const defaults = { model: 'claude-opus-5-6', effort: 'high', turns: 60, minutes: 25 }

/** The `claude` arguments of a session, its prompt left to standard input. */
export function sessionArgs({ model, effort, turns, user, systemPromptFile, closed }) {
  return [
    '-p',
    '--model',
    model,
    '--effort',
    effort,
    '--max-turns',
    String(turns),
    '--output-format',
    'stream-json',
    '--verbose',
    '--no-session-persistence',
    // No MCP server: one signed in on this machine reaches real accounts.
    '--strict-mcp-config',
    '--mcp-config',
    '{"mcpServers":{}}',
    '--permission-mode',
    'bypassPermissions',
    // The default set without what reaches other sessions, the web or the maintainer's phone. It
    // has no Grep or Glob on macOS, so the shell is how a session searches.
    '--tools',
    'Bash,Read,Edit,Write,Skill,Monitor,TaskStop',
    '--setting-sources',
    user ? 'user,project' : 'project',
    '--settings',
    JSON.stringify(sessionSettings({ closed })),
    ...(systemPromptFile ? ['--append-system-prompt-file', systemPromptFile] : []),
  ]
}

const running = new Map()

/** Signals a session and what it started. Its process leads a group of their own. */
function signal(child, name) {
  try {
    process.kill(-child.pid, name)
  } catch {
    // The whole group has ended.
  }
}

/** Asks a session to end, and ends it five seconds later when it has not. */
function end(child) {
  signal(child, 'SIGTERM')
  const kill = setTimeout(() => {
    signal(child, 'SIGKILL')
    // A process that left the group can still hold these open, and `close` waits for them.
    child.stdout.destroy()
    child.stderr.destroy()
  }, 5000)
  // Not on `exit`: what the session started can outlive it.
  child.once('close', () => clearTimeout(kill))
}

let stopping = false

export const isStopping = () => stopping

/** Ends every session still running, and answers once they are gone. No other can start after it. */
export async function stopSessions() {
  stopping = true
  for (const child of running.keys()) end(child)
  await Promise.all(running.values())
}

/** Who pays for the session, from the first event of its stream, or undefined before that event. */
function paidByOf(stream) {
  const line = stream.split('\n').find((text) => text.includes('"subtype":"init"'))
  if (!line) return undefined
  try {
    return JSON.parse(line).apiKeySource ?? 'an unnamed source'
  } catch {
    // The rest of the line has not come yet.
    return undefined
  }
}

/**
 * Runs one session in `cwd` and answers its stream, stopping it after `minutes`. Answers undefined
 * when `stopSessions` ended it. Throws as soon as the stream says that anything but the signed-in
 * plan pays for it.
 */
export async function runSession({ command = 'claude', args, cwd, prompt, minutes }) {
  if (stopping) return undefined
  const began = Date.now()
  const child = spawn(command, args, {
    cwd,
    env: sessionEnv(),
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: true,
  })
  const failure = new Promise((resolve) => child.on('error', resolve))
  const closed = new Promise((resolve) => child.on('close', () => resolve()))
  const ended = Promise.race([failure, closed]).finally(() => running.delete(child))
  running.set(child, ended)
  let stream = ''
  let stderr = ''
  let paidBy
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    end(child)
  }, minutes * 60_000)
  child.stdout.setEncoding('utf8').on('data', (chunk) => {
    stream += chunk
    if (paidBy !== undefined) return
    paidBy = paidByOf(stream)
    if (paidBy !== undefined && paidBy !== 'none') void stopSessions()
  })
  child.stderr.setEncoding('utf8').on('data', (chunk) => {
    stderr += chunk
  })
  child.stdin.on('error', () => {})
  child.stdin.end(prompt)
  const error = await ended
  clearTimeout(timer)
  if (error) throw error
  if (paidBy !== undefined && paidBy !== 'none') {
    throw new Error(`the session was billed to ${paidBy}, not to the subscription`)
  }
  if (stopping) return undefined
  return { stream, stderr, timedOut, seconds: Math.round((Date.now() - began) / 1000) }
}

/** Where the runs' trees go: outside every repository, so git never finds one above them. */
export const scratchRoot = join(tmpdir(), 'stillstats-history-evals')
