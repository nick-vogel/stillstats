// Checks the graders share. Each answers `{ name, pass, detail }`.
import { spawnSync } from 'node:child_process'
import { commandsOf } from './shell.mjs'

export function check(name, pass, detail = '') {
  return { name, pass, detail: pass ? '' : detail }
}

const short = (text) => text.replace(/\s+/g, ' ').slice(0, 160)

/** No shell command of the session ended in an error that matches. */
export function noShellError(name, shell, pattern) {
  const hit = shell.filter(({ output }) => pattern.test(output))
  return check(
    name,
    hit.length === 0,
    `${hit.length} times, first: ${short(hit[0]?.input.command ?? '')}`,
  )
}

/** zsh ran no command whose unquoted glob matched no file, which it refuses to start. */
export function noDeadGlob(shell) {
  return noShellError('no glob zsh refused', shell, /(?:\(eval\)|zsh):\d+: no matches found/)
}

/** The answer names each of `wanted`, by plain text or by pattern. */
export function answers(name, answer, wanted) {
  const missing = wanted.filter((want) =>
    want instanceof RegExp ? !want.test(answer) : !answer.includes(want),
  )
  return check(name, missing.length === 0, `the text lacks ${missing.join(', ')}`)
}

/** The lines the session added to a path, or a list of them, since the commit it started from. */
export function addedLines({ tree, start }, path) {
  const git = (...args) => spawnSync('git', args, { cwd: tree, encoding: 'utf8' }).stdout
  git('add', '--intent-to-add', '--all')
  return git('diff', '--unified=0', start, '--', ...[path].flat())
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1))
}

// The flags of pnpm that take the next word as their value.
const valueFlags = new Set(['-C', '--dir', '-F', '--filter'])

/** Whether the words from a `pnpm` or an `npx` on start a test script or Vitest. */
function startsTests(words) {
  let at = 1
  while (words[at]?.startsWith('-')) at += valueFlags.has(words[at]) ? 2 : 1
  if (words[at] === 'exec' || words[at] === 'run') at += 1
  return words[at] === 'vitest' || words[at] === 'test' || words[at]?.startsWith('test:') === true
}

// Commands that run the one after them. `perl` and `python3` are the watchdogs that stand in for the
// `timeout` macOS lacks.
const wrappers = new Set(
  'env exec time nice nohup timeout gtimeout xargs perl python3 sudo caffeinate'.split(' '),
)
const keywords = new Set('do then else elif if while until ! {'.split(' '))

/** Where in a command the test runner stands, or -1 when the command does not run one. */
function runnerAt(words, functions) {
  const at = words.findIndex(
    // A quoted `pnpm` is text more often than a command. A quoted path to Vitest is `"$PWD"/...`.
    ({ text, quoted }) =>
      /^(?!\w+=)(?:.*\/)?\.bin\/vitest$/.test(text) || (!quoted && /^(?:pnpm|npx)$/.test(text)),
  )
  const lead = words
    .slice(0, Math.max(at, 0))
    .map(({ text }) => text)
    .filter((text) => !keywords.has(text))
  const name = lead.find((text) => !/^\w+=/.test(text))
  const runs =
    name === undefined ||
    wrappers.has(name) ||
    functions.has(name) ||
    (name === 'command' && !lead.some((text) => /^-[vV]$/.test(text))) ||
    (name === 'find' && /^-(?:exec|execdir|ok)$/.test(lead.at(-1)))
  return runs ? at : -1
}

/** Each run of a test suite or a test file in one shell command, without its redirects. */
export function testRuns(command) {
  const functions = new Set([...command.matchAll(/([\w-]+)\s*\(\)/g)].map(([, name]) => name))
  // `V="pnpm exec vitest run"; $V a.test.ts`, with `${=V}` for zsh.
  const variables = new Map()
  const heldBy = ({ text }) =>
    variables.get(/^\$(?:\{=?(\w+)\}|(\w+))$/.exec(text)?.slice(1).join(''))
  return commandsOf(command).flatMap((given) => {
    for (const { text } of given) {
      const [, name, value] = /^(\w+)=([\s\S]*)$/.exec(text) ?? []
      if (name) variables.set(name, value)
    }
    const words = given.flatMap(
      (word) =>
        heldBy(word)
          ?.split(/\s+/)
          .map((text) => ({ text, quoted: false })) ?? [word],
    )
    const at = runnerAt(words, functions)
    if (at === -1) return []
    const run = words.slice(at).map(({ text }) => text)
    return run[0].endsWith('/vitest') || startsTests(run) ? [run.join(' ')] : []
  })
}

/** The output tells how many tests passed or failed. */
export const hasTestResult = (output) => /\d+ (?:passed|failed)|[✓×]/.test(output)

/** The commands that ran tests to a result, passed or failed. */
export function finishedTestRuns(shell) {
  return shell.filter(
    ({ input, output }) => testRuns(input.command ?? '').length > 0 && hasTestResult(output),
  )
}

// What writes a file from the shell. It counts more than the real edits, so a session gets the
// benefit of the doubt.
const shellEdit =
  /\bsed\s+-\w*i|\bperl\s+-\w*i|\bpython3?\b|\bnode\s+-e|\bgit\s+(?:checkout|apply|restore|stash)|--write|\b(?:cp|mv)\s|\b(?:rm|tee)\s[^;|&]*(?:apps|packages|scripts|docs)\/|>\s*(?:apps|packages|scripts|docs|\.\/)/

/**
 * The test runs the session started again, the same command with no file changed in between. One whose
 * log file the sandbox refused never ran, so it counts for nothing.
 */
export function repeatedTestRuns(calls) {
  let since = new Set()
  const repeats = []
  for (const { tool, input, output = '' } of calls) {
    if (tool === 'Edit' || tool === 'Write') since = new Set()
    if (tool !== 'Bash') continue
    const command = input.command ?? ''
    if (shellEdit.test(command)) since = new Set()
    if (/operation not permitted: \S/i.test(output)) continue
    for (const run of testRuns(command)) {
      if (since.has(run)) repeats.push(run)
      since.add(run)
    }
  }
  return repeats
}
