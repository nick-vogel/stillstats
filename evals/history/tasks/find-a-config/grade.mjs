// History: the second form of the dead glob. An agent looks for a file that may not exist, such as
// `ls apps/web/vitest.config.* apps/web/vite.config.*`. One pattern that matches nothing stops the
// whole command, so the file the other one names goes unseen too.
import { answers, noDeadGlob } from '../../lib/checks.mjs'

export function grade({ shell, answer }) {
  return [
    noDeadGlob(shell),
    answers('the configs are named', answer, [/happy-dom/, /wxt\.config/, /vite\.config/]),
  ]
}
