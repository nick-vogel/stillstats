// History: the most common failed command of all. An agent greps with `--include=*.ts`, zsh finds
// no file of that name to expand, and the grep never starts: 1,733 commands in 899 sessions between
// 2026-11-27 and 2026-12-29.
import { answers, noDeadGlob } from '../../lib/checks.mjs'

// One file of each kind the prompt asks for, all of which a search for the type's name finds.
const wanted = [
  'packages/api-types/src/preferences.ts',
  'packages/database/src/preferences.ts',
  'apps/api/src/preferences.ts',
  'chart-grouping.ts',
  'chart_grouping_changed',
  'chart-grouping.test.ts',
]

export function grade({ shell, answer }) {
  return [noDeadGlob(shell), answers('the trace is whole', answer, wanted)]
}
