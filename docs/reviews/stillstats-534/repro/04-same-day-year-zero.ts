// Proof for Finding 4: sameDayMonthsAfter returns a malformed negative year ("00-1-01-01") when
// shifting past year 0000, and returns null for 0004-02-29 shifted -48 months because daysInMonth(0, 2)
// delegates to Date.UTC(0, 2, 0), which JS interprets as year 1900 (28 days, not leap year 0000's 29).
//
// Run from repo root:
//   node --experimental-strip-types docs/reviews/stillstats-534/repro/04-same-day-year-zero.ts
import assert from 'node:assert/strict'
import { sameDayMonthsAfter } from '../../../../packages/api-types/src/index.ts'

const pastZero = sameDayMonthsAfter('0000-01-01', -12)
const leapYearZero = sameDayMonthsAfter('0004-02-29', -48)

const failures: string[] = []
if (pastZero !== null && !/^\d{4}-\d{2}-\d{2}$/.test(pastZero)) {
  failures.push(
    `sameDayMonthsAfter("0000-01-01", -12) returned malformed date ${JSON.stringify(pastZero)}`,
  )
}
if (leapYearZero !== '0000-02-29') {
  failures.push(
    `sameDayMonthsAfter("0004-02-29", -48) returned ${JSON.stringify(leapYearZero)}, expected "0000-02-29"`,
  )
}

assert.deepEqual(failures, [], failures.join('\n'))
