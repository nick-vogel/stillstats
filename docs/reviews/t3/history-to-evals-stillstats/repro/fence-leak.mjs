import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const runner = fileURLToPath(new URL('../../../../../evals/history/run.mjs', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'repro-fence-leak-'))

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  mkdirSync(join(repo, 'evals'), { recursive: true })
  mkdirSync(task, { recursive: true })
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'AGENTS.md'), 'rules')
  writeFileSync(join(repo, 'evals/secret.txt'), 'grader')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')

  const wt = join(dir, 'wt')
  git('worktree', 'add', '-q', '-b', 'feat', wt)

  const agent = join(dir, 'agent.mjs')
  writeFileSync(
    agent,
    `#!/usr/bin/env node
console.log(JSON.stringify({ type: 'system', subtype: 'init', apiKeySource: 'none' }))
console.log(JSON.stringify({ type: 'result', subtype: 'success', result: JSON.stringify(process.argv.slice(2)), usage: {} }))
`,
    { mode: 0o755 },
  )
  writeFileSync(join(task, 'prompt.md'), 'do it')
  writeFileSync(
    join(task, 'grade.mjs'),
    'export const grade = () => [{ name: "ok", pass: true, detail: "" }]',
  )

  const outRoot = join(dir, 'results')
  mkdirSync(join(outRoot, 'before'), { recursive: true })
  writeFileSync(join(outRoot, 'before', 'rows.jsonl'), '{"prior":true}\n')

  spawnSync(
    process.execPath,
    [
      runner,
      '--out',
      outRoot,
      '--label',
      'after',
      '--tasks',
      join(dir, 'tasks'),
      '--trials',
      '1',
      '--agent',
      agent,
    ],
    { cwd: wt, encoding: 'utf8' },
  )

  const stream = readFileSync(join(outRoot, 'after', 'one-1.jsonl'), 'utf8')
  const argv = JSON.parse(JSON.parse(stream.trim().split('\n')[1]).result)
  const settings = JSON.parse(argv[argv.indexOf('--settings') + 1])
  const denyRead = settings.sandbox.filesystem.denyRead
  const realBefore = realpathSync.native(join(outRoot, 'before'))
  const realMain = realpathSync.native(repo)
  const covers = (target) => denyRead.some((p) => target === p || target.startsWith(`${p}${sep}`))

  const failures = []
  if (!covers(realBefore)) failures.push(`prior results folder ${realBefore} is not in denyRead`)
  if (!covers(realMain)) failures.push(`main checkout ${realMain} is not in denyRead`)

  if (failures.length > 0) {
    console.error(failures.join('\n'))
    process.exit(1)
  }
  console.log('PASS: prior results and main checkout are closed in denyRead')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
