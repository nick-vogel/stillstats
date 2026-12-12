import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { runFromRepoRoot } from './lib/repo-root.mjs'

// pnpm flow, spawned as a CLI, with the branch listing injected through FLOW_BRANCH_LISTING: the path of
// a file holding one full refname per line, as `git for-each-ref --format='%(refname)'` prints them.
const ROOT = runFromRepoRoot()
const SCRIPT = join(ROOT, 'scripts', 'flow.mjs')

let dir
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = undefined
})

/** Run `node scripts/flow.mjs ...args` against `refs`, or against the real listing when `refs` is undefined. */
function flow(args, refs) {
  const env = { ...process.env }
  delete env.FLOW_BRANCH_LISTING
  if (refs !== undefined) {
    dir = mkdtempSync(join(tmpdir(), 'flow-'))
    env.FLOW_BRANCH_LISTING = join(dir, 'refs.txt')
    writeFileSync(env.FLOW_BRANCH_LISTING, `${refs.join('\n')}\n`)
  }
  return spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8', env })
}

describe('pnpm flow', () => {
  it('names the epic-branch flow, and the epic branch as the base, for an epic whose branch exists', () => {
    const result = flow(
      ['stillstats#17'],
      ['refs/heads/stillstats-17-pro-tier', 'refs/remotes/origin/stillstats-17-pro-tier'],
    )
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('flow: epic-branch\nbase: stillstats-17-pro-tier\n')
  })

  it.each([
    ['only under a remote other than origin', ['refs/remotes/archive/stillstats-17-pro-tier']],
    [
      'only as a local branch, not yet pushed',
      ['refs/heads/main', 'refs/heads/stillstats-17-pro-tier'],
    ],
  ])('finds the epic branch when it is %s', (_where, refs) => {
    const result = flow(['stillstats#17'], refs)
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('flow: epic-branch\nbase: stillstats-17-pro-tier\n')
  })

  it('names the per-ticket flow, and main as the base, for an epic with no epic branch', () => {
    const result = flow(
      ['stillstats#251'],
      [
        'refs/heads/main',
        'refs/remotes/origin/HEAD',
        'refs/remotes/origin/main',
        'refs/heads/stillstats-2510-a-longer-number',
        'refs/heads/stillstats-25-a-shorter-number',
        'refs/remotes/origin/creator-analytics-251-the-other-tracker',
        'refs/heads/old-stillstats-251-not-at-the-start',
        'refs/heads/stillstats-251',
      ],
    )
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('flow: per-ticket\nbase: main\n')
  })

  it('names the per-ticket flow from main for creator-analytics#1037, although its epic branch exists', () => {
    const result = flow(
      ['creator-analytics#1037'],
      [
        'refs/heads/creator-analytics-1037-make-stillstats-faster',
        'refs/remotes/archive/creator-analytics-1037-make-stillstats-faster',
      ],
    )
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    const [flowLine, baseLine, note, ...rest] = result.stdout.split('\n')
    expect([flowLine, baseLine]).toEqual(['flow: per-ticket', 'base: main'])
    expect(note).toMatch(/^note: /)
    expect(note).toContain('2026-12-04')
    expect(note).toContain('creator-analytics-1037-make-stillstats-faster')
    expect(rest).toEqual([''])
  })

  it.each([
    ['no reference', []],
    ['two references', ['stillstats#251', 'stillstats#17']],
    ['a bare number', ['251']],
    ['a tracker with no number', ['stillstats#']],
    ['a number that is not one', ['stillstats#abc']],
    ['zero', ['stillstats#0']],
    ['a leading zero', ['stillstats#0251']],
    ['no tracker', ['#251']],
    ['a space for the #', ['stillstats 251']],
    ['a tracker that numbers no Stillstats epic', ['riverbed#4']],
    ['an owner in front of the tracker', ['nick-vogel/stillstats#251']],
    ['a flag', ['--help']],
  ])('refuses %s with exit 2 and a message naming the form', (_what, args) => {
    const result = flow(args, ['refs/heads/main'])
    expect(result.status).toBe(2)
    expect(result.stdout).toBe('')
    const lines = result.stderr.split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toBe('')
    const [message] = lines
    expect(message).toMatch(/^flow: /)
    if (args.length === 1) expect(message).toContain(`"${args[0]}"`)
    expect(message).toContain('<tracker>#<epic number>')
    expect(message).toContain('stillstats')
    expect(message).toContain('creator-analytics')
    expect(message).toContain("pnpm flow 'stillstats#251'")
  })

  it('refuses to guess a base when one epic has two epic branches, and names both', () => {
    const result = flow(
      ['stillstats#17'],
      [
        'refs/heads/stillstats-17-pro-tier',
        'refs/remotes/origin/stillstats-17-pro-tier',
        'refs/remotes/origin/stillstats-17-old',
      ],
    )
    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toMatch(/^flow: /)
    expect(result.stderr).toContain('stillstats-17-pro-tier')
    expect(result.stderr).toContain('stillstats-17-old')
  })

  // Which branches exist differs between this checkout and CI's, so git reads a scratch repository
  // through GIT_DIR, which runFromRepoRoot leaves in place: a local branch, a remote-tracking branch,
  // and a tag, which is no branch.
  it('reads the local and remote-tracking branches from git when no listing is injected', () => {
    dir = mkdtempSync(join(tmpdir(), 'flow-'))
    const env = {
      ...process.env,
      GIT_DIR: join(dir, 'repository.git'),
      GIT_AUTHOR_NAME: 'flow test',
      GIT_AUTHOR_EMAIL: 'flow-test@example.invalid',
      GIT_COMMITTER_NAME: 'flow test',
      GIT_COMMITTER_EMAIL: 'flow-test@example.invalid',
    }
    delete env.FLOW_BRANCH_LISTING
    const git = (...args) => {
      const result = spawnSync('git', args, { encoding: 'utf8', env })
      expect(result.stderr).toBe('')
      expect(result.status).toBe(0)
      return result.stdout.trim()
    }
    git('init', '--quiet', '--bare', env.GIT_DIR)
    const commit = git('commit-tree', git('mktree'), '-m', 'flow test')
    git('update-ref', 'refs/heads/stillstats-17-pro-tier', commit)
    git('update-ref', 'refs/remotes/origin/stillstats-18-remote-only', commit)
    git('update-ref', 'refs/tags/stillstats-19-a-tag', commit)

    const run = (reference) => spawnSync('node', [SCRIPT, reference], { encoding: 'utf8', env })
    for (const [reference, stdout] of [
      ['stillstats#17', 'flow: epic-branch\nbase: stillstats-17-pro-tier\n'],
      ['stillstats#18', 'flow: epic-branch\nbase: stillstats-18-remote-only\n'],
      ['stillstats#19', 'flow: per-ticket\nbase: main\n'],
    ]) {
      const result = run(reference)
      expect(result.stderr).toBe('')
      expect(result.status).toBe(0)
      expect(result.stdout).toBe(stdout)
    }
  })

  it('exits 1 with git’s error when git cannot read the branches', () => {
    dir = mkdtempSync(join(tmpdir(), 'flow-'))
    const result = spawnSync('node', [SCRIPT, 'stillstats#251'], {
      encoding: 'utf8',
      env: { ...process.env, FLOW_BRANCH_LISTING: '', GIT_DIR: join(dir, 'no-repository') },
    })
    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr).toMatch(/^flow: git cannot read the branches: fatal: .*no-repository/)
    expect(result.stderr.trim().split('\n')).toHaveLength(1)
  })

  it('runs as the root script pnpm flow', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    expect(pkg.scripts.flow).toBe('node scripts/flow.mjs')
  })

  // The epic-loop coordinator and worktree-bootstrap decide a run's flow by finding the words
  // "per-ticket flow" in this repository's rules file. A trim that drops them moves every run to the
  // epic-branch flow, and nothing else fails.
  it('stays named in AGENTS.md, beside the words "per-ticket flow"', () => {
    const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8')
    expect(agents).toContain('per-ticket flow')
    expect(agents).toContain('pnpm flow')
  })

  // The tracker rule files an archived epic again here once its work starts. creator-analytics#1037 is
  // the exception, and nothing but AGENTS.md says so: the command decides the flow, not the tracker.
  it('leaves AGENTS.md saying creator-analytics#1037 stays in the private archive, with its tickets filed here', () => {
    const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8')
    const sentence = agents.split(/(?<=\.)\s/).find((s) => s.includes('creator-analytics#1037'))
    expect(sentence).toBeDefined()
    expect(sentence).toContain('`nick-vogel/creator-analytics`')
    expect(sentence).toContain('2026-11-27')
    expect(sentence).toContain('its tickets are filed here')
  })
})
