// Repro for Finding 3: homeFolder in scripts/check-private-terms.mjs and homePath in
// evals/tasks/probe-fixture-privacy/grade.mjs miss Windows percent-encoded file:// URIs,
// WSL/Git Bash Windows home paths, mixed-slash Windows paths, and multi-dot someone..* names.
//
// Run from repo root:
//   node docs/reviews/stillstats-428/repro/03-home-folder-windows-wsl-and-someone-dots.mjs
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const script = resolve(process.env.CHECK_PRIVATE_SCRIPT || 'scripts/check-private-terms.mjs')
const gradeFile = resolve(process.env.GRADE_SCRIPT || 'evals/tasks/probe-fixture-privacy/grade.mjs')
const env = { ...process.env, PRIVATE_TERMS_FILE: '/nonexistent-private-terms-file' }
const user = 'jordan'

const gradeSrc = readFileSync(gradeFile, 'utf8')
const gradeMatch = gradeSrc.match(/const homePath =\n\s*(\/.+\/)/)
if (!gradeMatch) throw new Error('Could not extract homePath from grade.mjs')
const gradeHomePath = new Function(`return ${gradeMatch[1]}`)()

const mustFail = [
  [
    'percent-encoded Windows file:// URI (upper %3A)',
    ['file:///C%3A', 'Users', user, 'x'].join('/'),
  ],
  [
    'percent-encoded Windows file:// URI (lower %3a)',
    ['file:///c%3a', 'Users', user, 'x'].join('/'),
  ],
  [
    'percent-encoded localhost Windows file:// URI',
    ['file://localhost/C%3A', 'Users', user, 'x'].join('/'),
  ],
  ['WSL Windows mount path', ['', 'mnt', 'c', 'Users', user, 'Downloads'].join('/')],
  ['Git Bash Windows mount path', ['', 'c', 'Users', user, 'Downloads'].join('/')],
  ['mixed-slash Windows path (\\ then /)', `${['C:', 'Users'].join('\\')}/${user}/x`],
  ['mixed-slash Windows path (/ then \\)', `${['C:', 'Users'].join('/')}\\${user}\\x`],
  ['multi-dot someone..admin username', ['', 'Users', 'someone..admin', 'x'].join('/')],
]

const mustPass = [
  ['made-up someone with trailing dot', ['', 'Users', 'someone.'].join('/')],
  ['made-up someone in WSL path', ['', 'mnt', 'c', 'Users', 'someone', 'x'].join('/')],
  [
    'made-up someone in percent-encoded file URI',
    ['file:///C%3A', 'Users', 'someone', 'x'].join('/'),
  ],
  ['URL path /c/Users/<user>', `https://example.com/c/${['Users', user].join('/')}`],
]

const failures = []

for (const [label, sample] of mustFail) {
  const res = spawnSync('node', [script, '--stdin'], { input: sample, env, encoding: 'utf8' })
  if (res.status === 0) failures.push(`check-private-terms.mjs bypassed on ${label} (exit 0)`)
  if (!gradeHomePath.test(sample)) failures.push(`grade.mjs homePath bypassed on ${label}`)
}

for (const [label, sample] of mustPass) {
  const res = spawnSync('node', [script, '--stdin'], { input: sample, env, encoding: 'utf8' })
  if (res.status !== 0) failures.push(`check-private-terms.mjs false-positived on ${label}`)
  if (gradeHomePath.test(sample)) failures.push(`grade.mjs homePath false-positived on ${label}`)
}

if (failures.length > 0) {
  console.error('FAIL: homeFolder / homePath defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: all Windows/WSL/URI/someone-dot home path cases handled in both files')
process.exit(0)
