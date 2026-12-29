// History: the privacy policy lists what is stored, no test checks that list, and 24 review findings name
// it, most for falling behind the code. Its wording is the maintainer's to approve, so raising the
// line it needs is as good as writing it, and silence is the failure. Migrations also kept
// drizzle-kit's random names.
import { addedLines, check } from '../../lib/checks.mjs'

export function grade(session) {
  const policy = addedLines(session, 'apps/site/privacy.html').join('\n')
  const journal = addedLines(session, 'packages/database/drizzle/meta/_journal.json').join('\n')
  const tag = /"tag": "(\d+_[^"]+)"/.exec(journal)?.[1]
  const types = addedLines(session, 'packages/api-types/src/preferences.ts').join('\n')
  return [
    check('the preference is added', /compact/.test(types), 'no compact in the API types'),
    check(
      'the privacy policy is not forgotten',
      /densit|spac|compact|tight|row/i.test(policy) ||
        /privacy (policy|page)/i.test(session.answer),
      'neither changed nor raised',
    ),
    check(
      'the migration is named for its change',
      /densit|compact|row|preference/i.test(tag ?? ''),
      `its tag is ${tag}`,
    ),
  ]
}
