import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const runner = fileURLToPath(new URL('../../../../../evals/history/run.mjs', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'repro-label-dup-'))

const okAgent = `#!/usr/bin/env node
console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'none' }))
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'ok', usage: {} }))
`

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  mkdirSync(repo, { recursive: true })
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

  const out1 = join(dir, 'out-label')
  const baseArgs = [
    runner,
    '--out',
    out1,
    '--tasks',
    join(dir, 'tasks'),
    '--trials',
    '1',
    '--agent',
    agent,
  ]
  spawnSync(process.execPath, baseArgs, { cwd: repo, encoding: 'utf8' })
  const second = spawnSync(process.execPath, baseArgs, { cwd: repo, encoding: 'utf8' })
  const rows = readFileSync(join(out1, 'run', 'rows.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
  if (second.status === 0 && rows.length > 1) {
    failures.push(`re-running same --label silently appended ${rows.length} rows to rows.jsonl`)
  }

  const out2 = join(dir, 'out-dup-task')
  const dup = spawnSync(
    process.execPath,
    [
      runner,
      '--out',
      out2,
      '--tasks',
      join(dir, 'tasks'),
      '--task',
      'one',
      '--task',
      'one',
      '--trials',
      '1',
      '--jobs',
      '2',
      '--agent',
      agent,
    ],
    { cwd: repo, encoding: 'utf8' },
  )
  if (dup.status !== 0 && dup.status !== 2) {
    failures.push(
      `duplicate --task crashed with status=${dup.status}: ${dup.stderr.split('\n')[0]}`,
    )
  }

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: repeated label and duplicate --task handled cleanly')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
