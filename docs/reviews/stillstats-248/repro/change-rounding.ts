// Adversarial repro for stillstats#248, Issue 3. Run from the repo root:
//   node docs/reviews/stillstats-248/repro/change-rounding.ts
// It exits 1 while a difference that the card's own unit writes as zero still carries a sign or
// reads as a rise or a fall, and 0 once it does not.
import {
  changeLineOf,
  revenueChangeOf,
  watchHoursChangeOf,
} from '../../../../apps/web/src/card-change.ts'

const days = { from: '2026-08-10', to: '2026-09-06' }
const earlierOf = (estimatedMinutesWatched: number, estimatedRevenue: number) => ({
  ...days,
  totals: {
    engagedViews: 0,
    views: 0,
    estimatedMinutesWatched,
    subscribersGained: 0,
    averageViewDuration: 0,
    revenue: { estimatedRevenue, currency: 'USD' as const },
  },
})

const cases = [
  [
    'watch hours, 11 minutes against 10',
    changeLineOf(earlierOf(10, 0), watchHoursChangeOf(11), 'en-US'),
  ],
  [
    'watch hours, 598 minutes against 600',
    changeLineOf(earlierOf(600, 0), watchHoursChangeOf(598), 'en-US'),
  ],
  [
    'watch hours, 2 minutes against none',
    changeLineOf(earlierOf(0, 0), watchHoursChangeOf(2), 'en-US'),
  ],
  [
    'revenue, 12.344 against 12.341',
    changeLineOf(earlierOf(0, 12.341), revenueChangeOf(12.344, 'USD'), 'en-US'),
  ],
] as const

let failures = 0
for (const [name, line] of cases) {
  const signed = /^[+−]/.test(line.text)
  const risesOrFalls = /^(Up|Down) | (more|less|fewer) than /.test(line.spoken)
  if (signed || risesOrFalls) failures += 1
  console.log(
    `${signed || risesOrFalls ? 'FAIL' : 'ok  '} ${name}: "${line.text}" / "${line.spoken}"`,
  )
}
process.exit(failures === 0 ? 0 : 1)
