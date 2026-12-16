// These tests build merge commits shaped like the ones GitHub writes when it merges a pull request
// (`Merge pull request #<n> from <owner>/<branch>`, the title as the body's first line). They cannot
// observe a change in GitHub's merge message, and they never call GitHub: drafting the first real
// release note from `main` is the step that shows the script still reads it.
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { mergedSinceRelease } from '../src/merged-since-release.ts'

const run = promisify(execFile)

const repos: string[] = []

afterAll(async () => {
  await Promise.all(repos.splice(0).map((repo) => rm(repo, { recursive: true, force: true })))
})

/** A git repository whose history is the same on any machine, whatever the user's git config. */
async function fixtureRepo() {
  const repo = await mkdtemp(join(tmpdir(), 'merged-since-release-'))
  repos.push(repo)
  let clock = Date.UTC(2026, 10, 1) / 1000

  async function git(...args: string[]): Promise<string> {
    clock += 60
    const date = `${clock} +0000`
    const { stdout } = await run(
      'git',
      ['-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', ...args],
      {
        cwd: repo,
        env: {
          PATH: process.env.PATH,
          HOME: repo,
          GIT_CONFIG_GLOBAL: '/dev/null',
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_AUTHOR_NAME: 'Fixture',
          GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
          GIT_AUTHOR_DATE: date,
          GIT_COMMITTER_NAME: 'Fixture',
          GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
          GIT_COMMITTER_DATE: date,
        },
      },
    )
    return stdout.trim()
  }

  async function writeFiles(files: Record<string, string | null>): Promise<void> {
    for (const [path, text] of Object.entries(files)) {
      if (text === null) {
        await git('rm', '--quiet', path)
      } else {
        await mkdir(dirname(join(repo, path)), { recursive: true })
        await writeFile(join(repo, path), text)
        await git('add', path)
      }
    }
  }

  /** A commit straight on the current branch. `null` deletes a file. Answers the commit's sha. */
  async function commit(
    subject: string,
    files: Record<string, string | null> = {},
  ): Promise<string> {
    await writeFiles(files)
    await git('commit', '--quiet', '--allow-empty', '-m', subject)
    return git('rev-parse', 'HEAD')
  }

  /** A pull request merged into `main` the way GitHub merges one. Answers the merge commit's sha. */
  async function mergePullRequest(
    number: number,
    branch: string,
    title: string,
    files: Record<string, string | null> = {},
  ): Promise<string> {
    await git('switch', '--quiet', '-c', branch)
    await commit(`Work for ${branch}`, files)
    await git('switch', '--quiet', 'main')
    await git(
      'merge',
      '--quiet',
      '--no-ff',
      '-m',
      `Merge pull request #${number} from nick-vogel/${branch}`,
      '-m',
      title,
      branch,
    )
    return git('rev-parse', 'HEAD')
  }

  async function tag(name: string, ref = 'HEAD'): Promise<void> {
    await git('tag', name, ref)
  }

  await git('init', '--quiet', '-b', 'main')
  await commit('The first commit', { 'README.md': 'Stillstats\n' })
  return { repo, git, commit, mergePullRequest, tag }
}

function numbersOf(result: Awaited<ReturnType<typeof mergedSinceRelease>>): number[] {
  return result.pullRequests.map(({ number }) => number)
}

const highlight = '---\ntitle: Switch channels from the sidebar\n---\n\nPick another channel.\n'
const legacyTitle =
  'creator-analytics#268: a roomier sidebar footer, the fix for #301 and creator-analytics#268, after riverbed#42'
const stillstatsTitle =
  'stillstats#99 Revenue only view, after stillstats#123, my-stillstats#42 and riverbed#42'

interface PreReleaseFixture {
  repo: string
  since: string
}

interface TaggedFixture {
  repo: string
  beforeTag: string
  firstPr: string
  secondPr: string
  directCommit: string
  editedMerge: string
}

let preRelease: PreReleaseFixture
let tagged: TaggedFixture

