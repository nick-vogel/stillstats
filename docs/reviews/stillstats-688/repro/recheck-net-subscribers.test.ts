// Limits: the ruler gives every digit of a font one width and every other letter another, near what
// each font's own run, so only Chrome shows the real widths.

import { expect, test } from 'vitest'
import { type YearImageSize, yearImageOf } from '../../../../apps/web/src/year-image.ts'
import {
  answer,
  dollars,
  running,
  totals,
  type Year,
} from '../../../../apps/web/src/year-image-fixture.ts'
import { yearImageLayoutOf } from '../../../../apps/web/src/year-image-layout.ts'
import type { Ruler, TextMark } from '../../../../apps/web/src/year-image-text.ts'
import type { YearReportMetric, YearTotals } from '../../../../packages/api-types/src/index.ts'

const widths = {
  display: { digit: 0.62, letter: 0.5 },
  body: { digit: 0.52, letter: 0.47 },
  mono: { digit: 0.6, letter: 0.6 },
}

const ruler: Ruler = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce(
      (sum, letter) => sum + widths[face][/\d/.test(letter) ? 'digit' : 'letter'] * size + track,
      0,
    ),
  riseOf: ({ size }) => size * 0.68,
}

function marksOf(years: [YearTotals, ...Year[]], metrics: YearReportMetric[], size: YearImageSize) {
  const image = yearImageOf(answer(running, 2026, years), 'Sample channel', metrics, 'en-US')
  return yearImageLayoutOf(image, size, ruler).marks
}

function subscribers(net: number): Partial<YearTotals> {
  return { subscribersGained: Math.max(0, net), subscribersLost: Math.max(0, -net) }
}

test('a total held small by another metric stays beside zero, where it has room', () => {
  const marks = marksOf(
    [
      totals(1, { engagedViews: 11_316_659, ...subscribers(915), revenue: dollars(15_392_088) }),
      totals(1, { engagedViews: 9_876_540, ...subscribers(-610), revenue: dollars(14_390_200) }),
    ],
    ['engagedViews', 'netSubscribers', 'estimatedRevenue'],
    'story',
  )
  const total = marks.find((mark): mark is TextMark => mark.kind === 'text' && mark.text === '915')
  const zero = marks.find(({ kind }) => kind === 'zero')
  if (!total || zero?.kind !== 'zero') throw new Error('No total, or no line at zero')
  expect(total.x).toBeGreaterThan(zero.x)
})

test('a refused year says so where net subscribers put zero mid-column', () => {
  const marks = marksOf(
    [
      totals(1, { engagedViews: 379_077_126, likes: 19_510_422, ...subscribers(-48_011) }),
      totals(1, { engagedViews: 301_200_300, likes: 15_410_400, ...subscribers(51_200) }),
      { refusal: 'google_failed' },
    ],
    ['engagedViews', 'likes', 'netSubscribers'],
    'chat',
  )
  const words = marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))
  expect(words).toContain('2024')
  expect(words).toContain('Unavailable')
})
