import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const SCRIPT = resolve('scripts/flow.mjs')
const dir = mkdtempSync(join(tmpdir(), 'flow-repro-listing-'))

try {
  // 1. Missing FLOW_BRANCH_LISTING should print a single clean flow: error, not an unhandled Node stack trace.
  const missing = spawnSync(process.execPath, [SCRIPT, 'stillstats#17'], {
    encoding: 'utf8',
    env: { ...process.env, FLOW_BRANCH_LISTING: join(dir, 'missing.txt') },
  })
  assert.equal(missing.status, 1)
  assert.equal(missing.stdout, '')
  assert.match(missing.stderr, /^flow: /, `expected clean flow: error, got:\n${missing.stderr}`)
  assert.equal(missing.stderr.trim().split('\n').length, 1)

  // 2. Relative FLOW_BRANCH_LISTING from another cwd should resolve against the caller's cwd, not REPO_ROOT.
  writeFileSync(join(dir, 'refs.txt'), 'refs/heads/stillstats-17-pro-tier\n')
  const rel = spawnSync(process.execPath, [SCRIPT, 'stillstats#17'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, FLOW_BRANCH_LISTING: './refs.txt' },
  })
  assert.equal(rel.status, 0, `expected exit 0, got ${rel.status}:\n${rel.stderr}`)
  assert.equal(rel.stdout, 'flow: epic-branch\nbase: stillstats-17-pro-tier\n')

  // 3. CRLF line endings in FLOW_BRANCH_LISTING should not leak \r or break deduplication.
  const crlf = join(dir, 'crlf.txt')
  writeFileSync(
    crlf,
    'refs/heads/stillstats-17-pro-tier\r\nrefs/remotes/origin/stillstats-17-pro-tier\n',
  )
  const mixed = spawnSync(process.execPath, [SCRIPT, 'stillstats#17'], {
    encoding: 'utf8',
    env: { ...process.env, FLOW_BRANCH_LISTING: crlf },
  })
  assert.equal(mixed.status, 0, `expected exit 0, got ${mixed.status}:\n${mixed.stderr}`)
  assert.equal(mixed.stdout, 'flow: epic-branch\nbase: stillstats-17-pro-tier\n')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
