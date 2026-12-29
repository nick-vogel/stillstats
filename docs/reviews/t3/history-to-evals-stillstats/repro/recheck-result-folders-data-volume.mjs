import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

if (process.platform !== 'darwin') {
  console.log('SKIP: macOS /System/Volumes/Data alias only applies on darwin')
  process.exit(0)
}

const runner = join(import.meta.dirname, '../../../../../evals/history/run.mjs')
const dir = mkdtempSync(join(tmpdir(), 'repro-data-vol-'))

try {
  const repo = join(dir, 'repo')
  const task = join(dir, 'tasks', 'one')
  const temp = join(dir, 'tmp')
  const agent = join(dir, 'agent.mjs')
  const settingsOut = join(dir, 'settings.json')

  mkdirSync(repo, { recursive: true })
  mkdirSync(task, { recursive: true })
  mkdirSync(join(temp, 'before'), { recursive: true })
  writeFileSync(join(temp, 'before/rows.jsonl'), '')

  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q')
  writeFileSync(join(repo, 'a.txt'), 'a')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')
  writeFileSync(join(task, 'prompt.md'), 'hi')
  writeFileSync(join(task, 'grade.mjs'), 'export const grade = () => []')
  writeFileSync(
    agent,
    `#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(settingsOut)}, process.argv[process.argv.indexOf('--settings') + 1])
`,
    { mode: 0o755 },
  )

  const realTemp = realpathSync.native(temp)
  const dataTemp = join('/System/Volumes/Data', realTemp)
  spawnSync(
    process.execPath,
    [runner, '--out', dataTemp, '--tasks', join(dir, 'tasks'), '--trials', '1', '--agent', agent],
    { cwd: repo, env: { ...process.env, TMPDIR: temp }, encoding: 'utf8' },
  )

  const deny = JSON.parse(readFileSync(settingsOut, 'utf8')).sandbox.filesystem.denyRead
  if (deny.includes(dataTemp) || deny.includes(realTemp)) {
    console.error(`FAIL: resultFolders denied the whole temporary folder (${dataTemp})`)
    process.exit(1)
  }
  console.log('PASS: resultFolders closed only labels and not the whole temporary folder')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
