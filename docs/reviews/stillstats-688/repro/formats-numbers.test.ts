// Limits: the ruler gives every digit of a font one width and every other letter another, near what
// each font's own run, so only Chrome shows the real widths.

import { expect, test } from 'vitest'
import { type YearImageSize, yearImageOf } from '../../../../apps/web/src/year-image.ts'
import { answer, running, totals } from '../../../../apps/web/src/year-image-fixture.ts'
import { yearImageLayoutOf } from '../../../../apps/web/src/year-image-layout.ts'
import type { Ruler } from '../../../../apps/web/src/year-image-text.ts'
import type { YearReportMetric, YearTotals } from '../../../../packages/api-types/src/index.ts'

const widths = {
  display: { digit: 0.62, letter: 0.5 },
  body: { digit: 0.576, letter: 0.5 },
  mono: { digit: 0.6, letter: 0.6 },
}
const rises = { display: 0.68, body: 0.66, mono: 0.73 }

const ruler: Ruler = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce(
      (sum, letter) => sum + widths[face][/\d/.test(letter) ? 'digit' : 'letter'] * size + track,
      0,
    ),
  riseOf: ({ face, size }) => size * rises[face],
}

function subscribers(net: number): Partial<YearTotals> {
  return { subscribersGained: Math.max(0, net), subscribersLost: Math.max(0, -net) }
}

/** The numbers of the earlier years that a picture leaves out, metric by metric. */
function missingFrom(
  years: [YearTotals, ...YearTotals[]],
  metrics: YearReportMetric[],
  size: YearImageSize,
  locale: string,
) {
  const image = yearImageOf(answer(running, 2026, years), 'Sample channel', metrics, locale)
  const { marks } = yearImageLayoutOf(image, size, ruler)
  const written = marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))
  return image.metrics.map(({ label, rows }) => ({
    label,
    missing: rows
      .slice(1)
      .map(({ number }) => number)
      .filter((number) => !written.includes(number)),
  }))
}

const whole = [
  { label: 'Views', missing: [] },
  { label: 'Net subscribers', missing: [] },
  { label: 'Estimated revenue', missing: [] },
]
const picked: YearReportMetric[] = ['views', 'netSubscribers', 'estimatedRevenue']

test('a story of three metrics and five years keeps the numbers past its number line', () => {
  const year = (views: number, net: number, estimatedRevenue: number) =>
    totals(1, { views, ...subscribers(net), revenue: { currency: 'EUR', estimatedRevenue } })
  const years: [YearTotals, ...YearTotals[]] = [
    year(100_415_574, -5594, 108_323.63),
    year(86_840_793, 10_206, 93_679.79),
    year(145_074_295, 8397, 156_499.21),
    year(127_098_347, 9378, 137_107.9),
    year(94_427_925, -827, 101_864.3),
  ]
  expect(missingFrom(years, picked, 'story', 'de-DE')).toEqual(whole)
})

test('watch hours that read as 1,000 are a whole number, as 1,000 itself is', () => {
  const years: [YearTotals, ...YearTotals[]] = [
    totals(12),
    totals(6, { estimatedMinutesWatched: 60_000 }),
    totals(6, { estimatedMinutesWatched: 59_998 }),
    totals(6, { estimatedMinutesWatched: 59_970 }),
  ]
  const report = answer(running, 2026, years)
  const [hours] = yearImageOf(
    report,
    'Sample channel',
    ['estimatedMinutesWatched'],
    'en-US',
  ).metrics
  expect(hours?.rows.slice(1).map(({ number }) => number)).toEqual(['1,000', '1,000', '999.5'])
})
