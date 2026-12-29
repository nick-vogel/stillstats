// Limits: the ruler gives every digit of a font one width and every other letter another, near what
// each font's own run, so only a browser shows the real sizes.

import { expect, test } from 'vitest'
import { yearImageOf } from '../../../../apps/web/src/year-image.ts'
import { answer, running, totals } from '../../../../apps/web/src/year-image-fixture.ts'
import { yearImageLayoutOf } from '../../../../apps/web/src/year-image-layout.ts'
import type { Ruler } from '../../../../apps/web/src/year-image-text.ts'
import type { RevenueCurrency, YearReportMetric } from '../../../../packages/api-types/src/index.ts'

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

const metrics: YearReportMetric[] = ['engagedViews', 'estimatedMinutesWatched', 'estimatedRevenue']

test.for<{ currency: string; amounts: [number, number] }>([
  { currency: 'IDR', amounts: [20_467_840, -1_928_000] },
  { currency: 'UZS', amounts: [16_118_424, -1_518_300] },
])(
  'a story of three metrics keeps the year of revenue below zero: $currency',
  ({ currency, amounts: [now, before] }) => {
    const yearOf = (scale: number, estimatedRevenue: number) =>
      totals(scale, { revenue: { currency: currency as RevenueCurrency, estimatedRevenue } })
    const report = answer(running, 2026, [yearOf(30, now), yearOf(27, before)])
    const image = yearImageOf(report, 'Sample channel', metrics, 'en-US')
    const { marks } = yearImageLayoutOf(image, 'story', ruler)
    const written = marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))
    const numbers = image.metrics.flatMap(({ rows }) => rows.slice(1).map(({ number }) => number))
    expect(numbers.filter((number) => !written.includes(number))).toEqual([])
  },
)
