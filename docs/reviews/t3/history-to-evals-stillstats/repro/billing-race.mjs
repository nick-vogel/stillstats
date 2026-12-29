import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runner = fileURLToPath(new URL('../../../../../evals/history/run.mjs', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'repro-billing-race-'))

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  const logFile = join(dir, 'sessions.txt')
  const marker = join(dir, 'first-started')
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
import { appendFileSync, existsSync, writeFileSync } from 'node:fs'
if (!existsSync(${JSON.stringify(marker)})) {
  writeFileSync(${JSON.stringify(marker)}, '1')
  process.on('SIGTERM', () => {})
  appendFileSync(${JSON.stringify(logFile)}, 'billed-slow\\n')
  console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'ANTHROPIC_API_KEY' }))
  setInterval(() => {}, 1000)
} else {
  appendFileSync(${JSON.stringify(logFile)}, 'sibling\\n')
  console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'none' }))
  setTimeout(() => {
    console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'ok', usage: {} }))
    process.exit(0)
  }, 150)
}
`,
    { mode: 0o755 },
  )
  writeFileSync(join(task, 'prompt.md'), 'do it')
  writeFileSync(
    join(task, 'grade.mjs'),
    'export const grade = () => [{ name: "ok", pass: true, detail: "" }]',
  )

  const out = join(dir, 'out')
  spawnSync(
    process.execPath,
    [
      runner,
      '--out',
      out,
      '--tasks',
      join(dir, 'tasks'),
      '--trials',
      '5',
      '--jobs',
      '2',
      '--agent',
      agent,
    ],
    { cwd: repo, encoding: 'utf8', timeout: 15_000 },
  )

  const sessions = existsSync(logFile)
    ? readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean)
    : []
  if (sessions.length > 2) {
    console.error(
      `FAIL: ${sessions.length} sessions launched for --jobs 2 after billing failure (${sessions.join(', ')})`,
    )
    process.exit(1)
  }
  console.log(`PASS: at most 2 sessions started (${sessions.length})`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
