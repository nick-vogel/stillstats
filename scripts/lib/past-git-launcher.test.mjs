import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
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

  // CI's Linux image has no launcher. A Mac whose git comes from Homebrew passes with that one.
  it.runIf(process.platform === 'darwin')('is the path these suites start git from', () => {
    const git = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).stdout.trim()
    expect(git).not.toBe('/usr/bin/git')
  })
})