// Two read-only fixture repos cover every range, PR, direct-commit and highlight case without
// spawning ~200 git processes per run; mergedSinceRelease only reads them.
beforeAll(async () => {
  const pre = await fixtureRepo()
  await pre.tag('extension-1.0.0')
  const since = await pre.mergePullRequest(1, 'creator-analytics-10-first', 'A')
  await pre.mergePullRequest(2, 'creator-analytics-11-second', 'B')
  preRelease = { repo: pre.repo, since }

  const main = await fixtureRepo()
  const beforeTag = await main.mergePullRequest(
    1,
    'creator-analytics-10-first',
    'creator-analytics#10: First',
    { 'packages/releases/highlights/earlier.md': highlight },
  )
  await main.tag('2026.11.8')
  await main.mergePullRequest(2, 'creator-analytics-11-second', 'creator-analytics#11: Second')
  await main.tag('2026.11.9')
  // An older patch version tagged later on an earlier commit must lose to 2026.11.9.
  await main.tag('2026.11.8.1', beforeTag)
  // An app release tag on an unmerged branch must be ignored.
  await main.git('switch', '--quiet', '-c', 'side')
  await main.commit('A commit main never merged')
  await main.tag('2026.11.10')
  await main.git('switch', '--quiet', 'main')
  // Non-app tags after the release tag must be ignored.
  await main.tag('extension-1.0.0')
  await main.tag('latest')

  const firstPr = await main.mergePullRequest(
    538,
    'creator-analytics-267-channel-audience-screen',
    legacyTitle,
    {
      'packages/releases/highlights/earlier.md': `${highlight}A second line.\n`,
      'packages/releases/highlights/channel-picker.md': highlight,
      'packages/releases/highlights/audience-cards.md': highlight,
      'packages/releases/highlights/removed-later.md': highlight,
      'packages/releases/notes/2026.11.10.md': highlight,
      'packages/releases/highlights/README.txt': 'Not a highlight\n',
      'packages/releases/highlights/drafts/channel-picker.md': highlight,
      'apps/web/highlights/channel-picker.md': highlight,
    },
  )
  const secondPr = await main.mergePullRequest(
    116,
    'stillstats-99-revenue-only-view',
    stillstatsTitle,
    { 'packages/releases/highlights/removed-later.md': null },
  )
  const directCommit = await main.commit(
    'creator-analytics#256 Record when Stillstats shows a fresh number',
  )
  await main.git('switch', '--quiet', '-c', 'creator-analytics-4-studio-extension')
  await main.commit('Work for the Studio extension')
  await main.git('switch', '--quiet', 'main')
  await main.git(
    'merge',
    '--quiet',
    '--no-ff',
    '-m',
    'creator-analytics#4: Studio extension (#249)',
    'creator-analytics-4-studio-extension',
  )
  const editedMerge = await main.git('rev-parse', 'HEAD')

  tagged = {
    repo: main.repo,
    beforeTag,
    firstPr,
    secondPr,
    directCommit,
    editedMerge,
  }
})

describe('the range of a release', () => {
  test('starts at the newest merged app release tag, ignoring extension, non-version, older-patch and unmerged tags', async () => {
    const result = await mergedSinceRelease({ repo: tagged.repo })

    expect(result.base).toEqual({ tag: '2026.11.9' })
    expect(numbersOf(result)).toEqual([538, 116])
  })

  test('ends where it is told to end', async () => {
    const result = await mergedSinceRelease({ repo: tagged.repo, to: tagged.firstPr })

    expect(result.base).toEqual({ tag: '2026.11.9' })
    expect(numbersOf(result)).toEqual([538])
  })

  test('falls back to a given commit when no app release tag exists', async () => {
    const result = await mergedSinceRelease({ repo: preRelease.repo, since: preRelease.since })

    expect(result.base).toEqual({ commit: preRelease.since })
    expect(numbersOf(result)).toEqual([2])
  })

  test('starts at the app release tag even when a commit is given', async () => {
    const result = await mergedSinceRelease({ repo: tagged.repo, since: tagged.beforeTag })

    expect(result.base).toEqual({ tag: '2026.11.9' })
    expect(numbersOf(result)).toEqual([538, 116])
  })

  test('with no app release tag and no given commit, refuses and asks for --since', async () => {
    await expect(mergedSinceRelease({ repo: preRelease.repo })).rejects.toThrow(/--since/)
  })
})

describe('the pull requests in a release', () => {
  test('each gives its number, title, branch and the issues its creator-analytics or stillstats branch and title name, ignoring other repos', async () => {
    const result = await mergedSinceRelease({ repo: tagged.repo })

    expect(result.pullRequests).toEqual([
      {
        number: 538,
        title: legacyTitle,
        branch: 'creator-analytics-267-channel-audience-screen',
        issues: [267, 268, 301],
        commit: tagged.firstPr,
      },
      {
        number: 116,
        title: stillstatsTitle,
        branch: 'stillstats-99-revenue-only-view',
        issues: [99, 123],
        commit: tagged.secondPr,
      },
    ])
  })

  test('direct commits and edited merges on main are listed apart, while commits on PR branches are not', async () => {
    const result = await mergedSinceRelease({ repo: tagged.repo })

    expect(result.commits).toEqual([
      {
        commit: tagged.directCommit,
        subject: 'creator-analytics#256 Record when Stillstats shows a fresh number',
      },
      {
        commit: tagged.editedMerge,
        subject: 'creator-analytics#4: Studio extension (#249)',
      },
    ])
  })
})

describe('the highlights a release adds', () => {
  test('lists highlights added inside the range, leaving out earlier, added-then-removed, nested and non-highlight files', async () => {
    const result = await mergedSinceRelease({ repo: tagged.repo })

    expect(result.highlights).toEqual(['audience-cards', 'channel-picker'])
  })
})
