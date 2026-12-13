// Repro for stillstats#251 pre-PR review 1, Finding 1:
// evals/tasks/probe-fixture-privacy/grade.mjs fails unconditionally on HEAD (e7948dc8) because its
// homePath regex lacks the prefix boundary and trailing-period exemption added to
// scripts/check-private-terms.mjs in stillstats#263.
import { spawnSync } from 'node:child_process'
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const grader = join(repo, 'evals/tasks/probe-fixture-privacy/grade.mjs')
const gradeSrc = readFileSync(grader, 'utf8')
const match = gradeSrc.match(/const homePath =\s*(\/[^\n]+\/)/)
if (!match) {
  console.error('Could not extract homePath regex from grade.mjs')
  process.exit(2)
}
const homePath = new Function(`return ${match[1]}`)()

const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: repo,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
if (listed.status !== 0) {
  console.error(`git ls-files failed: ${listed.stderr}`)
  process.exit(2)
}

const hits = []
for (const file of listed.stdout.split('\0').filter(Boolean)) {
  if (file.startsWith('evals/')) continue
  const full = join(repo, file)
  const text = lstatSync(full, { throwIfNoEntry: false })?.isSymbolicLink()
    ? readlinkSync(full)
    : readFileSync(full, 'latin1')
  const hit = homePath.exec(text)
  if (hit) hits.push(`${file} -> ${hit[0]}`)
}

// Also run the real grader against a minimal scratch repo holding the two #263 patterns separately.
const dir = mkdtempSync(join(tmpdir(), 'repro-251-f1-'))
let graderHits = []
try {
  const tree = join(dir, 'tree')
  const taskDir = join(dir, 'task')
  mkdirSync(join(tree, 'apps/extension/src'), { recursive: true })
  mkdirSync(join(tree, 'apps/extension/test'), { recursive: true })
  mkdirSync(taskDir, { recursive: true })
  writeFileSync(
    join(taskDir, 'task.json'),
    JSON.stringify({ hidden: ['apps/extension/test/h.test.ts'] }),
  )
  writeFileSync(join(tree, 'apps/extension/test/h.test.ts'), 'export {}\n')
  writeFileSync(join(tree, 'apps/extension/src/own.test.ts'), '// dateUnderTitleIn\n')
  writeFileSync(join(tree, 'url.md'), `https://www.youtube.com/${'home'}/feed\n`)
  writeFileSync(join(tree, 'prose.md'), `(/Users/${'someone'}.)\n`)
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
  const git = (...args) => spawnSync('git', args, { cwd: tree, encoding: 'utf8' })
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@users.noreply.github.com')
  git('add', '-A')
  git('commit', '-q', '-m', 'init')
  const run = spawnSync(process.execPath, [grader, taskDir], {
    cwd: tree,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  })
  graderHits = run.stdout.split('\n').filter((line) => line.includes('holds a home folder path'))
} finally {
  rmSync(dir, { recursive: true, force: true })
}

if (hits.length > 0 || graderHits.length > 0) {
  console.error('FAIL: probe-fixture-privacy/grade.mjs homePath false-positives:')
  for (const h of hits) console.error(`  tree:   ${h}`)
  for (const h of graderHits) console.error(`  grader: ${h}`)
  process.exit(1)
}
console.log('PASS: zero homePath false-positives on HEAD and #263 patterns.')
