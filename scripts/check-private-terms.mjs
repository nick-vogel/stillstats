#!/usr/bin/env node
// Fails when the tree, a range of commits, or text on stdin holds what the public repository rule
// (.claude/rules/public-repository.md) keeps out. Two kinds of check run:
//
// - The list check: a term from the maintainer's private list. The list lives outside the repository, at
//   PRIVATE_TERMS_FILE or ~/.config/stillstats/private-terms.txt, because it names what it guards. Where no
//   list exists, as in a contributor's clone or in CI, the check notes that and skips only the list terms.
// - The checks that need no list, which run everywhere: a home folder path, in its macOS, Linux and Windows forms
//   and inside a file:// URI (`~/` and the made-up `/Users/someone` pass), an IPv4 address outside the RFC 5737
//   documentation ranges and loopback, a Cloudflare Access team domain other than example.cloudflareaccess.com,
//   and, for a range, a commit author or committer address that is not a GitHub noreply address.
//
// A finding names where it is and which check found it, never the matched text: CI logs are public.
//
//   node scripts/check-private-terms.mjs                 every tracked text file of the working tree
//   node scripts/check-private-terms.mjs --range A..B    each line the commits in A..B add, their messages, and their
//                                                        author and committer names and addresses
//   node scripts/check-private-terms.mjs --stdin         the text on stdin, such as a pull request's title and body
//
// Binary files are not read: a term inside an image's bytes is outside what this check can see. This file
// imports nothing local: the maintainer's pre-push hook copies it alone out of the pushed commit and runs it.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

