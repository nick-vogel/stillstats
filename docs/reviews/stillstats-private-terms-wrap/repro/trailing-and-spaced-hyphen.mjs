import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const target = process.argv[2]
  ? pathToFileURL(process.argv[2]).href
  : new URL('../../../../scripts/check-private-terms.mjs', import.meta.url).href
const { compileTerms, findTerms, runCheck } = await import(target)

const cleanGitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
}

const failures = []
const check = (name, fn) => {
  try {
    fn()
    console.log(`PASS: ${name}`)
  } catch (error) {
    failures.push(`${name}: ${error.message}`)
    console.log(`FAIL: ${name}: ${error.message}`)
  }
}

// 1. Trailing-hyphen terms (prefix matchers like "acme-" or "word:beta-") must not swallow the
//    newline and leading whitespace/prefix of the next line into the match span, or --range
//    falsely blames a commit that adds an indented/quoted line (or deletes a line before one)
//    below an unchanged line holding the prefix.
const dir = mkdtempSync(join(tmpdir(), 'private-terms-repro-'))
try {
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'commit.gpgSign=false', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: cleanGitEnv,
    })
    if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`)
    return result.stdout.trim()
  }
  const commit = (file, content) => {
    writeFileSync(join(dir, file), content)
    git('add', file)
    git('commit', '-q', '-m', `update ${file}`)
    return git('rev-parse', 'HEAD')
  }

  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Maintainer')
  git('config', 'user.email', 'maintainer@users.noreply.github.com')
  const termsFile = join(dir, 'terms.txt')
  writeFileSync(termsFile, 'acme-\nword:beta-\nfoo- bar\nfoo - bar\n')
  commit('a.md', 'prefix acme-\n')
  commit('b.md', 'prefix beta-\n')
  commit('c.md', 'prefix acme-\nmiddle\n  indented\n')
  const before = git('rev-parse', 'HEAD')

  commit('a.md', 'prefix acme-\n  indented clean line\n')
  commit('b.md', 'prefix beta-\n  indented clean line\n')
  commit('c.md', 'prefix acme-\n  indented\n')

  check(
    '--range does not blame a commit for an unchanged trailing-hyphen term when an indented line follows',
    () => {
      const result = runCheck({
        argv: ['--range', `${before}..HEAD`],
        cwd: dir,
        env: { ...cleanGitEnv, PRIVATE_TERMS_FILE: termsFile },
      })
      assert.equal(
        result.status,
        0,
        `expected status 0, got ${result.status}: ${result.stderr.join('; ')}`,
      )
    },
  )

  // 2. Multi-word terms with a word ending in "-" ("foo- bar", "foo - bar") must not match across
  //    a blank line (two line breaks).
  check('word-ending hyphen does not match across a blank line (two line breaks)', () => {
    const result1 = runCheck({
      argv: ['--stdin'],
      cwd: dir,
      stdin: 'foo-\n\nbar',
      env: { ...cleanGitEnv, PRIVATE_TERMS_FILE: termsFile },
    })
    assert.equal(result1.status, 0, `foo-\\n\\nbar matched: ${result1.stderr.join('; ')}`)

    const result2 = runCheck({
      argv: ['--stdin'],
      cwd: dir,
      stdin: 'foo -\n\nbar',
      env: { ...cleanGitEnv, PRIVATE_TERMS_FILE: termsFile },
    })
    assert.equal(result2.status, 0, `foo -\\n\\nbar matched: ${result2.stderr.join('; ')}`)
  })

  // 3. Word-ending hyphen followed by a wrapped line of horizontal spaces must stay linear time,
  //    not quadratic O(N^2) from adjacent SPACE* and (SPACE+|BREAK).
  check('spaced-hyphen term scans 40,000 trailing spaces in linear time (<200ms)', () => {
    const terms = compileTerms('foo - bar\nfoo- bar\n')
    const start = performance.now()
    const hits = findTerms(`foo -\n${' '.repeat(40_000)}x`, terms)
    const elapsedMs = performance.now() - start
    assert.equal(hits.length, 0)
    assert.ok(
      elapsedMs < 200,
      `took ${elapsedMs.toFixed(1)}ms on 40,000 spaces (quadratic backtracking)`,
    )
  })
} finally {
  rmSync(dir, { recursive: true, force: true })
}

if (failures.length > 0) {
  process.exitCode = 1
}
