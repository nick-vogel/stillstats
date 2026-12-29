// Builds the environment of one history eval run, and runs Claude Code in it.
//
// The template is the working tree as it stands, uncommitted edits included, so an edit to
// AGENTS.md, a rule, a skill or a script is measured before it is committed. `--arm` takes a commit
// in its place. Neither holds evals/, any git history or a remote, so a session cannot read the
// graders, find an answer in the log, or push.
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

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
  rmSync(join(template, 'evals'), { recursive: true, force: true })
  sh('git', ['init', '-q', '-b', 'main'], { cwd: template })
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

// The names a session started from another session inherits, and every way to pay other than the
// subscription. ANTHROPIC_API_KEY would bill the API in place of the signed-in plan.
const droppedEnv =
  /^(CLAUDE|ANTHROPIC_|T3CODE|TEST_DATABASE_ADMIN_URL$|GH_TOKEN$|GITHUB_TOKEN$|CLOUDFLARE_)/

/** The environment of a session: this process's, without what another session or a bill set. */
export function sessionEnv(env = process.env) {
  const kept = Object.entries(env).filter(
    ([name]) => name === 'CLAUDE_CONFIG_DIR' || !droppedEnv.test(name),
  )
  return { ...Object.fromEntries(kept), CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' }
}

/**
 * What a session may reach. It runs in `bypassPermissions`, as the real ones do, since that mode's
 * own reminder tells the model which shell commands to prefer. So the sandbox holds the fence: Bash
 * writes only inside the run's tree, has no way out of the sandbox, and reaches no host. Deny rules
 * hold in every mode, and keep the file tools out of the home folder. The transcripts under
 * ~/.claude/projects hold how earlier sessions solved the same work, and the other closed folders
 * hold credentials, so nothing reads them.
 */
export function sessionSettings(home = homedir()) {
  const closed = ['.claude/projects', '.config/sops', '.config/gh', '.config/stillstats', '.t3']
  return {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      network: { allowedDomains: [], strictAllowlist: true, allowLocalBinding: true },
      filesystem: { denyRead: closed.map((path) => join(home, path)) },
    },
    permissions: { deny: ['Edit(~/**)', ...closed.map((path) => `Read(~/${path}/**)`)] },
  }
}

export const defaults = { model: 'claude-opus-5-6', effort: 'high', turns: 60, minutes: 12 }

/** The `claude` arguments of a session, its prompt left to standard input. */
export function sessionArgs({ model, effort, turns, user, systemPromptFile }) {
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
    JSON.stringify(sessionSettings()),
    ...(systemPromptFile ? ['--append-system-prompt-file', systemPromptFile] : []),
  ]
}

const running = new Set()

/** Ends every session still running, so a stopped eval leaves none behind. */
export function stopSessions() {
  for (const child of running) child.kill('SIGTERM')
}

/** Runs one session in `cwd` and answers its stream, stopping it after `minutes`. */
export function runSession({ command = 'claude', args, cwd, prompt, minutes }) {
  return new Promise((resolve, reject) => {
    const began = Date.now()
    const child = spawn(command, args, { cwd, env: sessionEnv(), stdio: ['pipe', 'pipe', 'pipe'] })
    running.add(child)
    const out = []
    const err = []
    const timer = setTimeout(() => child.kill('SIGTERM'), minutes * 60_000)
    child.stdout.on('data', (chunk) => out.push(chunk))
    child.stderr.on('data', (chunk) => err.push(chunk))
    child.on('error', reject)
    child.stdin.on('error', () => {})
    child.on('close', (code) => {
      clearTimeout(timer)
      running.delete(child)
      resolve({
        code,
        stream: Buffer.concat(out).toString(),
        stderr: Buffer.concat(err).toString(),
        seconds: Math.round((Date.now() - began) / 1000),
      })
    })
    child.stdin.end(prompt)
  })
}

/** Where the runs' trees go: outside every repository, so git never finds one above them. */
export const scratchRoot = join(tmpdir(), 'stillstats-history-evals')
