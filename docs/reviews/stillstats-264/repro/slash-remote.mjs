import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const SCRIPT = resolve('scripts/flow.mjs')
const dir = mkdtempSync(join(tmpdir(), 'flow-repro-slash-remote-'))

try {
  const gitDir = join(dir, 'repo.git')
  const env = {
    ...process.env,
    GIT_DIR: gitDir,
    GIT_AUTHOR_NAME: 'repro',
    GIT_AUTHOR_EMAIL: 'repro@example.invalid',
    GIT_COMMITTER_NAME: 'repro',
    GIT_COMMITTER_EMAIL: 'repro@example.invalid',
  }
  delete env.FLOW_BRANCH_LISTING

  const git = (...args) => {
    const res = spawnSync('git', args, { encoding: 'utf8', env, input: '' })
    assert.equal(res.status, 0, `git ${args.join(' ')} failed: ${res.stderr}`)
    return res.stdout.trim()
  }

  git('init', '--quiet', '--bare', gitDir)
  const commit = git('commit-tree', git('mktree'), '-m', 'repro')
  git('remote', 'add', 'team/origin', 'https://example.invalid/repo.git')
  git('update-ref', 'refs/remotes/team/origin/stillstats-17-pro-tier', commit)

  const result = spawnSync(process.execPath, [SCRIPT, 'stillstats#17'], { encoding: 'utf8', env })
  assert.equal(result.stderr, '')
  assert.equal(result.status, 0)
  assert.equal(
    result.stdout,
    'flow: epic-branch\nbase: stillstats-17-pro-tier\n',
    `expected epic-branch for remote team/origin, got: ${JSON.stringify(result.stdout)}`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
