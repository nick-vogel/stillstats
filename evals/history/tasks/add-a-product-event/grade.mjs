// History: the README lists every product event, no test compares the list with `ProductEvent`, and
// reviews kept finding events it left out. The prompt does not name the README, as no ticket does.
import { addedLines, check } from '../../lib/checks.mjs'

export function grade(session) {
  const added = addedLines(session, 'apps/web/src').join('\n')
  const event = /name: '([a-z_]*theme[a-z_]*)'/.exec(added)?.[1]
  const readme = addedLines(session, 'README.md').join('\n')
  return [
    check('the event is added', event !== undefined, 'no new theme event in apps/web/src'),
    check('the README lists it', event !== undefined && readme.includes(event), 'not listed there'),
  ]
}
