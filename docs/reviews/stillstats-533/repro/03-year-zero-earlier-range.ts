// Proof for Finding 3: year-0000 custom ranges accepted by customRangeOfDays produce a malformed
// earlier date ("00-1-01-01") that crashes changeSwitchNameOf/dateTextOf with RangeError: Invalid
// time value, and daysInMonth(0, 2) maps year 0 to 1900 (returning 28 instead of 29).
//
// Run from repo root:
//   node docs/reviews/stillstats-533/repro/03-year-zero-earlier-range.ts
import assert from 'node:assert/strict'
import { changeSwitchDatesOf, changeSwitchNameOf } from '../../../../apps/web/src/card-change.ts'
import { customRangeOfDays, earlierRangeOf } from '../../../../packages/api-types/src/index.ts'

// 1. Year 0000 whole year is accepted by customRangeOfDays, so App renders ChangeSwitch with it.
const yearZero = customRangeOfDays('0000-01-01', '0000-12-31')
assert.equal(yearZero.ok, true)

const earlierYear = earlierRangeOf('custom', { from: '0000-01-01', to: '0000-12-31' }, true)
console.log('earlierRangeOf(0000-01-01..0000-12-31):', earlierYear)
assert.equal(
  Number.isNaN(Date.parse(`${earlierYear.from}T00:00:00Z`)),
  false,
  `earlier.from "${earlierYear.from}" is not a valid ISO date`,
)
assert.equal(
  earlierYear.to.startsWith('-000001-'),
  true,
  `earlier.to "${earlierYear.to}" must stay in year -1, not roll into 0000`,
)

// Must not throw RangeError: Invalid time value when ChangeSwitch renders before bounds arrive.
const switchName = changeSwitchNameOf(
  { window: 'custom', range: { from: '0000-01-01', to: '0000-12-31' } },
  null,
  true,
  'en-GB',
)
const switchDates = changeSwitchDatesOf(
  { window: 'custom', range: { from: '0000-01-01', to: '0000-12-31' } },
  null,
  true,
  'en-GB',
)
assert.ok(switchName && switchDates)

// 2. Year 0000 is a leap year (29 days in February), so 0000-02-01..0000-02-29 is a whole month.
const febZero = earlierRangeOf('custom', { from: '0000-02-01', to: '0000-02-29' }, true)
console.log('earlierRangeOf(0000-02-01..0000-02-29):', febZero)
assert.deepEqual(febZero, {
  from: '0000-01-01',
  to: '0000-01-31',
  match: { by: 'month' },
})
