import { expect, test } from 'vitest'
import { yearHeadOf } from '../../../../apps/web/src/year-report.ts'

const bounds = { lastProcessedDay: '2026-10-13', creationDay: '2019-03-01' }

/** The text with every script's digits written 0 to 9. */
function latinDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (digit) => {
    let zero = digit.codePointAt(0) ?? 0
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1
    return String(((digit.codePointAt(0) ?? 0) - zero) % 10)
  })
}

test.for(['en-US', 'ar-EG', 'ja-JP', 'th-TH', 'fa-IR'])(
  'the heading and the compared line name the picked year and the one before it in %s',
  (locale) => {
    const { name, compared } = yearHeadOf(2026, bounds, locale)
    expect(latinDigits(name)).toContain('2026')
    expect(latinDigits(compared)).toContain('2025')
  },
)
