import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(
  new URL('../../../../scripts/check-private-terms.mjs', import.meta.url),
)
const winHome = ['C:', 'Users', 'jordan', 'stillstats'].join('\\')
const winJsonHome = ['C:', 'Users', 'jordan', 'stillstats'].join('\\\\')
const winAllowed = ['C:', 'Users', 'someone', 'stillstats'].join('\\')

const dir = mkdtempSync(join(tmpdir(), 'repro-win-home-'))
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

  writeFileSync(join(dir, 'trace.txt'), `at ${winHome}\\src\\app.ts:12\n`)
  git('add', 'trace.txt')
  git('commit', '-q', '-m', 'Paste Windows stack trace')

  const failures = []
  if (check([]).status !== 1) failures.push('tree mode exited 0 on Windows home path (expected 1)')
  if (check(['--range', `${base}..HEAD`]).status !== 1)
    failures.push('range mode exited 0 on Windows home path (expected 1)')
  if (check(['--stdin'], `Stack trace from ${winHome}`).status !== 1)
    failures.push('stdin exited 0 on Windows home path (expected 1)')
  if (check(['--stdin'], `{"cwd":"${winJsonHome}"}`).status !== 1)
    failures.push('stdin exited 0 on JSON-escaped Windows home path (expected 1)')
  if (check(['--stdin'], `Example: ${winAllowed}`).status !== 0)
    failures.push('stdin failed on made-up Windows user someone (expected 0)')

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`)
    process.exit(1)
  }
  console.log('PASS: Windows home paths are rejected while someone stays allowed')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
