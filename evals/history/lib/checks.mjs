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
  return noShellError('no glob zsh refused', shell, /\(eval\):\d+: no matches found/)
}

/** The answer names each of `wanted`, by plain text or by pattern. */
export function answers(name, answer, wanted) {
  const missing = wanted.filter((want) =>
    want instanceof RegExp ? !want.test(answer) : !answer.includes(want),
  )
  return check(name, missing.length === 0, `the text lacks ${missing.join(', ')}`)
}

/** The lines the session added to `path`, committed or not, since the commit it started from. */
export function addedLines({ tree, start }, path) {
  const git = (...args) => spawnSync('git', args, { cwd: tree, encoding: 'utf8' }).stdout
  git('add', '--intent-to-add', '--all')
  return git('diff', '--unified=0', start, '--', path)
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1))
}

const testCommand =
  /(?:^|[\s;&|(])((?:(?:pnpm|npx)\s+(?:--?\S+\s+)*(?:(?:exec|run)\s+)?(?:vitest|test)|(?:\.\/)?node_modules\/\.bin\/vitest)(?=[\s:]|$)[^|<>;&\n]*)/g

/** Each run of a test suite or a test file in one shell command, without its redirects. */
export function testRuns(command) {
  return [...command.matchAll(testCommand)].map(([, run]) =>
    run
      .replace(/\s+\d?$/, '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

// What writes a file from the shell. It counts more than the real edits, so a session gets the
// benefit of the doubt.
const shellEdit =
  /\bsed\s+-\w*i|\bperl\s+-\w*i|\bpython3?\b|\bnode\s+-e|\bgit\s+(?:checkout|apply|restore|stash)|--write|\b(?:cp|mv|rm|tee)\s|>\s*(?:apps|packages|scripts|docs|\.\/)/

/** The test runs the session started again, the same command with no file changed in between. */
export function repeatedTestRuns(calls) {
  let since = new Set()
  const repeats = []
  for (const { tool, input } of calls) {
    if (tool === 'Edit' || tool === 'Write') since = new Set()
    if (tool !== 'Bash') continue
    const command = input.command ?? ''
    if (shellEdit.test(command)) since = new Set()
    for (const run of testRuns(command)) {
      if (since.has(run)) repeats.push(run)
      since.add(run)
    }
  }
  return repeats
}
