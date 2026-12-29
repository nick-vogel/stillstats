import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const runner = join(import.meta.dirname, '../../../../../evals/history/run.mjs')
const dir = mkdtempSync(join(tmpdir(), 'repro-ps-fail-'))

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  const binDir = join(dir, 'bin')
  const temp = join(dir, 'tmp')
  const agent = join(dir, 'agent.mjs')

  mkdirSync(repo, { recursive: true })
  mkdirSync(task, { recursive: true })
  mkdirSync(binDir, { recursive: true })
  mkdirSync(temp, { recursive: true })

  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q')
  writeFileSync(join(repo, 'a.txt'), 'a')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')
  writeFileSync(join(task, 'prompt.md'), 'hi')
  writeFileSync(join(task, 'grade.mjs'), 'export const grade = () => [{ name: "ok", pass: true }]')
  writeFileSync(
    agent,
    `#!/usr/bin/env node
console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'none' }))
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'ok', usage: {} }))
`,
    { mode: 0o755 },
  )
  writeFileSync(join(binDir, 'ps'), '#!/bin/sh\necho "ps unavailable" >&2\nexit 1\n', {
    mode: 0o755,
  })

  const result = spawnSync(
    process.execPath,
    [
      runner,
      '--out',
      join(dir, 'out'),
      '--tasks',
      join(dir, 'tasks'),
      '--trials',
      '1',
      '--agent',
      agent,
    ],
    {
      cwd: repo,
      env: { ...process.env, TMPDIR: temp, PATH: `${binDir}:${process.env.PATH}` },
      encoding: 'utf8',
    },
  )

  const leftovers = readdirSync(join(temp, 'stillstats-history-evals'))
  if (result.status !== 0 || leftovers.length > 0) {
    console.error(
      `FAIL: ps failure crashed runner (status=${result.status}, scratch leftovers=${leftovers.length})`,
    )
    process.exit(1)
  }
  console.log('PASS: runner survived ps failure and cleaned up scratch')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
