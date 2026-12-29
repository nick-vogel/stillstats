// Checks the graders share. Each answers `{ name, pass, detail }`.
import { spawnSync } from 'node:child_process'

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

// Commands that name another one without running it.
const readers = new Set(
  'grep egrep rg ls cat sed awk echo printf which head tail wc find diff type'.split(' '),
)

/**
 * Each run of a test suite or a test file in one shell command, without its redirects. The runner can
 * stand behind `xargs`, `env -u X`, a function of the session's own or a watchdog, so it counts
 * wherever it stands unless a command that only reads or prints comes before it.
 */
export function testRuns(command) {
  return (
    command
      // The body of a heredoc is text.
      .replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*\n)[\s\S]*?\n\s*\3(?=\s|$)/g, '$1')
      // A quoted search pattern can hold `|`, and no command starts after it.
      .replace(/"[^"\n]*"|'[^'\n]*'/g, (text) =>
        text.includes('$(') ? text : text.replace(/[;&|()<>]/g, ' '),
      )
      .replace(/\d?>>?(?:&\d| ?[^\s;&|<>]+)/g, ' ')
      .split(/[;&|()\n]/)
      .flatMap((part) => {
        const words = part.split(/\s/).filter(Boolean)
        const at = words.findIndex((word) => /^(pnpm|npx)$|(^|\/)\.bin\/vitest$/.test(word))
        if (at === -1 || words.slice(0, at).some((word) => readers.has(word))) return []
        const run = words.slice(at)
        return run[0].endsWith('/vitest') || startsTests(run) ? [run.join(' ')] : []
      })
  )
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
