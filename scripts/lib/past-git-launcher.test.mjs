import { spawnSync } from 'node:child_process'
import { describe, expect, inject, it } from 'vitest'
import { pastGitLauncher } from './past-git-launcher.mjs'
import { runFromRepoRoot } from './repo-root.mjs'

runFromRepoRoot()

const find = () => '/Applications/Xcode.app/usr/bin/git'
const path = '/opt/homebrew/bin:/usr/bin:/bin'

describe('pastGitLauncher', () => {
  it("puts the real git's folder right ahead of the launcher's, behind every earlier folder", () => {
    expect(pastGitLauncher(path, { platform: 'darwin', find })).toBe(
      '/opt/homebrew/bin:/Applications/Xcode.app/usr/bin:/usr/bin:/bin',
    )
  })

  it('leaves the path alone on another system, and on a Mac with no developer tools', () => {
    const none = () => {
      throw new Error('xcrun: error: invalid active developer path')
    }
    expect(pastGitLauncher(path, { platform: 'linux', find })).toBe(path)
    expect(pastGitLauncher(path, { platform: 'darwin', find: none })).toBe(path)
  })

  // Limits: CI's Linux image has no launcher, so this runs on a Mac alone.
  it.runIf(process.platform === 'darwin')('chose the git these suites start', () => {
    const answerOf = (command, args, PATH) => {
      const result = spawnSync(command, args, {
        encoding: 'utf8',
        env: { ...process.env, PATH },
      })
      return result.status === 0 ? result.stdout.trim() : ''
    }
    const pathBefore = inject('pathBefore')
    const before = answerOf('/usr/bin/which', ['git'], pathBefore)
    const real = answerOf('/usr/bin/xcrun', ['--find', 'git'], pathBefore)
    const now = answerOf('/usr/bin/which', ['git'], process.env.PATH)

    expect(before).not.toBe('')
    expect(now).toBe(before === '/usr/bin/git' && real ? real : before)
    if (!real) expect(process.env.PATH).toBe(pathBefore)
  })
})
