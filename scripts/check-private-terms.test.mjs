import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { compileTerms, parseCliArgs, runCheck, scanText } from './check-private-terms.mjs'

// check-private-terms.mjs against a scratch git repository and a scratch terms file. The terms here are made up:
// the real list stays outside the repository, since it names what it guards (.claude/rules/public-repository.md).
const SCRIPT = fileURLToPath(new URL('./check-private-terms.mjs', import.meta.url))
const WORKFLOW = fileURLToPath(
  new URL('../.github/workflows/public-repository.yml', import.meta.url),
)
const TERMS = ['# a comment', '', 'Example Fellowship', 'word:EXF', 'retired-host-01'].join('\n')
// The values the list-free checks refuse are built here at runtime, so this file passes the tree check itself.
const homeFolder = ['', 'Users', 'jordan'].join('/')
const tailnetAddress = [100, 64, 0, 7].join('.')
// Made up, in the range a tailnet uses.
const tailnetIPv6 = ['fd7a', '115c', 'a1e0', '', '4a'].join(':')
const teamLabel = 'harbor-crew'
const teamDomain = `${teamLabel}.cloudflareaccess.com`

let dir
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true })
})

const cleanGitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
}

function git(...args) {
  const result = spawnSync('git', ['-c', 'commit.gpgSign=false', ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: cleanGitEnv,
  })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`)
  return result.stdout.trim()
}

async function scratch(email = 'maintainer@users.noreply.github.com') {
  dir = await mkdtemp(join(tmpdir(), 'private-terms-'))
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Maintainer')
  git('config', 'user.email', email)
  await writeFile(join(dir, 'terms.txt'), TERMS)
  await writeFile(join(dir, 'README.md'), 'A creator analytics app.\n')
  git('add', 'README.md')
  git('commit', '-q', '-m', 'First commit')
  return git('rev-parse', 'HEAD')
}

async function commit(file, text, message = 'A change') {
  await writeFile(join(dir, file), text)
  git('add', file)
  git('commit', '-q', '-m', message)
  return git('rev-parse', 'HEAD')
}

// Merges a side branch into main with `resolved` in place of both sides' `file`. A resolution that differs from both
// parents makes `git show` print a combined diff: one prefix column per parent, and each parent's lost lines in it.
async function merge(file, ours, theirs, resolved) {
  git('checkout', '-q', '-b', 'side')
  await commit(file, theirs)
  git('checkout', '-q', 'main')
  await commit(file, ours)
  spawnSync('git', ['merge', '-q', '--no-commit', '--no-ff', 'side'], { cwd: dir })
  await writeFile(join(dir, file), resolved)
  git('add', file)
  git('commit', '-q', '--no-edit')
  git('branch', '-q', '-D', 'side')
  return git('rev-parse', 'HEAD')
}

function check(args, { terms = join(dir, 'terms.txt'), input } = {}) {
  const result = runCheck({
    argv: args,
    cwd: dir,
    stdin: input,
    env: { ...cleanGitEnv, PRIVATE_TERMS_FILE: terms },
  })
  return { status: result.status, stderr: result.stderr.join('\n') }
}

function checkCli(args, { terms = join(dir, 'terms.txt'), input, timeout } = {}) {
  return spawnSync('node', [SCRIPT, ...args], {
    cwd: dir,
    encoding: 'utf8',
    input,
    timeout,
    env: { ...cleanGitEnv, PRIVATE_TERMS_FILE: terms },
  })
}

describe('pnpm check:private', () => {
  it('passes a tree and a range that hold no private term', async () => {
    const first = await scratch()
    await commit('notes.md', 'The weekly report, with an EXFIL line that is no whole word.\n')
    expect(check([]).status).toBe(0)
    expect(check(['--range', `${first}..HEAD`]).status).toBe(0)
  })

  it('fails a tracked file that holds a term, in any letter case, and names the file and the line', async () => {
    await scratch()
    await commit('notes.md', 'one\nViews at example fellowship.\n')
    const result = check([])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('notes.md:2')
  })

  it('reads a tracked file whose name is not ASCII', async () => {
    await scratch()
    await commit('café.md', 'clean\n')
    expect(check([]).status).toBe(0)
    await commit('café.md', 'clean\nExample Fellowship\n')
    const result = check([])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('café.md:2 holds the term on line 3')
  })

  it('matches a word: term as a whole word only', async () => {
    await scratch()
    await commit('notes.md', 'Ready for the EXF channel.\n')
    const result = check([])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('notes.md:1 holds the term on line 4')
  })

  it('reads a word: line with a space after the colon as the same whole-word term', async () => {
    const first = await scratch()
    await writeFile(join(dir, 'terms.txt'), 'word: EXF')
    await commit('notes.md', 'Ready for the EXF channel.\n', 'Ready for the EXF channel')
    const tree = check([])
    expect(tree.status).toBe(1)
    expect(tree.stderr).toContain('notes.md:1 holds the term on line 1 ')
    const range = check(['--range', `${first}..HEAD`])
    expect(range.status).toBe(1)
    expect(range.stderr).toContain("'s message holds the term on line 1 ")
    expect(range.stderr).toContain(', notes.md holds the term on line 1 ')
    expect(check(['--stdin'], { input: 'Ready for the EXF channel.' }).status).toBe(1)
    expect(check(['--stdin'], { input: 'Ready for the EXFIL channel.' }).status).toBe(0)
  })

  it.for([{ line: 'word:' }, { line: 'word:   ' }, { line: 'word: \u00a0\t' }])(
    'refuses a list line $line with no term after the colon, with exit 2 and the line number, and checks nothing',
    async ({ line }) => {
      const first = await scratch()
      await writeFile(join(dir, 'terms.txt'), `${TERMS}\n${line}`)
      await commit('notes.md', `Example Fellowship at ${homeFolder}/x\n`)
      for (const result of [
        check([]),
        check(['--range', `${first}..HEAD`]),
        check(['--stdin'], { input: 'Example Fellowship' }),
      ]) {
        expect(result.status).toBe(2)
        expect(result.stderr).toMatch(
          /^check:private: line 6 of .* has "word:" with no term after it$/,
        )
      }
    },
  )

  // A term of more than one word, written the ways a hard wrap, an editor or a paste can part its words. `line` is the
  // line the term starts on, which the tree finding names; `term` is its line in the terms file.
  const SPLIT = [
    { file: 'break.md', text: 'one\nViews at Example\nFellowship tonight.\n', line: 2, term: 3 },
    { file: 'spaces.md', text: 'At Example  Fellowship.\n', line: 1, term: 3 },
    { file: 'tab.md', text: 'At Example\tFellowship.\n', line: 1, term: 3 },
    { file: 'nbsp.md', text: 'At Example\u00a0Fellowship.\n', line: 1, term: 3 },
    { file: 'trailing.md', text: 'At Example \nFellowship.\n', line: 1, term: 3 },
    { file: 'crlf.md', text: 'one\r\ntwo\r\nAt Example\r\nFellowship.\r\n', line: 3, term: 3 },
    { file: 'quote.md', text: '> At Example\n> Fellowship.\n', line: 1, term: 3 },
    { file: 'nested.md', text: '> > - At Example\n> >   Fellowship.\n', line: 1, term: 3 },
    { file: 'list.md', text: '* At Example\n* Fellowship.\n', line: 1, term: 3 },
    { file: 'numbered.md', text: '1. At Example\n2) Fellowship.\n', line: 1, term: 3 },
    { file: 'comment.ts', text: 'const a = 1\n// At Example\n// Fellowship.\n', line: 2, term: 3 },
    { file: 'block.ts', text: '/**\n * At Example\n * Fellowship.\n */\n', line: 2, term: 3 },
    { file: 'shell.sh', text: '# At Example\n## Fellowship.\n', line: 1, term: 3 },
    { file: 'hyphen.md', text: 'On retired-\nhost-01.\n', line: 1, term: 5 },
    { file: 'three.md', text: 'x\nOn retired-\nhost-\n01.\n', line: 2, term: 5 },
    { file: 'words.md', text: 'x\nWith Alder\nBirch\n  Cedar.\n', line: 2, term: 6 },
  ]

  it('finds a term of more than one word parted by a line break or other white space, in the tree, a range and a message', async () => {
    const first = await scratch()
    await writeFile(join(dir, 'terms.txt'), `${TERMS}\nAlder Birch Cedar`)
    for (const { file, text } of SPLIT) await writeFile(join(dir, file), text)
    git('add', ...SPLIT.map(({ file }) => file))
    // Each of the three terms is in the message once, split.
    const message = ['break.md', 'three.md', 'words.md']
      .map((name) => SPLIT.find(({ file }) => file === name)?.text)
      .join('\n')
    const sha = (
      await commit('README.md', 'A creator analytics app, wrapped.\n', `A change\n\n${message}`)
    ).slice(0, 7)

    const tree = check([])
    expect(tree.status).toBe(1)
    for (const { file, line, term } of SPLIT)
      expect(tree.stderr).toContain(
        `check:private: ${file}:${line} holds the term on line ${term} `,
      )

    const range = check(['--range', `${first}..HEAD`])
    expect(range.status).toBe(1)
    for (const term of [3, 5, 6])
      expect(range.stderr).toContain(`commit ${sha}'s message holds the term on line ${term} `)
    for (const { file, term } of SPLIT)
      expect(range.stderr).toContain(`commit ${sha}, ${file} holds the term on line ${term} `)
  })

  it('finds a term of more than one word parted by a line break or other white space on stdin', async () => {
    await scratch()
    await writeFile(join(dir, 'terms.txt'), `${TERMS}\nAlder Birch Cedar`)
    for (const { text, term } of SPLIT) {
      const stdin = check(['--stdin'], { input: text })
      expect(stdin.status).toBe(1)
      expect(stdin.stderr).toContain(`stdin holds the term on line ${term} `)
    }
  })

  it('names a split term by the line it starts on, in line order with what the checks that need no list find', async () => {
    const first = await scratch()
    const sha = (
      await commit(
        'mixed.md',
        `one\n${homeFolder}/x at Example\nFellowship at ${homeFolder}/y\nlast\n`,
      )
    ).slice(0, 7)
    const terms = join(dir, 'terms.txt')
    expect(check([]).stderr.split('\n')).toEqual([
      `check:private: mixed.md:2 holds the term on line 3 of ${terms}`,
      'check:private: mixed.md:2 holds a home folder path',
      'check:private: mixed.md:3 holds a home folder path',
    ])
    expect(check(['--range', `${first}..HEAD`]).stderr.split('\n')).toEqual([
      `check:private: commit ${sha}, mixed.md holds the term on line 3 of ${terms}`,
      `check:private: commit ${sha}, mixed.md holds a home folder path`,
      `check:private: commit ${sha}, mixed.md holds a home folder path`,
    ])
  })

  it('finds, in a range, a split term whose one part a commit adds beside parts it leaves unchanged, and only that one', async () => {
    await scratch()
    await writeFile(join(dir, 'terms.txt'), `${TERMS}\nAlder Birch Cedar`)
    await commit('notes.md', 'the\nFellowship meets.\n')
    await commit('words.md', 'With Alder\nBirch\nlater.\n')
    await commit('old.md', 'first\nAt Example\nFellowship.\nkeep\n')
    await commit('joined.md', 'At Example\nlater\nFellowship.\n')
    const before = git('rev-parse', 'HEAD')
    // old.md held its split term before the range, and loses lines only around it, so only notes.md and words.md, by
    // their new lines, and joined.md, by the line it loses, make one here.
    await writeFile(join(dir, 'old.md'), 'At Example\nFellowship.\nchanged\n')
    await writeFile(join(dir, 'words.md'), 'With Alder\nBirch\nCedar.\n')
    await writeFile(join(dir, 'joined.md'), 'At Example\nFellowship.\n')
    git('add', 'old.md', 'words.md', 'joined.md')
    const sha = (await commit('notes.md', 'Example\nFellowship meets.\n')).slice(0, 7)
    const result = check(['--range', `${before}..HEAD`])
    expect(result.status).toBe(1)
    expect(result.stderr.split('\n').sort()).toEqual([
      `check:private: commit ${sha}, joined.md holds the term on line 3 of ${join(dir, 'terms.txt')}`,
      `check:private: commit ${sha}, notes.md holds the term on line 3 of ${join(dir, 'terms.txt')}`,
      `check:private: commit ${sha}, words.md holds the term on line 6 of ${join(dir, 'terms.txt')}`,
    ])
  })

  it('finds, in a range, a term that starts inside an unchanged copy of itself and ends on an added line', async () => {
    await scratch()
    await writeFile(join(dir, 'terms.txt'), `${TERMS}\nAlder Birch Cedar\nEcho Echo`)
    await commit('echo.md', 'Echo\nEcho\nx\n')
    const before = git('rev-parse', 'HEAD')
    const sha = (await commit('echo.md', 'Echo\nEcho\nEcho\n')).slice(0, 7)
    const result = check(['--range', `${before}..HEAD`])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`commit ${sha}, echo.md holds the term on line 7 `)
  })

  it("finds a split term that a merge's own resolution joins by dropping the line between its parts, and not one a parent already joined", async () => {
    await scratch()
    await commit('kept.md', 'At Example\nFellowship.\nbase\n')
    // notes.md: each parent parts the term with a line of its own, and the resolution drops both. kept.md: main holds
    // the term joined, the side branch parts it, and the resolution keeps main's lines and changes another one.
    git('checkout', '-q', '-b', 'side')
    await writeFile(join(dir, 'kept.md'), 'At Example\nside\nFellowship.\ns\n')
    git('add', 'kept.md')
    await commit('notes.md', 'a\nAt Example\nside\nFellowship.\n')
    git('checkout', '-q', 'main')
    await writeFile(join(dir, 'kept.md'), 'At Example\nFellowship.\nm\n')
    git('add', 'kept.md')
    await commit('notes.md', 'a\nAt Example\nmain\nFellowship.\n')
    spawnSync('git', ['merge', '-q', '--no-commit', '--no-ff', 'side'], { cwd: dir })
    await writeFile(join(dir, 'kept.md'), 'At Example\nFellowship.\nr\n')
    await writeFile(join(dir, 'notes.md'), 'a\nAt Example\nFellowship.\n')
    git('add', 'kept.md', 'notes.md')
    git('commit', '-q', '--no-edit')
    const merge = git('rev-parse', '--short=7', 'HEAD')
    const result = check(['--range', 'HEAD^!'])
    expect(result.status).toBe(1)
    expect(result.stderr.split('\n')).toEqual([
      `check:private: commit ${merge}, notes.md holds the term on line 3 of ${join(dir, 'terms.txt')}`,
    ])
  })

  it('lets only a hyphen inside a word end a line, so a hyphen at the edge of a word takes in no line break', async () => {
    const first = await scratch()
    await writeFile(
      join(dir, 'terms.txt'),
      `${TERMS}\nacme-\nword:beta-\nfoo - bar\nfoo- bar\n-gamma`,
    )
    await commit('a.md', 'prefix acme-\nprefix beta-\n')
    await commit('c.md', 'prefix acme-\nmiddle\n  indented\n')
    const before = git('rev-parse', 'HEAD')
    await writeFile(join(dir, 'c.md'), 'prefix acme-\n  indented\n')
    git('add', 'c.md')
    await commit('a.md', 'prefix acme-\nprefix beta-\n  indented clean line\n')
    expect(check(['--range', `${before}..HEAD`])).toEqual({ status: 0, stderr: '' })
    expect(check(['--range', `${first}..HEAD`]).status).toBe(1)

    for (const input of ['foo -\nbar', 'foo-\nbar', 'foo\n- bar'])
      expect(check(['--stdin'], { input }).status).toBe(1)
    for (const input of ['foo -\n\nbar', 'foo-\n\nbar', '-\ngamma'])
      expect(check(['--stdin'], { input })).toEqual({ status: 0, stderr: '' })
  })

  it('reads a long run of spaces after a line break in linear time, for a term with a hyphen at the edge of a word', async () => {
    await scratch()
    await writeFile(join(dir, 'terms.txt'), `${TERMS}\nfoo - bar\nfoo- bar`)
    const result = checkCli(['--stdin'], {
      input: `foo -\n${' '.repeat(300_000)}x`,
      timeout: 4_000,
    })
    expect(result.signal).toBeNull()
    expect(result.status).toBe(0)
  })

  it('fails a range in which one commit adds a term and a later one removes it, since the history is public too', async () => {
    const first = await scratch()
    await commit('notes.md', 'retired-host-01.local\n')
    await commit('notes.md', 'the production box\n')
    expect(check([]).status).toBe(0)
    const result = check(['--range', `${first}..HEAD`])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('notes.md')
  })

  it('reads an added line that starts with "++ " as a line, not as a file header', async () => {
    const first = await scratch()
    await commit('notes.md', '++ Example Fellowship\nthe EXF channel\n')
    const result = check(['--range', `${first}..HEAD`])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(', notes.md holds the term on line 3')
    expect(result.stderr).toContain(', notes.md holds the term on line 4')
  })

  it('fails a tracked file whose name holds a term, a binary one too', async () => {
    await scratch()
    await commit('retired-host-01.png', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]))
    const result = check([])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('path retired-host-01.png holds the term on line 5')
  })

  it('fails a range that adds a file, or renames one, to a name that holds a term', async () => {
    const first = await scratch()
    await commit('Example Fellowship.md', 'clean body\n')
    const added = check(['--range', `${first}..HEAD`])
    expect(added.status).toBe(1)
    expect(added.stderr).toContain(', path Example Fellowship.md holds the term on line 3')

    const before = git('rev-parse', 'HEAD')
    git('mv', 'README.md', 'retired-host-01.md')
    git('commit', '-q', '-m', 'Rename')
    const renamed = check(['--range', `${before}..HEAD`])
    expect(renamed.status).toBe(1)
    expect(renamed.stderr).toContain(', path retired-host-01.md holds the term on line 5')
  })

  it('passes a range that deletes a file whose name holds a term', async () => {
    await scratch()
    await commit('retired-host-01.md', 'clean\n')
    const before = git('rev-parse', 'HEAD')
    git('rm', '-q', 'retired-host-01.md')
    git('commit', '-q', '-m', 'Remove the old note')
    expect(check(['--range', `${before}..HEAD`]).status).toBe(0)
  })

  it('reads the lines of a root commit even where git is set not to show one', async () => {
    const root = await scratch()
    await writeFile(join(dir, 'terms.txt'), `${TERMS}\ncreator analytics app`)
    const result = spawnSync('node', [SCRIPT, '--range', root], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        PRIVATE_TERMS_FILE: join(dir, 'terms.txt'),
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'log.showRoot',
        GIT_CONFIG_VALUE_0: 'false',
      },
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(', README.md holds the term on line 6')
  })

  it('fails a range whose commit message holds a term', async () => {
    const first = await scratch()
    await commit('notes.md', 'clean\n', 'Charts for Example Fellowship')
    const result = check(['--range', `${first}..HEAD`])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("'s message holds the term on line 3")
  })

  it('fails a range with a commit whose author or committer address holds a term', async () => {
    const first = await scratch()
    git('config', 'user.email', 'me@retired-host-01.example')
    await commit('notes.md', 'clean\n')
    const author = check(['--range', `${first}..HEAD`])
    expect(author.status).toBe(1)
    expect(author.stderr).toContain("'s author and committer holds the term on line 5")

    git('config', 'user.email', 'maintainer@users.noreply.github.com')
    const before = git('rev-parse', 'HEAD')
    const committed = spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'Clean'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GIT_COMMITTER_EMAIL: 'ops@retired-host-01.example' },
    })
    expect(committed.status).toBe(0)
    const committer = check(['--range', `${before}..HEAD`])
    expect(committer.status).toBe(1)
    expect(committer.stderr).toContain("'s author and committer holds the term on line 5")
  })

  it('fails text on stdin that holds a term, for a pull request title and body', async () => {
    await scratch()
    const dirty = check(['--stdin'], { input: 'Fix the chart\n\nFor Example Fellowship.' })
    expect(dirty.status).toBe(1)
    expect(dirty.stderr).toContain('stdin holds the term on line 3')
    expect(check(['--stdin'], { input: 'Fix the chart' }).status).toBe(0)
  })

  it.for([
    { args: ['--', '--stdin'] },
    { args: ['--', '--range', 'HEAD~1..HEAD'] },
    { args: ['--rang', 'HEAD~1..HEAD'] },
    { args: ['--stdin', '--range', 'HEAD~1..HEAD'] },
    { args: ['--range', ''] },
    { args: ['--range=--stdin'] },
    { args: ['--range=--branches=nope'] },
    { args: ['--range', 'HEAD~1..HEAD', '--range', 'HEAD..HEAD'] },
    { args: ['--stdin', '--stdin'] },
    { args: ['--'] },
  ])('refuses malformed CLI flags $args before checking anything', ({ args }) => {
    const result = parseCliArgs(args)
    expect(result.ok).toBe(false)
    expect(result.error).toBeTruthy()
  })

  it('refuses an unknown git range or bad flag on the CLI with exit 2 and checks nothing, even with no terms file', async () => {
    await scratch()
    await commit('notes.md', 'clean\n')
    for (const args of [['--range', 'no-such-ref..HEAD'], ['--']]) {
      const result = checkCli(args, { terms: join(dir, 'no-such-terms.txt') })
      expect(result.status).toBe(2)
      expect(result.stderr).toMatch(/^check:private: /)
      expect(result.stderr).not.toContain('no private terms file')
    }
    expect(checkCli(['--stdin'], { input: 'Fix the chart' }).status).toBe(0)
    const dirtyCli = checkCli(['--stdin'], { input: 'For Example Fellowship.' })
    expect(dirtyCli.status).toBe(1)
    expect(dirtyCli.stderr).toContain('stdin holds the term on line 3')
  })

  it('reads --range=<range> as --range <range>', async () => {
    const first = await scratch()
    await commit('notes.md', 'retired-host-01\n')
    await commit('notes.md', 'clean\n')
    const result = check([`--range=${first}..HEAD`])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('notes.md holds the term on line 5')
  })

  it('skips with a note, exit 0, where no terms file exists, as in a contributor clone', async () => {
    await scratch()
    await commit('notes.md', 'Example Fellowship\n')
    const result = check([], { terms: join(dir, 'no-such-terms.txt') })
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('no private terms file')
  })

  it('still runs the checks that need no list where no terms file exists', async () => {
    await scratch()
    await commit('notes.md', `Open ${homeFolder}/notes.md\n`)
    const result = check([], { terms: join(dir, 'no-such-terms.txt') })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('no private terms file')
    expect(result.stderr).toContain('notes.md:1 holds a home folder path')
  })

  it('says only the list terms went unchecked where no terms file exists, since the other checks ran', async () => {
    await scratch()
    await commit('notes.md', 'clean\n')
    const result = check([], { terms: join(dir, 'no-such-terms.txt') })
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('so its terms were not checked')
    expect(result.stderr).not.toContain('nothing was checked')
  })

  // Each check's passing and failing cases share one test, so the test fails on a check that does not exist.
  describe('the checks that need no list', () => {
    it('passes ~/ and the made-up /Users/someone, and fails another home folder wherever it is, never printing it', async () => {
      const first = await scratch()
      await commit(
        'notes.md',
        'Save it to ~/Downloads/page.html.\nThe user /Users/someone, at /Users/someone/x.\nhttps://www.youtube.com/home/feed\n',
      )
      expect(check([]).status).toBe(0)
      expect(check(['--range', `${first}..HEAD`]).status).toBe(0)
      expect(check(['--stdin'], { input: 'Open /Users/someone/x and ~/x' }).status).toBe(0)

      const before = git('rev-parse', 'HEAD')
      await commit('notes.md', `clean\nOpen ${homeFolder}/x.txt\n`, `Read ${homeFolder}`)
      const tree = check([])
      expect(tree.status).toBe(1)
      expect(tree.stderr).toContain('notes.md:2 holds a home folder path')
      const range = check(['--range', `${before}..HEAD`])
      expect(range.status).toBe(1)
      expect(range.stderr).toContain(', notes.md holds a home folder path')
      expect(range.stderr).toContain("'s message holds a home folder path")
      const stdin = check(['--stdin'], {
        input: `Fix the chart\n\nSee ${homeFolder.replace('Users', 'home')}`,
      })
      expect(stdin.status).toBe(1)
      expect(stdin.stderr).toContain('stdin holds a home folder path')
      for (const result of [tree, range, stdin]) expect(result.stderr).not.toContain('jordan')
    })

    it('passes the made-up /Users/someone before a full stop, and still fails a user whose name only starts with someone', () => {
      const terms = compileTerms(TERMS)
      for (const input of [
        'Write /Users/someone.',
        'See /home/someone.',
        'See /Users/someone. Next sentence.',
      ])
        expect(scanText('stdin', input, { terms })).toEqual([])
      for (const name of ['Users/someone.else/x', 'home/someone-else'])
        expect(scanText('stdin', `Open /${name}`, { terms }).join('\n')).toContain(
          'stdin holds a home folder path',
        )
    })

    it.each([
      ['a Windows path', ['C:', 'Users', 'jordan', 'Downloads', 'watch.html'].join('\\')],
      ['a JSON-escaped Windows path', ['C:', 'Users', 'jordan', 'x'].join('\\\\')],
      ['a Windows path on another drive, in lowercase', ['d:', 'users', 'jordan'].join('\\')],
      ['a lowercase macOS path', ['', 'users', 'jordan', 'Downloads'].join('/')],
      ['a file URI with a host', ['file://localhost', 'Users', 'jordan', 'x'].join('/')],
      ['a Linux file URI with a host', ['file://localhost', 'home', 'jordan'].join('/')],
    ])('fails %s as a home folder path, never printing it', (_, path) => {
      const found = scanText('stdin', `Open ${path} to see it`, { terms: compileTerms(TERMS) })
      expect(found).toContain('stdin holds a home folder path')
      expect(found.join('\n')).not.toContain('jordan')
    })

    it('fails a home folder right after a string escape, never printing it, and passes the allowed forms there', () => {
      const paths = (user) => [
        `/Users/${user}/x`,
        `/home/${user}`,
        `file://localhost/Users/${user}/x`,
        ['C:', 'Users', user, 'x'].join('\\'),
        ['C:', 'Users', user, 'x'].join('\\\\'),
      ]
      // The second name starts with a letter that a Windows path's backslash makes look like an escape.
      for (const before of ['\\n', '\\t', '\\r\\n', '\\\\n', '\\x0a', '\\u000a', '\\u001b[32m']) {
        for (const path of [...paths('jordan'), ...paths('taylor')])
          expect([before, path, scanText('it', `up${before}${path}${before}`)]).toEqual([
            before,
            path,
            ['it holds a home folder path'],
          ])
        for (const path of [...paths('someone'), '~/x', 'https://example.com/home/feed'])
          expect([before, path, scanText('it', `up${before}${path}${before}`)]).toEqual([
            before,
            path,
            [],
          ])
      }
      // A one-letter account name after a Windows backslash is no escape.
      expect(scanText('it', ['C:', 'Users', 'n/x'].join('\\'))).toEqual([
        'it holds a home folder path',
      ])
    })

    it('fails a file whose name holds a home folder path, and does not print the name', async () => {
      const first = await scratch()
      const file = ['C:', 'Users', 'jordan.md'].join('\\')
      const sha = (await commit(file, 'At Example Fellowship.\n')).slice(0, 7)
      const [path, line] = check([]).stderr.split('\n')
      expect(path).toBe('check:private: path (home folder path) holds a home folder path')
      expect(line).toContain('check:private: (home folder path):1 holds the term on line 3')
      const range = check(['--range', `${first}..HEAD`]).stderr.split('\n')
      expect(range[0]).toBe(
        `check:private: commit ${sha}, path (home folder path) holds a home folder path`,
      )
      expect(range[1]).toContain(`commit ${sha}, (home folder path) holds the term on line 3`)
    })

    it('passes the made-up someone in Windows and lowercase paths and a URL path after a host, and fails another user in a file URI', async () => {
      const first = await scratch()
      const named = ['file://localhost', 'Users', 'jordan', 'page.html'].join('/')
      const text = [
        'Save it to C:\\Users\\someone\\Downloads, or C:\\\\Users\\\\someone\\\\x.',
        'The user /users/someone, or file://localhost/Users/someone/x.',
        'A folder, not a user: /Users/..., file://localhost/Users/... and /home/../x.',
        'The API at https://api.github.com/users/jordan.',
        `Open ${named} in the browser.`,
        '',
      ].join('\n')
      await commit('notes.md', text)
      const tree = check([])
      expect(tree.status).toBe(1)
      expect(tree.stderr.match(/holds a home folder path/g)).toHaveLength(1)
      expect(tree.stderr).toContain('notes.md:5 holds a home folder path')
      const range = check(['--range', `${first}..HEAD`])
      expect(range.stderr.match(/holds a home folder path/g)).toHaveLength(1)
      for (const result of [tree, range]) expect(result.stderr).not.toContain('jordan')
    })

    it('passes the documentation ranges, loopback, SVG path data and a user agent version, and fails another IPv4 address', async () => {
      const first = await scratch()
      await commit(
        'notes.md',
        [
          'Hosts 192.0.2.10, 198.51.100.7 and 203.0.113.255, in 192.0.2.0/24.',
          'The API on 127.0.0.1:3000 listens on 0.0.0.0.',
          '<path d="M1.41.58.55 0 10.20.30.40z"></path>',
          'Mozilla/5.0 Chrome/141.0.0.0 Safari/537.36',
          'Version 1.2.3.4.5 and 1.2.3, and 300.1.1.1.',
          'The preview on https://192.0.2.10.nip.io, and build v10.0.0.1.',
          'Versions v10.0.0.1.2, v1.10.0.0.1, V1.2.3.4, v1.10.0.0.1-beta and 10.0.0.1.2.',
          'Versions v11.2.3.4.5, V3.3.11.2.1 and 11.2.3.4.5.6, and RFC 5321, section 4.5.3.1.3.',
          'tcp4  0  0  127.0.0.1.52311  192.0.2.10.443  ESTABLISHED, and 11.2.3.4.65536.',
          'On worker-2.192.0.2.10, web.2.198.51.100.7, app_1.127.0.0.1, stage-2.192.0.2.10.1-a.nip.io and worker-2.192.0.2.10.443.',
          'The share \\\\v2.192.0.2.10\\sets, and "\\n2.192.0.2.10".',
          '',
        ].join('\n'),
      )
      expect(check([]).status).toBe(0)
      expect(check(['--range', `${first}..HEAD`]).status).toBe(0)
      expect(check(['--stdin'], { input: 'Point it at 198.51.100.7.' }).status).toBe(0)

      const before = git('rev-parse', 'HEAD')
      await commit(
        'hosts.md',
        `clean\nThe box is on ${tailnetAddress}.\n`,
        `Reach ${tailnetAddress}`,
      )
      const tree = check([])
      expect(tree.status).toBe(1)
      expect(tree.stderr).toContain(
        'hosts.md:2 holds an IP address outside the documentation ranges',
      )
      const range = check(['--range', `${before}..HEAD`])
      expect(range.status).toBe(1)
      expect(range.stderr).toContain(
        ', hosts.md holds an IP address outside the documentation ranges',
      )
      expect(range.stderr).toContain(
        "'s message holds an IP address outside the documentation ranges",
      )
      const stdin = check(['--stdin'], {
        input: `Fix the chart\n\nSee http://${tailnetAddress}:8080`,
      })
      expect(stdin.status).toBe(1)
      expect(stdin.stderr).toContain('stdin holds an IP address outside the documentation ranges')
      for (const result of [tree, range, stdin]) expect(result.stderr).not.toContain(tailnetAddress)
    })

    it('fails an IPv4 address right after a string escape, never printing it, and passes a documentation address there', () => {
      const finding = ['it holds an IP address outside the documentation ranges']
      const escapes = [
        '\\n',
        '\\t',
        '\\r',
        '\\a',
        '\\b',
        '\\e',
        '\\f',
        '\\v',
        '\\0',
        '\\x0a',
        '\\u000a',
      ]
      for (const before of [...escapes, '\\\\n', '\\r\\n']) {
        const text = `up${before}${tailnetAddress}${before}`
        expect([text, scanText('it', text)]).toEqual([text, finding])
        const sample = `up${before}192.0.2.10${before}`
        expect([sample, scanText('it', sample)]).toEqual([sample, []])
      }
      // A backslash of a path before an address that starts with 0: no escape, and the 0 is the address's own.
      expect(scanText('it', ['share\\0', '8', '8', '4'].join('.'))).toEqual(finding)
    })

    it('fails an IPv4 address with its port after a dot, as macOS netstat prints it, beside a name or an escape too', () => {
      const lowPort = [100, 127, 5, 6, 22].join('.')
      for (const text of [
        `tcp4  0  0  192.0.2.10.52311  ${tailnetAddress}.443  ESTABLISHED`,
        `IP ${tailnetAddress}.51234 > 192.0.2.10.8000: UDP, length 24`,
        `${tailnetAddress}.22`,
        `${tailnetAddress}.65535`,
        `worker-2.${tailnetAddress}.443`,
        `web.2.${tailnetAddress}`,
        `https://node1.${tailnetAddress}.443`,
        `up\\n${tailnetAddress}.22`,
        // The last four numbers of these read as loopback, and the first four are the address.
        lowPort,
        `web-${lowPort}`,
        `up\\n${lowPort}`,
        `section ${tailnetAddress}.443`,
        // A version of five numbers reads as an address and its port, unless a `v` stands in front.
        `version ${[11, 2, 3, 4, 5].join('.')}`,
      ])
        expect([text, scanText('it', text)]).toEqual([
          text,
          ['it holds an IP address outside the documentation ranges'],
        ])
    })

    it('fails an address in a percent-encoded URL, encoded twice too, or beside a colour code, and passes a sample address there', () => {
      const link = (host) =>
        `https://example.com/?next=${encodeURIComponent(`http://${host}:8080/`)}`
      const forms = [
        link,
        (host) => link(link(host)),
        (host) => `mailto:a@example.com?body=On%20${encodeURIComponent(host)}`,
        (host) => `?host=${host.replaceAll('.', '%2E').replaceAll(':', '%3a')}`,
        (host) => `?text=${encodeURIComponent(`up\\n${host}`)}`,
        // A quotation mark, a no-break space or a full-width colon, each more than one encoded byte.
        (host) => `https://example.com/search?q=${encodeURIComponent(`“${host}”`)}`,
        (host) => link(`example.com/?q=\u00a0${host}`),
        (host) => `?body=Host%EF%BC%9A${encodeURIComponent(host)}`,
        (host) => `"\\u001b[32m${host}\\u001b[0m"`,
        (host) => `"\\033[1;31m${host}"`,
      ]
      for (const form of forms) {
        for (const [host, holds] of [
          [tailnetAddress, 'it holds an IP address outside the documentation ranges'],
          [tailnetIPv6, 'it holds an IPv6 address outside 2001:db8::/32'],
          [`[${tailnetIPv6}]`, 'it holds an IPv6 address outside 2001:db8::/32'],
        ])
          expect([form(host), scanText('it', form(host))]).toEqual([form(host), [holds]])
        for (const host of ['192.0.2.10', '127.0.0.1', '2001:db8::7', '[::1]'])
          expect([form(host), scanText('it', form(host))]).toEqual([form(host), []])
      }
    })

    it('fails a file whose name holds an address, and names the file without the address', async () => {
      const first = await scratch()
      const holdsIPv4 = 'holds an IP address outside the documentation ranges'
      for (const [address, holds] of [
        [`${tailnetAddress}.443`, holdsIPv4],
        // A version mark where the name stands alone, and a host name after the folder's slash.
        [`v2.${tailnetAddress}`, holdsIPv4],
        // Names that git writes in quotes in a diff, with an escape for a byte that is not ASCII or a tab.
        [`サーバー${tailnetAddress}`, holdsIPv4],
        [`a\t2-${tailnetAddress}`, holdsIPv4],
        [encodeURIComponent(tailnetIPv6), 'holds an IPv6 address outside 2001:db8::/32'],
      ]) {
        const before = git('rev-parse', 'HEAD')
        await mkdir(join(dir, '機器'), { recursive: true })
        const file = `機器/${address}.md`
        const sha = (await commit(file, `On ${tailnetAddress}, at Example Fellowship.\n`)).slice(
          0,
          7,
        )
        expect(check([]).stderr.split('\n')).toEqual([
          `check:private: path 機器/(address) ${holds}`,
          expect.stringMatching(/^check:private: 機器\/\(address\):1 holds the term on line 3 /),
          `check:private: 機器/(address):1 ${holdsIPv4}`,
        ])
        expect(check(['--range', `${before}..HEAD`]).stderr.split('\n')).toEqual([
          `check:private: commit ${sha}, path 機器/(address) ${holds}`,
          expect.stringMatching(/, 機器\/\(address\) holds the term on line 3 /),
          `check:private: commit ${sha}, 機器/(address) ${holdsIPv4}`,
        ])
        git('rm', '-q', file)
        git('commit', '-q', '-m', 'Remove it')
      }
      expect(check(['--range', `${first}..HEAD`]).stderr).not.toContain(tailnetAddress)
    })

    it('passes 2001:db8::/32 and the IPv6 addresses that name no machine, and fails another IPv6 address in every mode, never printing it', async () => {
      const first = await scratch()
      await commit(
        'notes.md',
        [
          'Hosts 2001:db8::7, [2001:DB8:0:1::2]:443 and 2001:db8:1:2:3:4:5:6, in 2001:db8::/32.',
          'The API on http://[::1]:3000 listens on ::, and ::ffff:127.0.0.1 and fe80::1%lo0 are loopback, ::ffff a prefix.',
          'An SPF record holds ip6:2001:db8::7, and a string "web 2001:db8::7\\n2001:db8::8\\n".',
          'Bind 2001:db8:1:2:3:4:5:6:443. A workflow runs echo "::add-mask::$TOKEN" and ::add-path::.',
          'It masks ::add-mask::2001:db8::7 and warns ::notice line=1::2001:db8:1:2:3:4:5:6 or ::error line=1::$TEXT.',
          'li::before, a::after, std::fs, $1::uuid[] and now()::date, at 12:34:56.',
          'A key 0a:1b:2c:3d:4e:5f:60:71:82:93:a4:b5:c6:d7:e8:f9 and a MAC 00:00:5e:00:53:01.',
          '',
        ].join('\n'),
      )
      expect(check([])).toEqual({ status: 0, stderr: '' })
      expect(check(['--range', `${first}..HEAD`])).toEqual({ status: 0, stderr: '' })
      expect(check(['--stdin'], { input: 'Point it at 2001:db8::7.' }).status).toBe(0)

      const before = git('rev-parse', 'HEAD')
      await commit('hosts.md', `clean\nThe box is on ${tailnetIPv6}.\n`, `Reach ${tailnetIPv6}`)
      const holds = 'holds an IPv6 address outside 2001:db8::/32'
      const tree = check([])
      expect(tree.stderr).toContain(`hosts.md:2 ${holds}`)
      const range = check(['--range', `${before}..HEAD`])
      expect(range.stderr).toContain(`, hosts.md ${holds}`)
      expect(range.stderr).toContain(`'s message ${holds}`)
      const stdin = check(['--stdin'], { input: `Fix the chart\n\nSee http://[${tailnetIPv6}]:80` })
      expect(stdin.stderr).toContain(`stdin ${holds}`)
      for (const result of [tree, range, stdin]) {
        expect(result.status).toBe(1)
        expect(result.stderr).not.toContain(tailnetIPv6)
      }
    })

    it('fails an IPv6 address however it is written: in full, in capitals, with a prefix, a port, a key or a zone, or beside a word', () => {
      const full = ['fd7a', '115c', 'a1e0', '0', '0', '0', '0', '4a'].join(':')
      const shortest = ['fd12', '', '4a'].join(':')
      const mapped = ['', '', 'ffff', tailnetAddress].join(':')
      for (const text of [
        full,
        tailnetIPv6.toUpperCase(),
        `${tailnetIPv6}/128`,
        `[${full}]:443`,
        `${full}:443`,
        `${tailnetIPv6}:https`,
        `ip6:${tailnetIPv6}`,
        `ip6:${full}`,
        `addr:${tailnetIPv6},`,
        `${tailnetIPv6}%en0`,
        `box_${tailnetIPv6}_old`,
        `up\\n${full}`,
        `up\\t${full}\\n`,
        `up\\u000a${full}`,
        `\\b${full}\\b`,
        `up\\n${shortest}`,
        `${shortest}-old`,
        `x${full}`,
        `x${full}:443`,
        `${full}th`,
        `echo "::add-mask::${tailnetIPv6}"`,
        `::add-mask::${full}`,
        `::error::${shortest}`,
        ['', 'notice line=1', tailnetIPv6].join('::'),
        `${tailnetIPv6}::gateway`,
        `${tailnetIPv6}th`,
        `on ${tailnetIPv6}: down`,
        ['fd7a', '115c', 'a1e0', '', 'prod'].join(':'),
        ['2001', 'db80', '', '1'].join(':'),
        ['2001', '', 'db8'].join(':'),
        ['fe80', '', '1c2d'].join(':'),
        mapped,
      ])
        expect([text, scanText('it', text).some((each) => each.includes('IPv6'))]).toEqual([
          text,
          true,
        ])
    })

    it('reads a long run of hex digits and colons in linear time, and still fails an address after it', () => {
      for (const run of ['a:'.repeat(200_000), ':'.repeat(400_000), `${'a'.repeat(400_000)}::x`])
        expect(scanText('it', `${run} ${tailnetIPv6}`)).toEqual([
          'it holds an IPv6 address outside 2001:db8::/32',
        ])
    })

    it('passes SVG path data that Biome wraps onto its own line, and still fails an address in the d of another element', async () => {
      const first = await scratch()
      // The shape of apps/web/src/StillstatsMark.tsx: `<path` on one line, its data lines below.
      const icon =
        '<svg>\n  <path\n    transform="scale(1 -1)"\n    d="M1.41.58.55.12 0"\n  />\n</svg>\n'
      await commit('icon.svg', icon)
      expect(check([]).stderr).not.toContain('icon.svg')
      expect(check([]).status).toBe(0)
      expect(check(['--range', `${first}..HEAD`]).status).toBe(0)
      expect(check(['--stdin'], { input: icon }).status).toBe(0)

      const before = git('rev-parse', 'HEAD')
      const shape = await commit(
        'shape.svg',
        `<svg>\n  <rect\n    d="M ${tailnetAddress}"\n  />\n</svg>\n`,
      )
      const tree = check([])
      expect(tree.status).toBe(1)
      expect(tree.stderr).toContain(
        'shape.svg:3 holds an IP address outside the documentation ranges',
      )
      expect(tree.stderr).not.toContain('icon.svg')
      const range = check(['--range', `${before}..HEAD`])
      expect(range.status).toBe(1)
      expect(range.stderr).toContain(
        `commit ${shape.slice(0, 7)}, shape.svg holds an IP address outside the documentation ranges`,
      )
      for (const result of [tree, range]) expect(result.stderr).not.toContain(tailnetAddress)
    })

    it('passes a commit that changes only the data of a wrapped SVG path, and reads only the lines a commit adds', async () => {
      await scratch()
      const icon = (data, transform = 'scale(1 -1)') =>
        `<svg>\n  <path\n    transform="${transform}"\n    d="${data}"\n  />\n</svg>\n`
      await commit('icon.svg', icon('M0 0z'))
      await commit('hosts.md', `The box was on ${tailnetAddress}.\n`)
      // Only the d line changes: `<path` and the transform line stay as they were.
      const before = git('rev-parse', 'HEAD')
      await commit('icon.svg', icon(['M1', '41', '58', '55.12 0'].join('.')))
      // `<path` and d change, with the unchanged transform line between them.
      await commit(
        'icon.svg',
        icon(['M1', '41', '58', '55.13 0'].join('.')).replace('<path', '<path class="mark"'),
      )
      await commit('hosts.md', `The box was on ${tailnetAddress}.\nIt moved.\n`)
      const range = check(['--range', `${before}..HEAD`])
      expect(range.stderr).toBe('')
      expect(range.status).toBe(0)
    })

    it('passes a merge that resolves a conflict in the data of a wrapped SVG path', async () => {
      await scratch()
      const icon = (data, indent = '    ') =>
        `<svg>\n  <path\n${indent}transform="scale(1 -1)"\n${indent}d="${data}"\n  />\n</svg>\n`
      const dotted = ['M1', '41', '58', '55.12 0'].join('.')
      await commit('icon.svg', icon('M0 0z'))
      await commit('flat.svg', icon('M0 0z', ''))
      const before = git('rev-parse', 'HEAD')
      await merge('icon.svg', icon('M2 2z'), icon('M3 3z'), icon(dotted))
      await merge('flat.svg', icon('M2 2z', ''), icon('M3 3z', ''), icon(dotted, ''))
      const range = check(['--range', `${before}..HEAD`])
      expect(range.stderr).toBe('')
      expect(range.status).toBe(0)
    })

    it("fails a merge that drops one parent's <path line above an address in another element's d", async () => {
      await scratch()
      const shape = (data, path = '') => `<svg>\n  <rect\n${path}  d="${data}"\n  />\n</svg>\n`
      await commit('shape.svg', shape('M0 0z'))
      const before = git('rev-parse', 'HEAD')
      const merged = await merge(
        'shape.svg',
        shape('M2 2z'),
        shape('M2 2z', '  <path\n'),
        shape(`M ${tailnetAddress}`),
      )
      const range = check(['--range', `${before}..HEAD`])
      expect(range.status).toBe(1)
      expect(range.stderr).toContain(
        `commit ${merged.slice(0, 7)}, shape.svg holds an IP address outside the documentation ranges`,
      )
      expect(range.stderr).not.toContain(tailnetAddress)
    })

    it('fails a merge that keeps a line its parent outside the range removed, whichever parent that is', async () => {
      const kept = `old ${tailnetAddress}\nline2-kept\nline2-scrubbed\n`
      for (const [ours, theirs, outside] of [
        [`old ${tailnetAddress}\nline2-kept\n`, 'scrubbed\nline2-scrubbed\n', '^2'],
        ['scrubbed\nline2-scrubbed\n', `old ${tailnetAddress}\nline2-kept\n`, '^1'],
      ]) {
        await scratch()
        await commit('notes.md', `old ${tailnetAddress}\nline2\n`)
        const merged = await merge('notes.md', ours, theirs, kept)
        const range = check(['--range', `${merged}${outside}..${merged}`])
        expect(range.status).toBe(1)
        expect(range.stderr).toContain(
          `commit ${merged.slice(0, 7)}, notes.md holds an IP address outside the documentation ranges`,
        )
        expect(range.stderr).not.toContain(tailnetAddress)
        await rm(dir, { recursive: true, force: true })
      }
    })

    it("fails a merge that keeps, through one parent's whole file, a line its parent outside the range removed, whichever parent that is", async () => {
      const kept = `old ${tailnetAddress}\nline2-kept\n`
      const scrubbed = 'scrubbed\nline2-scrubbed\n'
      for (const [ours, theirs, outside] of [
        [kept, scrubbed, '^2'],
        [scrubbed, kept, '^1'],
      ]) {
        await scratch()
        await commit('notes.md', `old ${tailnetAddress}\nline2\n`)
        const merged = await merge('notes.md', ours, theirs, kept)
        await commit('notes.md', 'scrubbed\nline2-kept\n')
        expect(check([]).status).toBe(0)
        const range = check(['--range', `${merged}${outside}..HEAD`])
        expect(range.status).toBe(1)
        expect(range.stderr).toContain(
          `commit ${merged.slice(0, 7)}, notes.md holds an IP address outside the documentation ranges`,
        )
        expect(range.stderr).not.toContain(tailnetAddress)
        await rm(dir, { recursive: true, force: true })
      }
    })

    it('fails a merge that keeps a line both of its parents outside the range removed, and passes one that keeps a line either still holds', async () => {
      const kept = `old ${tailnetAddress}\n`
      for (const [second, status] of [
        ['scrubbed another way\n', 1],
        [`${kept}more\n`, 0],
      ]) {
        await scratch()
        const base = await commit('notes.md', kept)
        const first = await commit('notes.md', 'scrubbed\n')
        git('checkout', '-q', '-b', 'other', base)
        const other = await commit('notes.md', second)
        git('checkout', '-q', '-b', 'branch', base)
        const own = await commit('own.md', 'clean\n')
        const mergeOf = (tree, ...parents) =>
          git(
            'commit-tree',
            `${tree}^{tree}`,
            ...parents.flatMap((each) => ['-p', each]),
            '-m',
            'M',
          )
        const start = mergeOf(first, first, other)
        const merged = mergeOf(own, own, first, other)
        const range = check(['--range', `${start}..${merged}`])
        expect(range.status).toBe(status)
        await rm(dir, { recursive: true, force: true })
      }
    })

    it('fails a merge that keeps a file whose name its parent outside the range removed', async () => {
      await scratch()
      const base = await commit(`${tailnetAddress}.md`, 'clean\n')
      git('checkout', '-q', '-b', 'side')
      git('rm', '-q', `${tailnetAddress}.md`)
      git('commit', '-q', '-m', 'Remove it')
      git('checkout', '-q', 'main')
      const own = await commit('own.md', 'clean\n')
      const merged = git('commit-tree', `${own}^{tree}`, '-p', own, '-p', 'side', '-m', 'M')
      expect(check(['--range', `${base}..${own}`]).status).toBe(0)
      expect(check(['--range', `side..${merged}`]).status).toBe(1)
    })

    it('reads the list terms and home folders in wrapped SVG path data and beside it, which only the IPv4 check skips', async () => {
      const first = await scratch()
      // A term made only of path commands, which the mask would take in as data.
      await writeFile(join(dir, 'svg-terms.txt'), 'Cave\n')
      const terms = join(dir, 'svg-terms.txt')
      const named = await commit(
        'icon.svg',
        `<svg>\n  <path\n    d="M1.41.58.55.12 0" data-src="${homeFolder}/icon.svg"\n  />\n  <path\n    d="M1.41.58.55.12 Cave 0"\n  />\n</svg>\n`,
      )
      const tree = check([], { terms })
      expect(tree.status).toBe(1)
      expect(tree.stderr).toContain('icon.svg:3 holds a home folder path')
      expect(tree.stderr).toContain('icon.svg:6 holds the term on line 1')
      const range = check(['--range', `${first}..HEAD`], { terms })
      expect(range.status).toBe(1)
      expect(range.stderr).toContain(
        `commit ${named.slice(0, 7)}, icon.svg holds a home folder path`,
      )
      expect(range.stderr).toContain(
        `commit ${named.slice(0, 7)}, icon.svg holds the term on line 1`,
      )
      for (const result of [tree, range]) {
        expect(result.stderr).not.toContain('IP address')
        expect(result.stderr).not.toContain('jordan')
      }
    })

    it('masks SVG path data in linear time over a long file with many d attributes', async () => {
      await scratch()
      const long = `${'<g d="M1 2" '.repeat(100_000)}\n${'x d="M1 2" '.repeat(100_000)}\n`
      await commit('long.svg', long)
      for (const result of [
        checkCli([], { timeout: 10_000 }),
        checkCli(['--stdin'], { input: long, timeout: 10_000 }),
      ]) {
        expect(result.signal).toBeNull()
        expect(result.status).toBe(0)
      }
    })

    it.each([
      `https://example.com/${tailnetAddress}`,
      `hosts/${tailnetAddress}`,
      `docs/${tailnetAddress}-notes.md`,
      `const d = "${tailnetAddress}"`,
      `let d = "ssh root@${tailnetAddress}"`,
      `<path d="ssh ${tailnetAddress}"></path>`,
      `<path d="M0 0 host ${tailnetAddress}"></path>`,
      `<path\n  d="M0 0 to ${tailnetAddress}"\n/>`,
      `https://${tailnetAddress}.nip.io/api`,
      `https://app.${tailnetAddress}.nip.io/api`,
      `host.${tailnetAddress}`,
      `http://${tailnetAddress}.sslip.io:3000`,
      `${tailnetAddress.split('.').reverse().join('.')}.in-addr.arpa`,
      `docs/${tailnetAddress}.md`,
      `${tailnetAddress}.log`,
      `The box is ${tailnetAddress}.Restart it.`,
      `host_${tailnetAddress}`,
      `${tailnetAddress}_prod`,
      `https://node1.${tailnetAddress}.nip.io/api`,
      `s3.${tailnetAddress}`,
      `web01.${tailnetAddress}`,
      `https://api-v2.${tailnetAddress}.nip.io`,
      `https://v2.${tailnetAddress}.nip.io`,
      `root@v2.${tailnetAddress}.nip.io`,
      `${tailnetAddress}.3s`,
      `https://${tailnetAddress}.1a.nip.io`,
      `https://worker-2.${tailnetAddress}.nip.io`,
      `ip-10-0-0-1.${tailnetAddress}.nip.io`,
      `db_1.${tailnetAddress}`,
      `nodé1.${tailnetAddress}`,
      `https://${tailnetAddress}.1-a.nip.io`,
      `${tailnetAddress}.3_s`,
      `${tailnetAddress}.3ñ`,
      `\\\\v2.${tailnetAddress}\\share`,
    ])(
      'fails an IPv4 address that looks like a version, SVG path data or part of a name: %s',
      (input) => {
        const found = scanText('stdin', input, { terms: compileTerms(TERMS) })
        expect(found).toContain('stdin holds an IP address outside the documentation ranges')
      },
    )

    it('passes example.cloudflareaccess.com in any case and a placeholder, and fails another team domain', async () => {
      const first = await scratch()
      await commit(
        'notes.md',
        'Issuer https://example.cloudflareaccess.com, or EXAMPLE.cloudflareaccess.com.\nYour <team>.cloudflareaccess.com, on cloudflareaccess.com.\n',
      )
      expect(check([]).status).toBe(0)
      expect(check(['--range', `${first}..HEAD`]).status).toBe(0)
      expect(check(['--stdin'], { input: 'Set it to example.cloudflareaccess.com' }).status).toBe(0)

      const before = git('rev-parse', 'HEAD')
      await commit(
        'deploy.md',
        `clean\nThe issuer is https://${teamDomain}.\n`,
        `Trust ${teamDomain.toUpperCase()}`,
      )
      const tree = check([])
      expect(tree.status).toBe(1)
      const holds = 'holds a Cloudflare Access team domain other than example.cloudflareaccess.com'
      expect(tree.stderr).toContain(`deploy.md:2 ${holds}`)
      const range = check(['--range', `${before}..HEAD`])
      expect(range.status).toBe(1)
      expect(range.stderr).toContain(`, deploy.md ${holds}`)
      expect(range.stderr).toContain(`'s message ${holds}`)
      const stdin = check(['--stdin'], { input: `Fix the login\n\nOn sub.${teamDomain}` })
      expect(stdin.status).toBe(1)
      expect(stdin.stderr).toContain(`stdin ${holds}`)
      for (const result of [tree, range, stdin]) expect(result.stderr).not.toMatch(/harbor/i)
    })

    it('reads a long run of letters, digits and dots in linear time, and still fails a team domain at its end', async () => {
      await scratch()
      const run = 'a'.repeat(300_000)
      const dotted = 'a.'.repeat(150_000)
      for (const input of [run, dotted, `${run} example.cloudflareaccess.com`]) {
        const result = checkCli(['--stdin'], { input, timeout: 10_000 })
        expect(result.signal).toBeNull()
        expect(result.status).toBe(0)
      }
      const trailing = checkCli(['--stdin'], { input: `${dotted} ${teamDomain}`, timeout: 10_000 })
      expect(trailing.signal).toBeNull()
      expect(trailing.status).toBe(1)
      expect(trailing.stderr).toContain(
        'stdin holds a Cloudflare Access team domain other than example.cloudflareaccess.com',
      )
    })

    it.each([
      `.${teamDomain}`,
      `*.${teamDomain}`,
      ['sub', 'example.cloudflareaccess.com'].join('.'),
      `${teamDomain}..example.cloudflareaccess.com`,
      `example.cloudflareaccess.com ${teamDomain}`,
    ])(
      'fails a team domain other than example.cloudflareaccess.com however it is joined: %s',
      (input) => {
        const found = scanText('stdin', input, { terms: compileTerms(TERMS) })
        expect(found).toContain(
          'stdin holds a Cloudflare Access team domain other than example.cloudflareaccess.com',
        )
      },
    )

    it('passes GitHub noreply author and committer addresses, and fails another address in a range', async () => {
      const first = await scratch()
      await commit('notes.md', 'one\n')
      git('config', 'user.email', '1234567+maintainer@users.noreply.github.com')
      await commit('notes.md', 'two\n')
      git('config', 'user.email', '49699333+dependabot[bot]@users.noreply.github.com')
      await commit('notes.md', 'three\n')
      const merged = spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'Merged on GitHub'], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, GIT_COMMITTER_EMAIL: 'noreply@github.com' },
      })
      expect(merged.status).toBe(0)
      expect(check(['--range', `${first}..HEAD`]).status).toBe(0)

      const before = git('rev-parse', 'HEAD')
      const authoredCommit = spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'Four'], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_EMAIL: ['jordan', 'example.com'].join('@'),
          GIT_COMMITTER_EMAIL: 'maintainer@users.noreply.github.com',
        },
      })
      expect(authoredCommit.status).toBe(0)
      const authored = git('rev-parse', 'HEAD')
      const author = check(['--range', `${before}..HEAD`])
      expect(author.status).toBe(1)
      expect(author.stderr).toContain(
        `commit ${authored.slice(0, 7)}'s author address is not a GitHub noreply address`,
      )
      expect(author.stderr).not.toContain('committer address')
      expect(author.stderr).not.toContain('jordan')

      git('config', 'user.email', 'maintainer@users.noreply.github.com')
      const after = authored
      const committed = spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'Clean'], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, GIT_COMMITTER_EMAIL: ['ops', 'example.com'].join('@') },
      })
      expect(committed.status).toBe(0)
      const committer = check(['--range', `${after}..HEAD`])
      expect(committer.status).toBe(1)
      expect(committer.stderr).toContain("'s committer address is not a GitHub noreply address")
      expect(committer.stderr).not.toContain("'s author address")
    })
  })

  describe("the workflow's push step", () => {
    async function pushStep(env) {
      const workflow = await readFile(WORKFLOW, 'utf8')
      const block = workflow.match(
        /name: The lines, messages and addresses the push adds\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/,
      )
      expect(block).not.toBeNull()
      const run = block[1]
        .replace(/^ {10}/gm, '')
        .replace('scripts/check-private-terms.mjs', SCRIPT)
      return spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', run], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          PRIVATE_TERMS_FILE: join(dir, 'no-such-terms.txt'),
          CREATED: 'false',
          ...env,
        },
      })
    }

    it("passes a branch that merges main, without reading main's own history", async () => {
      await scratch()
      git('checkout', '-q', '-b', 'feature')
      const before = await commit('feature.md', 'clean\n')
      git('checkout', '-q', 'main')
      await commit('deploy.md', `${teamDomain}\n`, 'An old main commit')
      git('update-ref', 'refs/remotes/origin/main', await commit('deploy.md', 'clean\n'))
      git('checkout', '-q', 'feature')
      git('merge', '-q', '--no-edit', 'origin/main')
      const result = await pushStep({
        BEFORE: before,
        GITHUB_SHA: git('rev-parse', 'HEAD'),
        GITHUB_REF: 'refs/heads/feature',
      })
      expect(result.status).toBe(0)
    })

    it("passes a branch that merges main where both changed one file, without reading main's lines in it", async () => {
      await scratch()
      const notes = (edits) =>
        `${Array.from({ length: 20 }, (_, i) => edits[i] ?? `line ${i + 1}`).join('\n')}\n`
      await commit('notes.md', notes({}))
      git('checkout', '-q', '-b', 'feature')
      const before = await commit('notes.md', notes({ 19: 'a feature edit' }))
      git('checkout', '-q', 'main')
      git(
        'update-ref',
        'refs/remotes/origin/main',
        await commit('notes.md', notes({ 0: `host ${tailnetAddress}` }), 'An old main line'),
      )
      git('checkout', '-q', 'feature')
      git('merge', '-q', '--no-edit', 'origin/main')
      const result = await pushStep({
        BEFORE: before,
        GITHUB_SHA: git('rev-parse', 'HEAD'),
        GITHUB_REF: 'refs/heads/feature',
      })
      expect(result.stderr).not.toContain('notes.md')
      expect(result.status).toBe(0)
    })

    it('fails a branch push whose previous push, superseded in the queue, added an address', async () => {
      const first = await scratch()
      git('update-ref', 'refs/remotes/origin/main', first)
      git('checkout', '-q', '-b', 'feature')
      await commit('notes.md', 'clean\n')
      const superseded = await commit('notes.md', `host ${tailnetAddress}\n`)
      const result = await pushStep({
        BEFORE: superseded,
        GITHUB_SHA: await commit('notes.md', 'clean again\n'),
        GITHUB_REF: 'refs/heads/feature',
      })
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('holds an IP address outside the documentation ranges')
    })

    it('fails a push to main that adds an address, reading from the previous tip', async () => {
      const first = await scratch()
      const pushed = await commit('notes.md', `host ${tailnetAddress}\n`)
      git('update-ref', 'refs/remotes/origin/main', pushed)
      const result = await pushStep({
        BEFORE: first,
        GITHUB_SHA: pushed,
        GITHUB_REF: 'refs/heads/main',
      })
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('holds an IP address outside the documentation ranges')
    })

    // A force push to main leaves its previous tip out of the clone, since checkout fetches only what is
    // reachable, and origin/main is then the pushed tip itself.
    const missingTip = 'f'.repeat(40)

    it('fails a push to main whose previous tip the clone lacks, even when the tip is clean', async () => {
      await scratch()
      const pushed = await commit('notes.md', 'clean\n')
      git('update-ref', 'refs/remotes/origin/main', pushed)
      const result = await pushStep({
        BEFORE: missingTip,
        GITHUB_SHA: pushed,
        GITHUB_REF: 'refs/heads/main',
      })
      expect(result.status).toBe(1)
      expect(result.stdout).toContain(`::error::The clone lacks main's previous tip ${missingTip}`)
    })

    it("still reads the tip's own commit when main's previous tip is missing, and prints what it finds", async () => {
      await scratch()
      const pushed = await commit('notes.md', `host ${tailnetAddress}\n`)
      git('update-ref', 'refs/remotes/origin/main', pushed)
      const result = await pushStep({
        BEFORE: missingTip,
        GITHUB_SHA: pushed,
        GITHUB_REF: 'refs/heads/main',
      })
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('holds an IP address outside the documentation ranges')
      expect(result.stdout).toContain(`::error::The clone lacks main's previous tip ${missingTip}`)
    })

    it("reads the root commit when main's previous tip is missing and the tip has no parent", async () => {
      dir = await mkdtemp(join(tmpdir(), 'private-terms-'))
      git('init', '-q', '-b', 'main')
      git('config', 'user.name', 'Maintainer')
      git('config', 'user.email', 'maintainer@users.noreply.github.com')
      const root = await commit('notes.md', `host ${tailnetAddress}\n`, 'First commit')
      git('update-ref', 'refs/remotes/origin/main', root)
      const result = await pushStep({
        BEFORE: missingTip,
        GITHUB_SHA: root,
        GITHUB_REF: 'refs/heads/main',
      })
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('holds an IP address outside the documentation ranges')
      expect(result.stderr).not.toContain('cannot read --range')
      expect(result.stdout).toContain(`::error::The clone lacks main's previous tip ${missingTip}`)
    })

    it('reads every commit a push that creates main carries, and passes a clean one', async () => {
      const created = { BEFORE: '0'.repeat(40), CREATED: 'true', GITHUB_REF: 'refs/heads/main' }
      await scratch()
      await commit('notes.md', `host ${tailnetAddress}\n`)
      const tip = await commit('notes.md', 'clean\n')
      git('update-ref', 'refs/remotes/origin/main', tip)
      const dirty = await pushStep({ ...created, GITHUB_SHA: tip })
      expect(dirty.status).toBe(1)
      expect(dirty.stderr).toContain('holds an IP address outside the documentation ranges')

      await rm(dir, { recursive: true, force: true })
      await scratch()
      const cleanTip = await commit('notes.md', 'clean\n')
      git('update-ref', 'refs/remotes/origin/main', cleanTip)
      const clean = await pushStep({ ...created, GITHUB_SHA: cleanTip })
      expect(clean.status).toBe(0)
      expect(clean.stdout).toContain(`Reading ${cleanTip}`)
    })
  })

  it('fails closed when piped to node on stdin or preloaded via --import, --require, -r, or NODE_OPTIONS', async () => {
    const source = await readFile(SCRIPT, 'utf8')
    const piped = spawnSync(process.execPath, ['--input-type=module'], {
      input: source,
      encoding: 'utf8',
    })
    expect(piped.status).not.toBe(0)

    const tempDir = await mkdtemp(join(tmpdir(), 'private-terms-noop-'))
    const noop = join(tempDir, 'noop.mjs')
    try {
      await writeFile(noop, '')
      const evalImported = spawnSync(
        process.execPath,
        ['-e', `import(${JSON.stringify(pathToFileURL(SCRIPT).href)})`],
        { encoding: 'utf8' },
      )
      expect(evalImported.status).toBe(2)

      for (const [args, extraEnv] of [
        [['--import', SCRIPT, noop], {}],
        [['--require', SCRIPT, noop], {}],
        [['-r', SCRIPT, noop], {}],
        [[noop], { NODE_OPTIONS: `--import ${SCRIPT}` }],
        [[noop], { NODE_OPTIONS: `--require ${SCRIPT}` }],
      ]) {
        const preloaded = spawnSync(process.execPath, args, {
          encoding: 'utf8',
          env: { ...process.env, ...extraEnv },
        })
        expect({ args, extraEnv, status: preloaded.status }).not.toEqual({
          args,
          extraEnv,
          status: 0,
        })
      }
    } finally {
      await rm(tempDir, { recursive: true, force: true })
    }
  })

  it('reports every finding without throwing RangeError when a tracked file holds 150,000 matches', async () => {
    await scratch()
    const count = 150_000
    await commit('many.txt', `${homeFolder}/x\n`.repeat(count))
    const result = runCheck({
      argv: [],
      cwd: dir,
      env: { ...cleanGitEnv, PRIVATE_TERMS_FILE: join(dir, 'terms.txt') },
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toHaveLength(count)
    expect(result.stderr[0]).toContain('many.txt:1 holds a home folder path')
    expect(result.stderr.at(-1)).toContain(`many.txt:${count} holds a home folder path`)
  })
})
