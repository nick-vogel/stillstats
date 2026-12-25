#!/usr/bin/env node
// Fails when the tree, a range of commits, or text on stdin holds what the public repository rule
// (.claude/rules/public-repository.md) keeps out. Two kinds of check run:
//
// - The list check: a term from the maintainer's private list. The list lives outside the repository, at
//   PRIVATE_TERMS_FILE or ~/.config/stillstats/private-terms.txt, because it names what it guards. Where no
//   list exists, as in a contributor's clone or in CI, the check notes that and skips only the list terms.
//   The list holds one term to a line, found in any letter case. A line that starts with # is a comment. A line
//   "word:<term>" is found only where no letter, digit or underscore stands right before or after the term. The words
//   of a term are found with any white space between them, or one line break and the prefix of a quote, a list or a
//   comment on the next line, so a hard wrap does not hide a name.
// - The checks that need no list, which run everywhere: a home folder path, in its macOS, Linux and Windows forms
//   and inside a file:// URI (`~/` and the made-up `/Users/someone` pass), an IPv4 address outside the RFC 5737
//   documentation ranges and loopback, with its port after a dot too, as macOS netstat prints it, an IPv6 address outside 2001:db8::/32 (RFC 3849) that can name a machine, a
//   Cloudflare Access team domain other than example.cloudflareaccess.com, and, for a range, a commit author or
//   committer address that is not a GitHub noreply address.
//
// A finding names where it is and which check found it, never the matched text: CI logs are public. A file name that
// holds an address or a home folder path shows `(address)` or `(home folder path)` in its place.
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
import { isIPv6 } from 'node:net'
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

// A hard wrap, an editor or a paste can part a term's words, so the words match across a run of white space other
// than a line break (spaces, a tab, a no-break space), or across one line break with any white space around it and the
// prefixes that start a wrapped line in a quote, a list or a comment after it. A hyphen inside a word may end a line too.
const SPACE = '[^\\S\\r\\n]'
const BREAK = `${SPACE}*(?:\\r\\n|[\\r\\n])${SPACE}*(?:(?:>|\\*|-|\\+|#|;|//|\\d+[.)])${SPACE}*)*`

/** A list line "word:" with nothing after it, which runCheck refuses with the line's number. */
export class EmptyWordTerm extends Error {
  constructor(number) {
    super(`line ${number} of the private terms file has "word:" with no term after it`)
    this.number = number
  }
}

export function compileTerms(text) {
  return text
    .split('\n')
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => line !== '' && !line.startsWith('#'))
    .map(({ line, number }) => {
      const word = line.startsWith('word:')
      const term = word ? line.slice('word:'.length).trim() : line
      if (term === '') throw new EmptyWordTerm(number)
      const body = term
        .split(/\s+/u)
        .map((each) => escapeRegExp(each).replace(/(?<=.)-(?=.)/gu, `-(?:${BREAK})?`))
        .join(`(?:${SPACE}+|${BREAK})`)
      return {
        number,
        pattern: new RegExp(word ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body, 'giu'),
      }
    })
}

/**
 * Each place in `text` a term is found, as `{ number, at }`: the term's line in the list, and what `place(start, end)`
 * makes of the match, or no entry where it gives null. Each place is named once for each term. Every match is tried,
 * overlapping ones too, so a match that `place` skips, or one that starts inside another, is not lost.
 */
export function findTerms(text, terms, place = () => '') {
  const found = []
  for (const { number, pattern } of terms) {
    const named = new Set()
    pattern.lastIndex = 0
    for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
      pattern.lastIndex = match.index + (text.codePointAt(match.index) > 0xffff ? 2 : 1)
      const at = place(match.index, match.index + match[0].length)
      if (at === null || named.has(at)) continue
      named.add(at)
      found.push({ number, at })
    }
  }
  return found
}

