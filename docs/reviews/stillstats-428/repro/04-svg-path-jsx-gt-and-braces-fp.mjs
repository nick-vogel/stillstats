// Repro for Finding 4: scripts/check-private-terms.mjs svgPathData rejects valid JSX/HTML <path>
// elements when a preceding attribute contains `>` (such as `onClick={() => ...}` or
// `aria-label="a > b"`) or when JSX wraps `d` in braces (`d={"M..."}` / `d={`M...`}`).
//
// Run from repo root:
//   node docs/reviews/stillstats-428/repro/04-svg-path-jsx-gt-and-braces-fp.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve(process.env.CHECK_PRIVATE_SCRIPT || 'scripts/check-private-terms.mjs')
const env = { ...process.env, PRIVATE_TERMS_FILE: '/nonexistent-private-terms-file' }
const dotted = ['M1', '41', '58', '55.12 0'].join('.')

const cases = [
  [
    'JSX arrow handler before d',
    'arrow.tsx',
    `<svg>\n  <path\n    onClick={() => hit()}\n    d="${dotted}"\n  />\n</svg>\n`,
  ],
  [
    'quoted attribute with > before d',
    'label.svg',
    `<svg>\n  <path\n    aria-label="a > b"\n    d="${dotted}"\n  />\n</svg>\n`,
  ],
  [
    'JSX curly string d={"M..."}',
    'curly.tsx',
    `<svg>\n  <path\n    d={"${dotted}"}\n  />\n</svg>\n`,
  ],
  [
    'JSX template literal d={`M...`}',
    'tmpl.tsx',
    `<svg>\n  <path\n    d={\`${dotted}\`}\n  />\n</svg>\n`,
  ],
]

const failures = []

for (const [label, filename, content] of cases) {
  const stdinRes = spawnSync('node', [script, '--stdin'], {
    input: content,
    env,
    encoding: 'utf8',
  })
  if (stdinRes.status !== 0) failures.push(`${label} failed --stdin (status ${stdinRes.status})`)

  const dir = mkdtempSync(join(tmpdir(), 'repro-428-04-'))
  try {
    const git = (...args) => {
      const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
      if (res.status !== 0) throw new Error(`git ${args.join(' ')}: ${res.stderr}`)
      return res.stdout.trim()
    }
    git('init', '-q', '-b', 'main')
    git('config', 'user.name', 'Maintainer')
    git('config', 'user.email', 'maintainer@users.noreply.github.com')
    writeFileSync(join(dir, 'README.md'), 'init\n')
    git('add', 'README.md')
    git('commit', '-q', '-m', 'init')
    const base = git('rev-parse', 'HEAD')

    writeFileSync(join(dir, filename), content)
    git('add', filename)
    git('commit', '-q', '-m', 'add component')

    const treeRes = spawnSync('node', [script], { cwd: dir, env, encoding: 'utf8' })
    if (treeRes.status !== 0) failures.push(`${label} failed tree mode (status ${treeRes.status})`)

    const rangeRes = spawnSync('node', [script, '--range', `${base}..HEAD`], {
      cwd: dir,
      env,
      encoding: 'utf8',
    })
    if (rangeRes.status !== 0)
      failures.push(`${label} failed --range mode (status ${rangeRes.status})`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (failures.length > 0) {
  console.error('FAIL: valid JSX/HTML <path> elements false-positived as IPv4:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: all valid JSX/HTML <path> variants exempted across all modes')
process.exit(0)
