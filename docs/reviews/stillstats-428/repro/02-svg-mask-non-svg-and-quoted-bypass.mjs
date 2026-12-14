// Repro for Finding 2: scripts/check-private-terms.mjs svgPathData masks real IPv4 addresses in
// non-SVG tags (<path-*>, <path:*>), after unclosed `<path` in comments/prose, and inside quoted
// attributes of `<path>` — newly exposed across tree and --range modes by whole-file masking.
//
// Run from repo root:
//   node docs/reviews/stillstats-428/repro/02-svg-mask-non-svg-and-quoted-bypass.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve(process.env.CHECK_PRIVATE_SCRIPT || 'scripts/check-private-terms.mjs')
const env = { ...process.env, PRIVATE_TERMS_FILE: '/nonexistent-private-terms-file' }
const ip = [100, 64, 0, 7].join('.')

const cases = [
  ['custom element <path-icon>', 'icon.html', `<path-icon\n  d="M ${ip}"\n/>\n`],
  ['namespaced element <path:node>', 'node.xml', `<path:node\n  d="M ${ip}"\n/>\n`],
  [
    'unclosed <path in comment before d="M <ip>"',
    'note.js',
    `// Fix <path wrapping\nconst d = "M ${ip}"\n`,
  ],
  [
    "quoted attribute holding d='M <ip>' inside <path>",
    'attr.svg',
    `<svg>\n  <path\n    aria-label="host d='M ${ip}'"\n    d="M0 0z"\n  />\n</svg>\n`,
  ],
]

const failures = []

for (const [label, filename, content] of cases) {
  const stdinRes = spawnSync('node', [script, '--stdin'], {
    input: content,
    env,
    encoding: 'utf8',
  })
  if (stdinRes.status === 0) failures.push(`${label} bypassed --stdin (exit 0)`)

  const dir = mkdtempSync(join(tmpdir(), 'repro-428-02-'))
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
    git('commit', '-q', '-m', 'add sample')

    const treeRes = spawnSync('node', [script], { cwd: dir, env, encoding: 'utf8' })
    if (treeRes.status === 0) failures.push(`${label} bypassed tree mode (exit 0)`)

    const rangeRes = spawnSync('node', [script, '--range', `${base}..HEAD`], {
      cwd: dir,
      env,
      encoding: 'utf8',
    })
    if (rangeRes.status === 0) failures.push(`${label} bypassed --range mode (exit 0)`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (failures.length > 0) {
  console.error('FAIL: svgPathData masked non-SVG IPv4 addresses:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: all non-SVG and quoted-attribute IPv4 cases caught across all modes')
process.exit(0)