export function parseCliArgs(argv) {
  let parsed
  try {
    parsed = parseArgs({
      args: argv,
      options: {
        stdin: { type: 'boolean', multiple: true },
        range: { type: 'string', multiple: true },
      },
      tokens: true,
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
  const stdins = parsed.values.stdin ?? []
  const ranges = parsed.values.range ?? []
  if (parsed.tokens.some((token) => token.kind === 'option-terminator'))
    return { ok: false, error: '"--" is not taken: pass the flags straight to the check' }
  if (stdins.length > 1 || ranges.length > 1)
    return { ok: false, error: 'pass --stdin or --range once' }
  if (stdins.length > 0 && ranges.length > 0)
    return { ok: false, error: 'pass --stdin or --range, not both' }
  const range = ranges[0]
  if (range === '') return { ok: false, error: '--range needs a range, such as origin/main..HEAD' }
  if (range?.startsWith('-'))
    return { ok: false, error: `--range ${range} is no range: a range cannot start with "-"` }
  if (stdins.length > 0) return { ok: true, mode: 'stdin', range: undefined }
  if (range !== undefined) return { ok: true, mode: 'range', range }
  return { ok: true, mode: 'tree', range: undefined }
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function compileTerms(text) {
  return text
    .split('\n')
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => line !== '' && !line.startsWith('#'))
    .map(({ line, number }) => {
      const word = line.startsWith('word:')
      const term = word ? line.slice('word:'.length) : line
      return {
        number,
        pattern: new RegExp(
          word
            ? `(?<![\\p{L}\\p{N}_])${escapeRegExp(term)}(?![\\p{L}\\p{N}_])`
            : escapeRegExp(term),
          'iu',
        ),
      }
    })
}

/**
 * A home folder at the start of a path: any user but the made-up `someone` the rule allows, a full stop after it too.
 * It reads `/Users/<name>` in any letter case, as macOS and Windows ignore case, and `/home/<name>`; either one straight
 * after a `file://` URI's host, such as `file://localhost/Users/<name>`; and a Windows `C:\Users\<name>` on any drive,
 * with one backslash or the two of a JSON string. A path after a host or a word, as in a URL, is no home folder, and
 * neither is a name made only of dots, such as `..` or the `...` of an example.
 */
const homeFolder =
  /(?:(?:(?<![\w.-])|(?<=\b[Ff][Ii][Ll][Ee]:\/\/[A-Za-z0-9.-]*))\/(?:[Uu][Ss][Ee][Rr][Ss]|home)\/|(?<![A-Za-z0-9_])[A-Za-z]:\\{1,2}[Uu][Ss][Ee][Rr][Ss]\\{1,2})(?!someone(?![A-Za-z0-9_-]|\.[A-Za-z0-9_-]))\.*[A-Za-z0-9_-][A-Za-z0-9._-]*(?:[/\\]|(?![A-Za-z0-9._-]))/

/**
 * A dotted quad is exactly four numbers in a row within a run of dotted labels, so a fifth number on either side makes
 * it a longer dotted number, and a label holding a letter is a name beside it, as in `node1.<ip>.nip.io` or `<ip>.3s`.
 * A number at the end of a row that `-`, `_` or a letter joins to a name may be part of that name instead
 * (`worker-2.<ip>`, `<ip>.1-a.nip.io`), so the row is read both with and without it. A run's first label `v1` is a
 * version mark whose number counts as one of the row's (`v1.10.0.0.1`), unless something that joins a host name or a
 * path comes before it. One straight after a browser's product token in a user agent, such as `Chrome/`, is a version,
 * not an address.
 */
const dottedRun = /[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*/g
const versionMark = /^[vV]\d+$/
const joinsName = /[-_\p{L}\p{N}]/u
const joinsHost = /[-_/@\\\p{L}\p{N}]/u
const browserToken = /\b(?:Chrome|Chromium|CriOS|Edg|HeadlessChrome|OPR)\/$/
const dottedQuads = function* (text) {
  for (const { 0: run, index } of text.matchAll(dottedRun)) {
    const labels = run.split('.')
    const before = text[index - 1] ?? ''
    const marked = versionMark.test(labels[0]) && !joinsHost.test(before)
    let from = -1
    for (let at = 0; at <= labels.length; at++) {
      if (at < labels.length && (/^\d+$/.test(labels[at]) || (at === 0 && marked))) {
        if (from < 0) from = at
        continue
      }
      if (from < 0) continue
      const heads = from === 0 && joinsName.test(before) ? [0, 1] : [from]
      const tails =
        at === labels.length && joinsName.test(text[index + run.length] ?? '') ? [at, at - 1] : [at]
      for (const head of heads) {
        for (const tail of tails) {
          const quad = labels.slice(head, tail)
          if (
            quad.length === 4 &&
            !(head === 0 && marked) &&
            quad.every((label) => label.length <= 3) &&
            !(head === 0 && browserToken.test(text.slice(Math.max(0, index - 20), index)))
          ) {
            yield quad.map(Number)
          }
        }
      }
      from = -1
    }
  }
}
/**
 * An SVG `<path>`'s data, such as `d="M1.41.58.55 0"`, which reads as dotted quads and holds no address. The data may
 * sit lines below `<path`, where Biome wraps the element, so the mask runs over a whole text, file or hunk at once.
 * Only the path grammar's commands, numbers and separators count as data, so a match that spans lines never takes in
 * prose or anything else. The match starts at `<path`, never with a look back, which keeps it linear in a long text.
 */
const svgPathData =
  /(<path\b[^<>]*?\s)(d\s*=\s*(?:"\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*"|'\s*[Mm][MmZzLlHhVvCcSsQqTtAaEe0-9.,+\-\s]*'))/g
/** The text with each path's data turned to spaces, each newline kept, so every line keeps its number. */
export const maskSvgPathData = (text) =>
  text.replace(svgPathData, (_, element, data) => element + data.replace(/[^\n]/g, ' '))
/** RFC 5737's three documentation ranges, loopback, and 0.0.0.0. */
const allowedAddress = ([a, b, c, d]) =>
  (a === 192 && b === 0 && c === 2) ||
  (a === 198 && b === 51 && c === 100) ||
  (a === 203 && b === 0 && c === 113) ||
  a === 127 ||
  (a === 0 && b === 0 && c === 0 && d === 0)
const outsideDocumentationRanges = (text) => {
  for (const octets of dottedQuads(text)) {
    if (octets.every((octet) => octet <= 255) && !allowedAddress(octets)) return true
  }
  return false
}

/** Labels joined by single dots, such as a domain: `<team>.cloudflareaccess.com` and the bare domain hold no team. */
const dottedLabels = /[a-z0-9-]+(?:\.[a-z0-9-]+)*/gi
const otherAccessTeam = (text) => {
  if (!/cloudflareaccess\.com/i.test(text)) return false
  for (const [labels] of text.matchAll(dottedLabels)) {
    const domain = labels.toLowerCase()
    const team = domain.lastIndexOf('.cloudflareaccess.com')
    if (team > 0 && domain.slice(0, team) !== 'example') return true
  }
  return false
}

/**
 * A GitHub noreply address: `<login>@users.noreply.github.com`, the `<id>+<login>` form, a bot's `[bot]` login, or
 * GitHub's own `noreply@github.com`, which commits every merge and web edit made on GitHub.
 */
export const noreplyAddress =
  /^(?:(?:\d+\+)?[A-Za-z0-9-]+(?:\[bot\])?@users\.noreply\.github\.com|noreply@github\.com)$/i

/**
 * The checks that need no list, each a test over one line or text and what a finding says it holds. The IPv4 check
 * reads the text with its SVG path data masked; the others read the text as it is.
 */
const listFree = [
  { holds: 'a home folder path', test: (text) => homeFolder.test(text) },
  {
    holds: 'an IP address outside the documentation ranges',
    test: (_, masked) => outsideDocumentationRanges(masked),
  },
  {
    holds: 'a Cloudflare Access team domain other than example.cloudflareaccess.com',
    test: otherAccessTeam,
  },
]

/** Scans a line or text. `masked` is the same line with its SVG path data masked, from a mask over the whole file. */
export function scanText(
  where,
  text,
  { terms = [], termsFile = '', masked = maskSvgPathData(text) } = {},
) {
  const found = []
  for (const { number, pattern } of terms)
    if (pattern.test(text)) found.push(`${where} holds the term on line ${number} of ${termsFile}`)
  for (const { holds, test } of listFree)
    if (test(text, masked)) found.push(`${where} holds ${holds}`)
  return found
}

function appendAll(target, items) {
  for (const item of items) target.push(item)
}

/** Scans each line of a text under `where(index)`, the SVG path data masked over the text as a whole. */
export function scanLinesText(where, lines, { terms = [], termsFile = '' } = {}) {
  const found = []
  const masked = maskSvgPathData(lines.join('\n')).split('\n')
  for (const [index, line] of lines.entries()) {
    appendAll(found, scanText(where(index), line, { terms, termsFile, masked: masked[index] }))
  }
  return found
}

export function runCheck({
  argv = [],
  cwd = process.cwd(),
  stdin = undefined,
  env = process.env,
} = {}) {
  const stderr = []
  const git = (...args) =>
    execFileSync('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 })
  const cli = parseCliArgs(argv)
  if (!cli.ok) return { status: 2, stderr: [`check:private: ${cli.error}`] }

  let commits = []
  if (cli.mode === 'range') {
    try {
      commits = execFileSync('git', ['rev-list', '--parents', '--end-of-options', cli.range], {
        cwd,
        env,
        encoding: 'utf8',
        maxBuffer: 1024 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [sha, ...parents] = line.split(' ')
          return { sha, parents }
        })
    } catch (error) {
      return {
        status: 2,
        stderr: [
          `check:private: git cannot read --range ${cli.range}: ${
            ((lines) => lines.find((line) => /^(fatal|error):/.test(line)) ?? lines[0])(
              String(error.stderr ?? '')
                .trim()
                .split('\n'),
            ) || error.code
          }`,
        ],
      }
    }
  }

  const termsFile =
    env.PRIVATE_TERMS_FILE || join(homedir(), '.config/stillstats/private-terms.txt')
  const listExists = existsSync(termsFile)
  if (!listExists)
    stderr.push(
      `check:private: no private terms file at ${termsFile}, so its terms were not checked.`,
    )

  const terms = listExists ? compileTerms(readFileSync(termsFile, 'utf8')) : []
  const found = []
  const scan = (where, text, masked) => {
    appendAll(found, scanText(where, text, { terms, termsFile, masked }))
  }
  const scanLines = (where, lines) => {
    appendAll(found, scanLinesText(where, lines, { terms, termsFile }))
  }

  if (cli.mode === 'stdin') {
    scan('stdin', stdin ?? readFileSync(0, 'utf8'))
  } else if (cli.mode === 'range') {
    const inRange = new Set(commits.map(({ sha }) => sha))
    for (const { sha, parents } of commits) {
      const outside = parents.flatMap((parent, index) => (inRange.has(parent) ? [] : [index]))
      const short = sha.slice(0, 7)
      scan(`commit ${short}'s message`, git('show', '-s', '--format=%B', sha))
      scan(
        `commit ${short}'s author and committer`,
        git('show', '-s', '--format=%an <%ae>%n%cn <%ce>', sha),
      )
      const [authorAddress, committerAddress] = git('show', '-s', '--format=%ae%n%ce', sha).split(
        '\n',
      )
      for (const [role, address] of [
        ['author', authorAddress],
        ['committer', committerAddress],
      ])
        if (!noreplyAddress.test(address))
          found.push(`commit ${short}'s ${role} address is not a GitHub noreply address`)
      for (const path of git(
        'diff-tree',
        '--no-commit-id',
        '--name-only',
        '--diff-filter=AMCR',
        '-r',
        '-z',
        '--root',
        '-c',
        sha,
      )
        .split('\0')
        .filter(Boolean)) {
        scan(`commit ${short}, path ${path}`, path)
      }
      // The diff carries each changed file whole, its unchanged lines as context, so the SVG mask sees a `<path` that the
      // commit leaves as it is above the path data it changes. Only the added lines are scanned. A merge's combined diff
      // gives each line one prefix column per parent: a `-` in any column is a parent's line the merge drops, and a `+`
      // is a line that parent lacks. A merge's added lines are those every parent outside the range lacks, since a line
      // on such a parent is already in the history the range starts from; with every parent inside the range, whose own
      // commits are read, they are the lines no parent has.
      let file = ''
      let inHunk = false
      let columns = 1
      let lines = []
      let added = []
      const scanAdded = () => {
        if (added.length > 0) {
          const masked = maskSvgPathData(lines.join('\n')).split('\n')
          for (const index of added) scan(`commit ${short}, ${file}`, lines[index], masked[index])
        }
        lines = []
        added = []
      }
      for (const line of git(
        'show',
        '--root',
        '--format=',
        '--unified=100000000',
        '--no-color',
        '--no-ext-diff',
        sha,
      ).split('\n')) {
        if (inHunk && /^[ +-]|^$/.test(line)) {
          const prefix = line.slice(0, columns)
          if (prefix.includes('-')) continue
          if (
            columns === 1
              ? prefix === '+'
              : outside.length > 0
                ? outside.every((index) => prefix[index] === '+')
                : /^\++$/.test(prefix)
          )
            added.push(lines.length)
          lines.push(line.slice(columns))
          continue
        }
        if (inHunk && line.startsWith('\\')) continue
        scanAdded()
        if (line.startsWith('diff ')) {
          file = ''
          inHunk = false
        } else if (/^@{2,} /.test(line)) {
          inHunk = true
          columns = line.indexOf(' ') - 1
        } else if (!inHunk && line.startsWith('+++ ')) file = line.replace(/^\+\+\+ (b\/)?/, '')
      }
      scanAdded()
    }
  } else {
    for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) scan(`path ${file}`, file)
    for (const file of git(
      'grep',
      '-I',
      '-z',
      '--name-only',
      '-e',
      '',
      '--',
      '.',
      ':!pnpm-lock.yaml',
    )
      .split('\0')
      .filter(Boolean)) {
      scanLines(
        (index) => `${file}:${index + 1}`,
        readFileSync(join(cwd, file), 'utf8').split('\n'),
      )
    }
  }

  if (found.length > 0) {
    for (const each of found) stderr.push(`check:private: ${each}`)
    return { status: 1, stderr }
  }
  return { status: 0, stderr }
}

function main() {
  const result = runCheck({ argv: process.argv.slice(2) })
  for (const line of result.stderr) console.error(line)
  if (result.status !== 0) process.exit(result.status)
}

const selfPath = (() => {
  try {
    return realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return null
  }
})()
const entryPath = (() => {
  if (!process.argv[1] || process.argv[1] === '-') return null
  try {
    return realpathSync(process.argv[1])
  } catch {
    return null
  }
})()
function splitNodeOptions(raw) {
  const tokens = []
  let current = ''
  let quote = null
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (quote) {
      if (ch === quote) quote = null
      else if (ch === '\\' && quote === '"' && i + 1 < raw.length) current += raw[++i]
      else current += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current)
        current = ''
      }
    } else {
      current += ch
    }
  }
  if (current) tokens.push(current)
  return tokens
}

function preloadsSelf(args, selfPath) {
  if (!selfPath) return false
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    let value
    for (const flag of ['--import', '--require', '-r']) {
      if (arg === flag) value = args[i + 1]
      else if (arg.startsWith(`${flag}=`)) value = arg.slice(flag.length + 1)
    }
    if (!value) continue
    try {
      if (realpathSync(value.startsWith('file://') ? fileURLToPath(value) : value) === selfPath) {
        return true
      }
    } catch {
      // Ignore unresolvable preload targets.
    }
  }
  return false
}

const preloadArgs = [...process.execArgv, ...splitNodeOptions(process.env.NODE_OPTIONS ?? '')]

if (!selfPath || !entryPath || preloadsSelf(preloadArgs, selfPath)) {
  console.error(
    'check:private: invoke check-private-terms.mjs directly as a file, not via stdin or a preload flag',
  )
  process.exit(2)
}
if (entryPath === selfPath) main()
