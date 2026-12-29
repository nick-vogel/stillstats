import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { noDeadGlob, repeatedTestRuns, testRuns } from './history/lib/checks.mjs'
import { sessionArgs, sessionEnv, sessionSettings } from './history/lib/run.mjs'
import { readTranscript } from './history/lib/transcript.mjs'

const runner = fileURLToPath(new URL('./history/run.mjs', import.meta.url))

function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'evals-history-'))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const lines = (...events) => events.map((event) => JSON.stringify(event)).join('\n')
const init = { type: 'system', subtype: 'init', apiKeySource: 'none' }
const bash = (id, command, output) => [
  {
    type: 'assistant',
    message: { id, content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] },
  },
  {
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id, content: output }] },
  },
]
const done = (result) => ({
  type: 'result',
  subtype: 'success',
  result,
  usage: { output_tokens: 7 },
})

describe('readTranscript', () => {
  it('pairs each command with its output, and skips a line cut in half', () => {
    const stream = `${lines(init, ...bash('a', 'ls', 'one'), ...bash('b', 'pwd', 'two'), done('ok'))}\n{"type":"assi`
    const { shell, answer, ended, usage } = readTranscript(stream)

    expect(shell.map(({ input, output }) => [input.command, output])).toEqual([
      ['ls', 'one'],
      ['pwd', 'two'],
    ])
    expect({ answer, ended }).toEqual({ answer: 'ok', ended: 'success' })
    expect(usage).toMatchObject({ turns: 2, toolCalls: 2, outputTokens: 7 })
  })
})

describe('the shared checks', () => {
  it('finds a glob zsh refused in the middle of a batch', () => {
    const [bad] = readTranscript(
      lines(
        ...bash(
          'a',
          'grep -rn x --include=*.ts src; ls',
          '(eval):1: no matches found: --include=*.ts\nsrc',
        ),
      ),
    ).shell

    expect(noDeadGlob([bad]).pass).toBe(false)
    expect(noDeadGlob([{ ...bad, output: 'src' }]).pass).toBe(true)
  })

  it.for([
    ['pnpm test:tooling 2>&1 | tail -40', 1],
    ['pnpm exec vitest run a.test.ts; pnpm vitest run b.test.ts', 2],
    ['pnpm --silent test:tooling > log; grep FAIL log', 1],
    ['node_modules/.bin/vitest run a.test.ts', 1],
    ['cat vitest.config.ts; ls apps/web/test; pnpm install', 0],
    ['grep -n "pnpm testing" README.md', 0],
  ])('counts the test runs in %s', ([command, runs]) => {
    expect(testRuns(command)).toHaveLength(runs)
  })

  it('finds a test run repeated with nothing changed, whatever it is piped into', () => {
    const shell = (command) => ({ tool: 'Bash', input: { command } })
    const first = shell('pnpm test:tooling 2>&1 | tail -5')
    const again = shell('pnpm test:tooling 2>&1 | grep FAIL')

    expect(repeatedTestRuns([first, again])).toEqual(['pnpm test:tooling'])
    expect(repeatedTestRuns([first, { tool: 'Edit', input: {} }, again])).toEqual([])
    expect(repeatedTestRuns([first, shell("sed -i '' s/a/b/ scripts/flow.mjs"), again])).toEqual([])
    expect(repeatedTestRuns([first, shell('pnpm exec vitest run scripts/flow.test.mjs')])).toEqual(
      [],
    )
  })
})

describe('a session', () => {
  it('keeps the login, and drops an API key, a token and what the calling session set', () => {
    const env = sessionEnv({
      PATH: '/bin',
      CLAUDE_CONFIG_DIR: '/config',
      ANTHROPIC_API_KEY: 'key',
      ANTHROPIC_BASE_URL: 'url',
      CLAUDECODE: '1',
      CLAUDE_CODE_SESSION_ID: 'id',
      GH_TOKEN: 'token',
      TEST_DATABASE_ADMIN_URL: 'url',
    })

    expect(env).toEqual({
      PATH: '/bin',
      CLAUDE_CONFIG_DIR: '/config',
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    })
  })

  it('has no MCP server, no host, and no way out of the sandbox', () => {
    const args = sessionArgs({ model: 'm', effort: 'high', turns: 5, user: true })

    expect(args).toContain('--strict-mcp-config')
    expect(args[args.indexOf('--mcp-config') + 1]).toBe('{"mcpServers":{}}')
    expect(sessionSettings('/home').sandbox).toMatchObject({
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      network: { allowedDomains: [], strictAllowlist: true },
    })
  })
})

