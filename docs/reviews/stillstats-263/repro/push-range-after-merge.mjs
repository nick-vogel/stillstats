import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const workflowPath = fileURLToPath(
  new URL('../../../../.github/workflows/public-repository.yml', import.meta.url),
)
const scriptPath = fileURLToPath(
  new URL('../../../../scripts/check-private-terms.mjs', import.meta.url),
)

// Extract the exact `run: |` block of "The lines, messages and addresses the push adds".
const workflow = readFileSync(workflowPath, 'utf8')
const match = workflow.match(
  /name: The lines, messages and addresses the push adds[\s\S]*?run: \|\n((?: {10}.*\n)+)/,
)
if (!match) throw new Error('Could not locate push step run block in public-repository.yml')
const pushRunBlock = match[1]
  .replace(/^ {10}/gm, '')
  .replace('scripts/check-private-terms.mjs', scriptPath)

const teamDomain = ['harbor-crew', 'cloudflareaccess.com'].join('.')
const tailnetIp = [100, 64, 0, 7].join('.')

const makeRepo = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  const git = (...args) => {
    const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
    if (res.status !== 0) throw new Error(`git ${args.join(' ')}: ${res.stderr}`)
    return res.stdout.trim()
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Tester')
  git('config', 'user.email', 'tester@users.noreply.github.com')
  writeFileSync(join(dir, 'README.md'), 'clean\n')
  git('add', 'README.md')
  git('commit', '-q', '-m', 'init')
  return { dir, git }
}

const runPushStep = (cwd, env) =>
  spawnSync('bash', ['-euo', 'pipefail', '-c', pushRunBlock], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, PRIVATE_TERMS_FILE: join(cwd, 'no-such.txt'), ...env },
  })

const failures = []

// Case 1: Clean feature branch merges origin/main after main fixed a pre-existing historical commit.
{
  const { dir, git } = makeRepo('repro-push-merge-')
  try {
    git('checkout', '-q', '-b', 'feature')
    writeFileSync(join(dir, 'feature.txt'), 'clean feature\n')
    git('add', 'feature.txt')
    git('commit', '-q', '-m', 'Clean feature work')
    const before = git('rev-parse', 'HEAD')

    git('checkout', '-q', 'main')
    writeFileSync(join(dir, 'deploy.md'), `${teamDomain}\n`)
    git('add', 'deploy.md')
    git('commit', '-q', '-m', 'Historical main commit predating check')
    writeFileSync(join(dir, 'deploy.md'), 'example.cloudflareaccess.com\n')
    git('add', 'deploy.md')
    git('commit', '-q', '-m', 'Clean up deploy doc on main')
    const mainSha = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', mainSha)

    git('checkout', '-q', 'feature')
    git('merge', '-q', 'origin/main', '-m', 'Merge origin/main into feature')
    const headSha = git('rev-parse', 'HEAD')

    const res = runPushStep(dir, {
      BEFORE: before,
      CREATED: 'false',
      GITHUB_SHA: headSha,
      GITHUB_REF: 'refs/heads/feature',
    })
    if (res.status !== 0) {
      failures.push(
        `merge-from-main push on clean feature branch exited ${res.status} (expected 0):\n${res.stdout}${res.stderr}`,
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Case 2: Concurrency drops intermediate push 2 (which leaked an IP); push 3 removes it from tree.
// Push 3 arrives with BEFORE=push2, so $BEFORE..$GITHUB_SHA skips push 2 completely.
{
  const { dir, git } = makeRepo('repro-push-concurrency-')
  try {
    const mainSha = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', mainSha)

    git('checkout', '-q', '-b', 'no-pr-branch')
    writeFileSync(join(dir, 'notes.md'), 'push 1 clean\n')
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'Push 1')

    // Push 2 (dropped by concurrency while Push 1 runs): adds IP to public history.
    writeFileSync(join(dir, 'notes.md'), `host ${tailnetIp}\n`)
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'Push 2 leaks IP')
    const push2Sha = git('rev-parse', 'HEAD')

    // Push 3: removes IP from working tree so "The tree" passes; BEFORE is push2Sha.
    writeFileSync(join(dir, 'notes.md'), 'clean again\n')
    git('add', 'notes.md')
    git('commit', '-q', '-m', 'Push 3 cleans tree')
    const push3Sha = git('rev-parse', 'HEAD')

    const res = runPushStep(dir, {
      BEFORE: push2Sha,
      CREATED: 'false',
      GITHUB_SHA: push3Sha,
      GITHUB_REF: 'refs/heads/no-pr-branch',
    })
    if (res.status !== 1) {
      failures.push(
        `push 3 after concurrency-dropped push 2 exited ${res.status} (expected 1; missed push 2's leaked IP):\n${res.stdout}${res.stderr}`,
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`)
  process.exit(1)
}
console.log(
  'PASS: push workflow checks non-main branches against origin/main without pulling in main history or skipping dropped pushes',
)