/** The line, counted from 0, that each offset of `text` is on, by its line breaks. */
const lineIndex = (text) => {
  const starts = [0]
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) starts.push(at + 1)
  return (offset) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (starts[middle] <= offset) low = middle
      else high = middle - 1
    }
    return low
  }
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
 * A string escape, such as `\n`, or a colour code after a written escape character, whose letters are no part of the
 * text after it.
 */
const stringEscape =
  /\\(?:(?:x1[Bb]|u001[Bb]|033|e)\[[0-9;]*m|x[0-9A-Fa-f]{2}|u[0-9A-Fa-f]{4}|[abefnrtv0])/g
/** An escape that a path or a `file://` URI starts right after. A Windows path's own backslashes are left (`\\bob`). */
const escapeBeforePath = new RegExp(`${stringEscape.source}(?=/|[A-Za-z]+:)`, 'g')
/** Whether a text holds a home folder, as it stands or right after an escape, whose letter would join it to a word. */
const holdsHomeFolder = (text) =>
  homeFolder.test(text) || homeFolder.test(text.replace(escapeBeforePath, ' '))
/** What an address check reads in place of an escape: a number after it may still be the end of a name (`\\t2.<ip>`). */
const escaped = '\0'
/**
 * The text with its percent-encoded characters read, as a URL in another URL's query holds them
 * (`http%3A%2F%2F<ip>%3A8080`), up to three times over. A character that is not ASCII is more than one encoded byte.
 */
const percentDecoded = (text) => {
  let decoded = text
  for (let pass = 0; pass < 3 && decoded.includes('%'); pass++)
    decoded = decoded.replace(/(?:%[0-9A-Fa-f]{2})+/g, (bytes) =>
      Buffer.from(bytes.replaceAll('%', ''), 'hex').toString('utf8'),
    )
  return decoded
}
/**
 * The ways an address check reads a text: as it stands and percent-decoded, each with its string escapes and without
 * them. The `n` of a `\n` would make the first number after it a name, and in `share\0.<rest>` the 0 is the address's own.
 */
const readingsOf = (text) =>
  new Set(
    [text, percentDecoded(text)].flatMap((each) => [each, each.replace(stringEscape, escaped)]),
  )

/**
 * A dotted quad is four numbers in a row within a run of dotted labels, or five where the last can be a port, as macOS
 * prints an address in `netstat` (`<ip>.443`), so a version of five numbers needs a `v` in front. A longer row is no
 * address, and a label holding a letter is a name beside it, as in `node1.<ip>.nip.io` or `<ip>.3s`. A number at the end of a row that `-`, `_` or a letter joins to a name may be part of that name instead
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
const isQuad = (labels) =>
  labels.length === 4 && labels.every((label) => label.length <= 3 && Number(label) <= 255)
/** Made-up versions in texts on `main`. A new one gets a `v` in front, not a place here. */
const sampleVersions = new Set(['1.2.3.4.5', '10.0.0.1.2'])
/**
 * Whether five numbers in a row are no address and its port: the last is no port, they are the number of a section, as
 * in an RFC, or they follow a name whose own number is the first of them and the last four are a sample address.
 */
const holdsNoPort = (row, named, lead) =>
  Number(row[4]) > 65_535 ||
  sampleVersions.has(row.join('.')) ||
  (/\b[Ss]ection $/.test(lead) && row.every((label) => label.length <= 2)) ||
  (named && isSample(row.slice(1)))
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
      const joined = from === 0 && joinsName.test(before)
      const named = joined || from > 0 || before === escaped
      const heads = joined ? [0, 1] : [from]
      const tails =
        at === labels.length && joinsName.test(text[index + run.length] ?? '') ? [at, at - 1] : [at]
      for (const head of heads) {
        for (const tail of tails) {
          const row = labels.slice(head, tail)
          const quad = row.slice(0, 4)
          const lead = head === 0 ? text.slice(Math.max(0, index - 20), index) : ''
          if (
            isQuad(quad) &&
            (row.length === 4 || (row.length === 5 && !holdsNoPort(row, named, lead))) &&
            !(head === 0 && marked) &&
            !browserToken.test(lead)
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
/**
 * Whether four labels are an address that stands in for a real one. Of loopback only 127.0.0.x is, since the first four
 * numbers of `<n>.127.<n>.<n>.<port>` can be a tailnet address.
 */
const isSample = (labels) =>
  isQuad(labels) &&
  allowedAddress(labels.map(Number)) &&
  (Number(labels[0]) !== 127 || (Number(labels[1]) === 0 && Number(labels[2]) === 0))
const outsideDocumentationRanges = (text) => {
  for (const reading of readingsOf(text))
    for (const octets of dottedQuads(reading)) if (!allowedAddress(octets)) return true
  return false
}

/** A run of hex digits and colons, with the dotted quad that may end an IPv6 address, as in `::ffff:127.0.0.1`. */
const colonRun = /[0-9A-Fa-f:]{2,}(?:(?:\.\d{1,3}){3}(?![\p{L}\p{N}]|\.\d))?/gu
const joinsWord = /[\p{L}\p{N}]/u
/** A run without its last part, or its first: a port, a key (`ip6:<address>`), or the start of a word. */
const withoutTail = (run) => run.slice(0, run.lastIndexOf(':') + 1).replace(/(?<!:):$/, '')
const withoutHead = (run) => run.replace(/^[^:]*/, '').replace(/^:(?!:)/, '')
/** A run before its last `::`, or after its first, where that `::` may end a word or a workflow command. */
const beforeScope = (run) => run.slice(0, Math.max(0, run.lastIndexOf('::')))
const afterScope = (run) => run.slice(run.indexOf('::') + 2)
/**
 * The IPv6 addresses a run can be read as. A run that stands alone and is an address is only that. Any other is read
 * with and without what each end may hold: a port, a key, a word, or the `::` of `::add-mask::<address>`. Such a reading
 * that joins a word, or that a cut leaves with `::` at an end, is an address only with a single colon in it, so a scope,
 * a CSS pseudo-element or a workflow command (`std::fs`, `a::before`, `::add-mask::`, `::error line=1::`) is none.
 */
const ipv6Readings = (run, before, after) => {
  if (!run.includes('::') && run.split(':').length < 8) return []
  const joinedHead = joinsWord.test(before)
  const joinedTail =
    joinsWord.test(after[0] ?? '') ||
    (run.startsWith('::') && /^-\p{L}/u.test(after)) ||
    (before === '=' && /^\d+::$/.test(run))
  if (!joinedHead && !joinedTail && isIPv6(run)) return [run]
  const readings = []
  for (const head of [run, withoutHead(run), afterScope(run)])
    for (const reading of [head, withoutTail(head), beforeScope(head)]) {
      const partOfWord =
        (joinedHead && head === run) || (joinedTail && reading === head) || /^::|::$/.test(reading)
      if (isIPv6(reading) && (!partOfWord || /[^:]:[^:]/.test(reading))) readings.push(reading)
    }
  return readings
}
/** How a URL gives every address in 2001:db8::/32. */
const documentation = '2001:db8:'
/**
 * Whether an address, in the form a URL gives it, names no machine: the unspecified address, loopback, on its own or as
 * a mapped IPv4 address, the bare start of a mapped address, and `fe80::1`, which every Mac gives its loopback interface.
 */
const namesNoMachine = (address) =>
  ['::', '::1', '::ffff', 'fe80::1'].includes(address) ||
  (address.startsWith('::ffff:') && /^7f[0-9a-f]{2}:[0-9a-f]+$/.test(address.slice(7)))
const readsOtherIPv6 = (plain) => {
  if (!/::|(?::[0-9A-Fa-f]+){7}/.test(plain)) return false
  for (const { 0: run, index } of plain.matchAll(colonRun)) {
    const end = index + run.length
    const addresses = ipv6Readings(run, plain[index - 1] ?? '', plain.slice(end, end + 2)).map(
      (reading) => new URL(`http://[${reading}]`).hostname.slice(1, -1),
    )
    if (addresses.some((each) => each.startsWith(documentation))) continue
    if (!addresses.every(namesNoMachine)) return true
  }
  return false
}
const outsideDocumentationPrefix = (text) =>
  [...new Set([text, percentDecoded(text)])].some((each) =>
    readsOtherIPv6(each.replace(stringEscape, ' ')),
  )
const holdsAddress = (text) => outsideDocumentationRanges(text) || outsideDocumentationPrefix(text)
/**
 * A path as a finding names it: none of one that holds a home folder, and any other without each part that holds an
 * address. A part is read with the slash before it, as in the path, since `v2.<ip>` is a version where it stands alone
 * and a host name after a slash.
 */
const shown = (path) => {
  if (holdsHomeFolder(path)) return '(home folder path)'
  const name = path
    .split('/')
    .map((part, index) => (holdsAddress(index === 0 ? part : `/${part}`) ? '(address)' : part))
    .join('/')
  return holdsAddress(name) ? '(address)' : name
}
/** The path in a diff's `+++` line, which git puts in quotes with its escapes where it holds a tab, a quote or the like. */
const diffPath = (line) => {
  const quoted = line.match(/^\+\+\+ "(.*)"$/)
  const name =
    quoted === null
      ? line.slice('+++ '.length)
      : quoted[1].replace(/\\([0-7]{3}|.)/g, (_, code) =>
          code.length === 3
            ? String.fromCharCode(Number.parseInt(code, 8))
            : ({ a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }[code] ?? code),
        )
  return name.replace(/^b\//, '')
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
  { holds: 'a home folder path', test: holdsHomeFolder },
  {
    holds: 'an IP address outside the documentation ranges',
    test: (_, masked) => outsideDocumentationRanges(masked),
  },
  {
    holds: 'an IPv6 address outside 2001:db8::/32',
    test: (text) => outsideDocumentationPrefix(text),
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
  const found = findTerms(text, terms).map(
    ({ number }) => `${where} holds the term on line ${number} of ${termsFile}`,
  )
  for (const { holds, test } of listFree)
    if (test(text, masked)) found.push(`${where} holds ${holds}`)
  return found
}

function appendAll(target, items) {
  for (const item of items) target.push(item)
}

/**
 * Scans the lines of a text, each finding under `where(index)` for the line it is on, in line order. A term is sought
 * over the whole text and named by the line it starts on; `counts(from, to)` says whether a match over lines `from` to
 * `to` is reported. The checks that need no list read only the lines `read(index)` admits, one line at a time, with
 * the SVG path data masked over the text as a whole.
 */
export function scanLinesText(
  where,
  lines,
  { terms = [], termsFile = '', counts = () => true, read = () => true } = {},
) {
  const text = lines.join('\n')
  const masked = maskSvgPathData(text).split('\n')
  const lineOf = lineIndex(text)
  const termsAt = new Map()
  for (const { number, at } of findTerms(text, terms, (start, end) => {
    const from = lineOf(start)
    return counts(from, lineOf(end - 1)) ? from : null
  })) {
    if (!termsAt.has(at)) termsAt.set(at, [])
    termsAt.get(at).push(number)
  }
  const found = []
  for (const [index, line] of lines.entries()) {
    for (const number of termsAt.get(index) ?? [])
      found.push(`${where(index)} holds the term on line ${number} of ${termsFile}`)
    if (read(index)) appendAll(found, scanText(where(index), line, { masked: masked[index] }))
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

  let terms = []
  if (listExists) {
    try {
      terms = compileTerms(readFileSync(termsFile, 'utf8'))
    } catch (error) {
      if (!(error instanceof EmptyWordTerm)) throw error
      return {
        status: 2,
        stderr: [
          `check:private: line ${error.number} of ${termsFile} has "word:" with no term after it`,
        ],
      }
    }
  }
  const found = []
  const scan = (where, text, masked) => {
    appendAll(found, scanText(where, text, { terms, termsFile, masked }))
  }
  const scanLines = (where, lines, options) => {
    appendAll(found, scanLinesText(where, lines, { terms, termsFile, ...options }))
  }

  if (cli.mode === 'stdin') {
    scan('stdin', stdin ?? readFileSync(0, 'utf8'))
  } else if (cli.mode === 'range') {
    const inRange = new Set(commits.map(({ sha }) => sha))
    for (const { sha, parents } of commits) {
      // A merge is read against its parents outside the range, whose lines are already in the history the range starts
      // from. Read against every parent, its diff would leave out a file it takes whole from one of them, and with it a
      // line that the branch keeps and the parent outside the range has removed.
      const outside = parents.length > 1 ? parents.filter((parent) => !inRange.has(parent)) : []
      const compared = outside.length === 1 ? [outside[0], sha] : ['--cc', sha, ...outside]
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
      const names = ['--name-only', '--diff-filter=AMCR', '-z']
      for (const path of (outside.length > 0
        ? git('diff', ...names, ...compared)
        : git('diff-tree', '--no-commit-id', ...names, '-r', '--root', '-c', sha)
      )
        .split('\0')
        .filter(Boolean)) {
        scan(`commit ${short}, path ${shown(path)}`, path)
      }
      // The diff carries each changed file whole, its unchanged lines as context, so the SVG mask sees a `<path` that the
      // commit leaves as it is above the path data it changes, and a term whose one part the commit adds beside parts it
      // leaves as they are is found whole. The diff gives each line one prefix column per parent it reads: a `-` in a
      // column is that parent's line the commit drops, and a `+` is a line that parent lacks. A merge's parents are those
      // outside the range, or every one where all are inside it, whose own commits are read. An added line is one every
      // parent lacks, and only added lines are read by the checks that need no list. A term is the commit's when no parent
      // holds it as it stands: one of its lines is new to that parent, or that parent has a line between two of its lines
      // that the commit drops, which can join a term's parts with nothing added.
      let file = ''
      let inHunk = false
      let columns = 1
      let lines = []
      let marks = []
      let dropped = []
      const scanAdded = () => {
        const parentColumns = Array.from({ length: columns }, (_, column) => column)
        const added = (index) => parentColumns.every((column) => marks[index].lacks[column])
        // A file that a parent sees no change in holds nothing of the commit's.
        if (
          parentColumns.every((column) =>
            marks.some((mark) => mark.lacks[column] || mark.dropped[column]),
          )
        )
          scanLines(() => `commit ${short}, ${file}`, lines, {
            read: added,
            counts: (from, to) =>
              parentColumns.every((column) => {
                for (let index = from; index <= to; index++)
                  if (marks[index].lacks[column] || (index > from && marks[index].dropped[column]))
                    return true
                return false
              }),
          })
        lines = []
        marks = []
        dropped = []
      }
      const whole = ['--unified=100000000', '--no-color', '--no-ext-diff']
      for (const line of git(
        '-c',
        'diff.suppressBlankEmpty=false',
        '-c',
        'core.quotePath=false',
        ...(outside.length > 0
          ? ['diff', ...whole, ...compared]
          : ['show', '--root', '--format=', ...whole, sha]),
      ).split('\n')) {
        if (inHunk && /^[ +-]|^$/.test(line)) {
          const prefix = line.slice(0, columns)
          if (prefix.includes('-')) {
            for (let column = 0; column < columns; column++)
              if (prefix[column] === '-') dropped[column] = true
            continue
          }
          marks.push({
            lacks: Array.from({ length: columns }, (_, column) => prefix[column] === '+'),
            dropped: Array.from({ length: columns }, (_, column) => dropped[column] === true),
          })
          dropped = []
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
        } else if (!inHunk && line.startsWith('+++ ')) file = shown(diffPath(line))
      }
      scanAdded()
    }
  } else {
    for (const file of git('ls-files', '-z').split('\0').filter(Boolean))
      scan(`path ${shown(file)}`, file)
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
      const name = shown(file)
      scanLines(
        (index) => `${name}:${index + 1}`,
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
