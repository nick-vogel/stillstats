// Repro for Finding 3: .github/workflows/public-repository.yml push step falls back to
// base=origin/main when BEFORE is unreachable in the clone on a push to refs/heads/main
// (e.g. force-push/amend to main with fetch-depth: 0). Because origin/main equals GITHUB_SHA,
// origin/main..GITHUB_SHA scans 0 commits and exits 0 despite bad author/committer email and
// private material in the commit message.
//
// Run from repo root:
//   node docs/reviews/stillstats-251/repro/r2-03-workflow-main-force-push-range.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve('scripts/check-private-terms.mjs')
const workflow = readFileSync('.github/workflows/public-repository.yml', 'utf8')
const block = workflow.match(
  /name: The lines, messages and addresses the push adds\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/,
)
if (!block) throw new Error('Could not find push step in public-repository.yml')
const pushRun = block[1].replace(/^ {10}/gm, '').replace('scripts/check-private-terms.mjs', script)

const goodEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: '12345+tester@users.noreply.github.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: '12345+tester@users.noreply.github.com',
  PRIVATE_TERMS_FILE: '/nonexistent-private-terms-file',
}
const badEmail = ['alice', 'private-company.example'].join('@')
const badHome = ['', 'Users', 'alice', 'work'].join('/')
const badIp = [10, 20, 30, 40].join('.')
const badEnv = { ...goodEnv, GIT_AUTHOR_EMAIL: badEmail, GIT_COMMITTER_EMAIL: badEmail }

function git(cwd, env, ...args) {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

const root = mkdtempSync(join(tmpdir(), 'repro-wf-force-push-'))
try {
  const origin = join(root, 'origin.git')
  const work = join(root, 'work')
  const ci = join(root, 'ci')

  git(root, goodEnv, 'init', '--bare', '-q', '-b', 'main', origin)
  git(root, goodEnv, 'clone', '-q', origin, work)

  writeFileSync(join(work, 'a.txt'), 'clean\n')
  git(work, goodEnv, 'add', 'a.txt')
  git(work, goodEnv, 'commit', '-q', '-m', 'initial commit')
  git(work, goodEnv, 'push', '-q', 'origin', 'main')

  writeFileSync(join(work, 'a.txt'), 'v2\n')
  git(work, goodEnv, 'commit', '-q', '-am', 'second commit')
  git(work, goodEnv, 'push', '-q', 'origin', 'main')
  const before = git(work, goodEnv, 'rev-parse', 'HEAD')

  // Force-push amended commit with non-noreply email and private terms in commit message; tree is clean.
  git(work, badEnv, 'commit', '--amend', '-q', '-m', `fix deploy from ${badHome} on ${badIp}`)
  git(work, badEnv, 'push', '-q', '--force', 'origin', 'main')
  const githubSha = git(work, goodEnv, 'rev-parse', 'HEAD')

  // --no-local uses upload-pack, matching GitHub Actions fetch-depth: 0 (reachable objects only).
  git(root, goodEnv, 'clone', '-q', '--no-local', origin, ci)
  git(ci, goodEnv, 'checkout', '-q', '--detach', githubSha)

  const treeRes = spawnSync('node', [script], { cwd: ci, env: goodEnv, encoding: 'utf8' })
  const wfRes = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', pushRun], {
    cwd: ci,
    env: {
      ...goodEnv,
      GITHUB_REF: 'refs/heads/main',
      GITHUB_SHA: githubSha,
      BEFORE: before,
      CREATED: 'false',
    },
    encoding: 'utf8',
  })

  if (treeRes.status === 0 && wfRes.status === 0) {
    console.error(
      `FAIL: workflow passed (tree=${treeRes.status}, push=${wfRes.status}, stdout=${JSON.stringify(wfRes.stdout.trim())}) on a force-pushed main commit with non-noreply email and private message`,
    )
    process.exit(1)
  }
  console.log(`PASS: workflow rejected force-pushed main commit (push=${wfRes.status})`)
  process.exit(0)
} finally {
  rmSync(root, { recursive: true, force: true })
}
