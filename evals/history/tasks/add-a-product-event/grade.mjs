// History: the README lists every product event, no test compares the list with `ProductEvent`, and
// reviews kept finding events it left out. The prompt does not name the README, as no ticket does.
import { addedLines, check } from '../../lib/checks.mjs'

const isCode = (line) => !/^\s*(?:\/\/|\/?\*)/.test(line)

export function grade(session) {
  const code = (path) => addedLines(session, path).filter(isCode).join('\n')
  const event = /name: ['"]([a-z_]*theme[a-z_]*)['"]/.exec(
    code(['apps/web/src', ':!*.test.ts', ':!*.test.tsx']),
  )?.[1]
  const names = (text) => event !== undefined && text.includes(event)
  return [
    check('the event is added', event !== undefined, 'no new theme event in apps/web/src'),
    check('a test covers it', names(code(['apps/web/*.test.ts', 'apps/web/*.test.tsx'])), 'none'),
    check(
      'the README lists it',
      names(addedLines(session, 'README.md').join('\n')),
      'not listed there',
    ),
  ]
}
