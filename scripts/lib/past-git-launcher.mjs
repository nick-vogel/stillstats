// The PATH for the tooling suites (vitest.tooling.config.ts), which start git hundreds of times. On
// a Mac `/usr/bin/git` is Apple's launcher: it looks up the real git on every start, which costs
// more than most of the git commands these suites run.
import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'

const findGit = () =>
  execFileSync('/usr/bin/xcrun', ['--find', 'git'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()

/**
 * `path` with the folder of the real git right ahead of `/usr/bin`, so a git from an earlier folder,
 * such as Homebrew's, still comes first. As it was on any other system, and on a Mac with no
 * developer tools, where the launcher says so itself.
 */
export function pastGitLauncher(path, { platform = process.platform, find = findGit } = {}) {
  if (platform !== 'darwin') return path
  let folder
  try {
    folder = dirname(find())
  } catch {
    return path
  }
  return path
    .split(':')
    .flatMap((entry) => (entry === '/usr/bin' ? [folder, entry] : [entry]))
    .join(':')
}
