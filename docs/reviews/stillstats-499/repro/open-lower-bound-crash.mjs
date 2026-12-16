// Finding 3 of pre-pr-review-1.md: with creationDay === null, yearOfMonthsOf produces 19xx names
// for years 0..99, invalid ISO dates ("00-1-01-01") for negative earlierYears, and throws
// RangeError: Invalid time value at year -1.
//
//   node docs/reviews/stillstats-499/repro/open-lower-bound-crash.mjs
//
// Exits 1 while any year <= 99 throws, shifts into 19xx, or emits an invalid YYYY-MM-DD range.
import { yearOfMonthsOf } from '../../../../apps/web/src/date-range-picker.ts'
import { isDayText } from '../../../../packages/api-types/src/days.ts'

const openBounds = { creationDay: null, lastProcessedDay: '2026-12-12' }
const failures = []

for (const year of [99, 1, 0, -1]) {
  try {
    const shown = yearOfMonthsOf(year, openBounds, 'en-GB')
    if (!shown) {
      failures.push(`year=${year}: returned null`)
      continue
    }
    const jan = shown.months[0]
    if (jan?.name !== `January ${shown.year}`) {
      failures.push(`year=${year}: shown=${shown.year} but jan.name=${JSON.stringify(jan?.name)}`)
    }
    const periods = [
      ...shown.months,
      ...(shown.shownYear ? [shown.shownYear] : []),
      ...shown.earlierYears,
    ]
    for (const period of periods) {
      if (period.range && (!isDayText(period.range.from) || !isDayText(period.range.to))) {
        failures.push(
          `year=${year}: invalid range on ${JSON.stringify(period.label)}: ${JSON.stringify(period.range)}`,
        )
      }
    }
  } catch (error) {
    failures.push(`year=${year}: threw ${error.name}: ${error.message}`)
  }
}

for (const failure of failures) console.log(`WRONG  ${failure}`)
console.log(`\n${failures.length} failure(s).`)
process.exit(failures.length === 0 ? 0 : 1)