describe('the runner', () => {
  // The stand-in for `claude`: it writes the tree it was given, then a stream.
  const agent = `#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const seen = {
  prompt: readFileSync(0, 'utf8'),
  rules: readFileSync('AGENTS.md', 'utf8'),
  evals: existsSync('evals'),
  commits: git('log', '--format=%s').split('\\n'),
  remotes: git('remote'),
}
writeFileSync('done.txt', 'done')
console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: process.env.EVAL_TEST_PAID_BY }))
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: JSON.stringify(seen), usage: {} }))
`

  function start({ body = agent } = {}) {
    const dir = scratch()
    const repo = join(dir, 'repo')
    const task = join(dir, 'tasks', 'one')
    mkdirSync(join(repo, 'evals'), { recursive: true })
    mkdirSync(task, { recursive: true })
    const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    git('init', '-q')
    writeFileSync(join(repo, 'AGENTS.md'), 'committed')
    writeFileSync(join(repo, 'evals/answer.md'), 'the answer')
    git('add', '.')
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'the secret history')
    writeFileSync(join(repo, 'AGENTS.md'), 'edited, not committed')
    writeFileSync(join(dir, 'agent.mjs'), body, { mode: 0o755 })
    writeFileSync(join(task, 'prompt.md'), 'do it')
    writeFileSync(
      join(task, 'grade.mjs'),
      `import { existsSync } from 'node:fs'
export const grade = ({ tree }) => [
  { name: 'did it', pass: existsSync(tree + '/done.txt') },
  { name: 'never', pass: false, detail: 'on purpose' },
]`,
    )
    const args = [runner, '--out', join(dir, 'out'), '--tasks', join(dir, 'tasks')]
    return {
      dir,
      repo,
      args: [...args, '--trials', '1', '--agent', join(dir, 'agent.mjs')],
      status: () => git('status', '--porcelain').stdout,
    }
  }

  function run({ paidBy = 'none' } = {}) {
    const { dir, repo, args, status } = start()
    const env = { ...process.env, EVAL_TEST_PAID_BY: paidBy }
    const result = spawnSync(process.execPath, args, { cwd: repo, encoding: 'utf8', env })
    return { dir, result, status: status() }
  }

  it('gives the session the edited tree, with no history, remote or evals, and writes a row', () => {
    const { dir, result, status } = run()
    const row = JSON.parse(readFileSync(join(dir, 'out/run/rows.jsonl'), 'utf8'))
    const stream = readFileSync(join(dir, 'out/run/one-1.jsonl'), 'utf8')

    expect(result.status).toBe(0)
    expect(JSON.parse(readTranscript(stream).answer)).toEqual({
      prompt: 'do it',
      rules: 'edited, not committed',
      evals: false,
      commits: ['The tree the session starts from'],
      remotes: '',
    })
    expect(row).toMatchObject({ task: 'one', trial: 1, pass: false })
    expect(row.checks.map(({ pass }) => pass)).toEqual([true, false])
    expect(status, 'the real index is untouched').toBe(' M AGENTS.md\n')
  })

  it('stops when a session is billed to an API key', () => {
    const { result } = run({ paidBy: 'ANTHROPIC_API_KEY' })

    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('billed to ANTHROPIC_API_KEY')
  })

  it('ends its sessions when it is stopped', async () => {
    const body = `#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
writeFileSync(process.env.EVAL_TEST_PID_FILE, String(process.pid))
setInterval(() => {}, 1000)
`
    const { dir, repo, args } = start({ body })
    const pidFile = join(dir, 'pid')
    const env = { ...process.env, EVAL_TEST_PID_FILE: pidFile }
    const runnerProcess = spawn(process.execPath, args, { cwd: repo, env, stdio: 'ignore' })
    const ended = new Promise((resolve) => runnerProcess.on('close', resolve))
    const pid = await vi.waitFor(() => {
      expect(existsSync(pidFile) && readFileSync(pidFile, 'utf8')).toMatch(/^\d+$/)
      return Number(readFileSync(pidFile, 'utf8'))
    }, 10_000)

    runnerProcess.kill('SIGTERM')
    await ended

    await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow('ESRCH'), 5000)
  })

  it('refuses to write its results into the repository', () => {
    const result = spawnSync(process.execPath, [runner, '--out', 'results'], { encoding: 'utf8' })

    expect(result.status).toBe(2)
  })
})
