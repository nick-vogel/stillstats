// Limits: the ruler gives every digit of a font one width and every other letter another, near what
// each font's own run, so only a browser shows the real sizes.

import { expect, test } from 'vitest'
import { yearImageOf } from '../../../../apps/web/src/year-image.ts'
import { answer, running, totals } from '../../../../apps/web/src/year-image-fixture.ts'
import { yearImageLayoutOf } from '../../../../apps/web/src/year-image-layout.ts'
import type { Ruler } from '../../../../apps/web/src/year-image-text.ts'
import type {
  RevenueCurrency,
  YearReportMetric,
  YearTotals,
} from '../../../../packages/api-types/src/index.ts'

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

type Figures = [engagedViews: number, more: number, revenue: number]

test.for<{
  locale: string
  currency: RevenueCurrency
  second: 'views' | 'estimatedMinutesWatched'
  years: [Figures, ...Figures[]]
}>([
  {
    locale: 'en-US',
    currency: 'USD',
    second: 'views',
    years: [
      [53_154_204, 63_785_045, 145_436.87],
      [51_949_785, 62_339_742, 58_171.93],
      [99_593_865, 119_512_638, 547_423.1],
    ],
  },
  {
    locale: 'ko-KR',
    currency: 'KRW',
    second: 'estimatedMinutesWatched',
    years: [
      [2_788_580, 5_377_122, 20_151_354],
      [2_796_021, 11_442_462, 20_860_047],
      [1_478_669, 1_481_940, 5_235_114],
      [8_195_572, 44_932_320, 50_968_818],
      [7_174_867, 19_457_460, 24_524_499],
    ],
  },
])('a chat with room for every change on one line breaks none: $currency', (each) => {
  const [now, ...before] = each.years.map(([engagedViews, more, estimatedRevenue]) =>
    totals(1, {
      engagedViews,
      [each.second]: more,
      revenue: { currency: each.currency, estimatedRevenue },
    }),
  ) as [YearTotals, ...YearTotals[]]
  const metrics: YearReportMetric[] = ['engagedViews', each.second, 'estimatedRevenue']
  const report = answer(running, 2026, [now, ...before])
  const image = yearImageOf(report, 'Sample channel', metrics, each.locale)
  const { marks } = yearImageLayoutOf(image, 'chat', ruler)
  const written = marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))
  const numbers = image.metrics.flatMap(({ rows }) => rows.slice(1).map(({ number }) => number))
  expect(written).toEqual(expect.arrayContaining(numbers))
  expect(written).toEqual(expect.arrayContaining(image.metrics.map(({ change }) => change?.text)))
})
