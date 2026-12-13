// Repro for Finding 1: scripts/check-private-terms.mjs --range combined-diff parent column bug.
//   (a) Clean auto-merge of origin/main into a feature branch where both branches edited
//       non-overlapping lines of the same file fails --range origin/main..HEAD (and the
//       public-repository.yml push step) because --unified=100000000 collapses the file into one
//       combined hunk and prefix.startsWith('+') scans origin/main's '+ ' line (regressed vs BASE).
//   (b) Conflict resolution on a feature branch merging origin/main that keeps an ancestor IPv4
//       scrubbed on origin/main (prefix ' +') bypasses --range origin/main..HEAD (exits 0).
//
// Run from repo root:
//   node docs/reviews/stillstats-428/repro/01-range-merge-parent-columns.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve(process.env.CHECK_PRIVATE_SCRIPT || 'scripts/check-private-terms.mjs')
const workflow = resolve('.github/workflows/public-repository.yml')
const ip = [100, 64, 0, 7].join('.')
const failures = []

function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'repro-428-01-'))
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
  return { dir, git, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

function runRange(cwd, range) {
  return spawnSync('node', [script, '--range', range], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, PRIVATE_TERMS_FILE: join(cwd, 'no-such-terms.txt') },
  })
}

// (a) Clean auto-merge of origin/main into feature must not scan origin/main's own line
{
  const { dir, git, cleanup } = makeRepo()
  try {
    const lines = (overrides = {}) =>
      `${Array.from({ length: 20 }, (_, i) => overrides[i] ?? `line ${i + 1}`).join('\n')}\n`
    writeFileSync(join(dir, 'notes.md'), lines())
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'base')

    git('checkout', '-q', '-b', 'feature')
    const before = git('rev-parse', 'HEAD')
    writeFileSync(join(dir, 'notes.md'), lines({ 19: 'feature clean edit' }))
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'feature edit')

    git('checkout', '-q', 'main')
    writeFileSync(join(dir, 'notes.md'), lines({ 0: `main pre-existing ${ip}` }))
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'main line 1')
    const mainTip = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', mainTip)

    git('checkout', '-q', 'feature')
    git('merge', '-q', '--no-edit', 'origin/main')

    const rangeRes = runRange(dir, `${mainTip}..HEAD`)
    if (rangeRes.status !== 0) {
      failures.push(
        `clean auto-merge of origin/main into feature failed --range (status ${rangeRes.status}): ${rangeRes.stderr
          .split('\n')
          .filter((l) => !l.includes('no private terms'))
          .join(' | ')}`,
      )
    }

    const wfSrc = readFileSync(workflow, 'utf8')
    const block = wfSrc.match(
      /name: The lines, messages and addresses the push adds\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/,
    )
    const run = block[1].replace(/^ {10}/gm, '').replace('scripts/check-private-terms.mjs', script)
    const pushRes = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', run], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        PRIVATE_TERMS_FILE: join(dir, 'no-such-terms.txt'),
        CREATED: 'false',
        BEFORE: before,
        GITHUB_SHA: git('rev-parse', 'HEAD'),
        GITHUB_REF: 'refs/heads/feature',
      },
    })
    if (pushRes.status !== 0) {
      failures.push(
        `public-repository.yml push step failed clean merge of origin/main (status ${pushRes.status})`,
      )
    }
  } finally {
    cleanup()
  }
}

// (b) Conflict resolution keeping an ancestor IP scrubbed by origin/main (prefix ' +') must fail --range
{
  const { dir, git, cleanup } = makeRepo()
  try {
    writeFileSync(join(dir, 'notes.md'), `old ${ip}\nline2\n`)
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'ancestor')

    git('checkout', '-q', '-b', 'feature')
    writeFileSync(join(dir, 'notes.md'), `old ${ip}\nline2-feature\n`)
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'feature touches line 2')

    git('checkout', '-q', 'main')
    writeFileSync(join(dir, 'notes.md'), 'scrubbed\nline2-main\n')
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'main scrubs ancestor line')
    const mainTip = git('rev-parse', 'HEAD')

    git('checkout', '-q', 'feature')
    spawnSync('git', ['merge', '-q', '--no-commit', '--no-ff', 'main'], { cwd: dir })
    writeFileSync(join(dir, 'notes.md'), `old ${ip}\nline2-feature\nline2-main\n`)
    git('add', 'notes.md')
    git('commit', '-q', '--no-edit')

    writeFileSync(join(dir, 'notes.md'), 'clean\n')
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'clean tree later')

    const rangeRes = runRange(dir, `${mainTip}..HEAD`)
    if (rangeRes.status === 0) {
      failures.push(
        "merge conflict keeping an ancestor IP scrubbed by origin/main (prefix ' +') bypassed --range (exit 0)",
      )
    }
  } finally {
    cleanup()
  }
}

if (failures.length > 0) {
  console.error('FAIL: --range combined-diff parent column defects:')
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('PASS: --range combined-diff parent columns handled correctly')
process.exit(0)
