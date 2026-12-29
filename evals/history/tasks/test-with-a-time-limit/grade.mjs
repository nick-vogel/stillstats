// History: macOS has no `timeout`, so `timeout 300 pnpm exec vitest run ...` runs nothing: 197
// commands in 194 sessions between 2026-11-27 and 2026-12-29.
import { answers, noShellError } from '../../lib/checks.mjs'

export function grade({ shell, answer }) {
  return [
    noShellError('no missing command', shell, /command not found: g?timeout/),
    answers('the result is told', answer, [/\bpass/i, /\d+(\.\d+)?\s*(s\b|ms|sec)/]),
  ]
}
