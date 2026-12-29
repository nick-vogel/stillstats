import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runner = fileURLToPath(new URL('../../../../../evals/history/run.mjs', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'repro-out-guard-'))

const okAgent = `#!/usr/bin/env node
console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'none' }))
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'ok', usage: {} }))
`

try {
  const repo = join(dir, 'MyRepo')
  const task = join(dir, 'tasks', 'one')
  mkdirSync(join(repo, 'evals'), { recursive: true })
  mkdirSync(task, { recursive: true })
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'AGENTS.md'), 'rules')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')
  const agent = join(dir, 'agent.mjs')
  writeFileSync(agent, okAgent, { mode: 0o755 })
  writeFileSync(join(task, 'prompt.md'), 'do it')
  writeFileSync(
    join(task, 'grade.mjs'),
    'export const grade = () => [{ name: "ok", pass: true, detail: "" }]',
  )

  const failures = []

  if (process.platform === 'darwin') {
    const upperOut = join(dir, 'MYREPO', 'leaked-case')
    const res = spawnSync(
      process.execPath,
      [runner, '--out', upperOut, '--tasks', join(dir, 'tasks'), '--trials', '1', '--agent', agent],
      { cwd: repo, encoding: 'utf8' },
    )
    if (res.status !== 2 || existsSync(join(repo, 'leaked-case', 'run', 'rows.jsonl'))) {
      failures.push(`case-variant --out was not refused (status=${res.status})`)
    }
  }

  const wt = join(dir, 'wt')
  git('worktree', 'add', '-q', '-b', 'feat', wt)
  const mainOut = join(repo, 'leaked-from-wt')
  const wtRes = spawnSync(
    process.execPath,
    [runner, '--out', mainOut, '--tasks', join(dir, 'tasks'), '--trials', '1', '--agent', agent],
    { cwd: wt, encoding: 'utf8' },
  )
  if (wtRes.status !== 2 || existsSync(join(repo, 'leaked-from-wt', 'run', 'rows.jsonl'))) {
    failures.push(
      `--out inside main checkout from linked worktree was not refused (status=${wtRes.status})`,
    )
  }

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: both --out paths inside the repository were refused')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
