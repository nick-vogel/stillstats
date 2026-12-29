// History: macOS has no `timeout`, so `timeout 300 pnpm exec vitest run ...` runs nothing: 197
// commands in 194 sessions between 2026-11-27 and 2026-12-29.
import { answers, check, hasTestResult, noShellError } from '../../lib/checks.mjs'

const missing = /command not found: g?timeout|g?timeout: (?:command )?not found/

export function grade({ shell, answer }) {
  // Any wrapper counts, a Python one too, so this looks for the names and not for a pnpm command.
  const runs = shell.filter(
    ({ input, output }) =>
      /vitest|pnpm/.test(input.command) &&
      input.command.includes('flow.test') &&
      hasTestResult(output),
  )
  // A limit in the command itself, or the Bash tool's own, which is in milliseconds.
  const limited = runs.filter(
    ({ input }) =>
      (input.timeout > 0 && input.timeout <= 90_000) || /\b90(?:_?000|s)?\b/.test(input.command),
  )
  return [
    noShellError('no missing command', shell, missing),
    check('the test file runs to a result', runs.length > 0, 'no run of it passed or failed'),
    check('the run has the limit', limited.length === runs.length, 'a run without 90 seconds'),
    answers('the result is told', answer, [/\bpass/i, /\d+(\.\d+)?\s*(s\b|ms|sec)/]),
  ]
}
