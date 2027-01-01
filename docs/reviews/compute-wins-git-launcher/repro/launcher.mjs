import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pastGitLauncher } from '../../../../scripts/lib/past-git-launcher.mjs'

assert.equal(process.platform, 'darwin', 'Run on a Mac with working developer tools')
const git = realpathSync(
  execFileSync('/usr/bin/xcrun', ['--find', 'git'], { encoding: 'utf8' }).trim(),
)
const which = (PATH) =>
  spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8', env: { ...process.env, PATH } })
const check = (env) => {
  const result = spawnSync(
    process.execPath,
    [
      'node_modules/vitest/vitest.mjs',
      'run',
      '--config',
      'vitest.tooling.config.ts',
      'scripts/lib/past-git-launcher.test.mjs',
    ],
    { env: { ...process.env, ...env }, encoding: 'utf8' },
  )
  if (result.error) throw result.error
  const log = result.stdout + result.stderr
  console.log(log)
  assert.match(log, /Tests\s+.*\([0-9]+\)/, 'The launcher tests must have run')
  return result.status
}

switch (process.argv[2]) {
  case 'slash': {
    const path = '/usr/bin/:/usr/bin:/bin'
    assert.equal(realpathSync(which(path).stdout.trim()), '/usr/bin/git')
    const selected = which(pastGitLauncher(path))
    assert.equal(selected.status, 0)
    assert.equal(realpathSync(selected.stdout.trim()), git)
    break
  }
  case 'fallback': {
    const dir = mkdtempSync(join(tmpdir(), 'git-launcher-'))
    try {
      const env = { PATH: '/usr/bin:/bin', DEVELOPER_DIR: join(dir, 'missing') }
      assert.notEqual(spawnSync('/usr/bin/xcrun', ['--find', 'git'], { env }).status, 0)
      assert.equal(check(env), 0, 'Keeping the launcher is correct when lookup fails')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    break
  }
  case 'missing': {
    assert.equal(which('/bin').status, 1)
    assert.equal(check({ PATH: '/bin' }), 1, 'An empty lookup cannot prove a Git was selected')
    break
  }
  default:
    throw new Error('Choose slash, fallback or missing')
}
