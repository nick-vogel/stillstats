import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(
  new URL('../../../../scripts/check-private-terms.mjs', import.meta.url),
)
const compactCoords = [1, 41, 58, 55].join('.')
const tsx = [
  'export function Icon() {',
  '  return (',
  '    <svg viewBox="0 0 24 24">',
  '      <path',
  '        fill="currentColor"',
  `        d="M21.41 11.58l-9-9 ${compactCoords} 0z"`,
  '      />',
  '    </svg>',
  '  )',
  '}',
  '',
].join('\n')

const dir = mkdtempSync(join(tmpdir(), 'repro-multiline-svg-'))
try {
  const git = (...args) => {
    const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
    if (res.status !== 0) throw new Error(`git ${args.join(' ')}: ${res.stderr}`)
    return res.stdout.trim()
  }
  const check = (args, input) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: dir,
      encoding: 'utf8',
      input,
      env: { ...process.env, PRIVATE_TERMS_FILE: join(dir, 'no-such.txt') },
    })

  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Tester')
  git('config', 'user.email', 'tester@users.noreply.github.com')
  writeFileSync(join(dir, 'README.md'), 'clean\n')
  git('add', 'README.md')
  git('commit', '-q', '-m', 'init')
  const base = git('rev-parse', 'HEAD')

  writeFileSync(join(dir, 'Icon.tsx'), tsx)
  git('add', 'Icon.tsx')
  git('commit', '-q', '-m', 'Add multi-line SVG path')

  const stdinRes = check(['--stdin'], tsx)
  const treeRes = check([])
  const rangeRes = check(['--range', `${base}..HEAD`])

  const failures = []
  if (stdinRes.status !== 0) failures.push(`stdin exited ${stdinRes.status} (expected 0)`)
  if (treeRes.status !== 0)
    failures.push(`tree mode exited ${treeRes.status} (expected 0): ${treeRes.stderr.trim()}`)
  if (rangeRes.status !== 0)
    failures.push(`range mode exited ${rangeRes.status} (expected 0): ${rangeRes.stderr.trim()}`)

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`)
    process.exit(1)
  }
  console.log('PASS: multi-line SVG <path> data passes in stdin, tree, and range modes')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
