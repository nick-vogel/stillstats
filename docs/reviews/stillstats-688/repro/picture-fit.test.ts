// Limits: the ruler adds up each letter's own advance and leaves out kerning, so a text here can run
// a percent or so wider or narrower than Chrome draws it.

import { expect, test } from 'vitest'
import { yearImageOf } from '../../../../apps/web/src/year-image.ts'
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

/** Each letter's advance at a size of 1, measured from the app's own fonts in Chrome on 2026-12-25. */
const advances: Record<'display' | 'body', [number, string][]> = {
  display: [
    [0.191, ' '],
    [0.22, '.,:'],
    [0.244, 'ijl'],
    [0.252, 'I'],
    [0.33, '()-'],
    [0.339, '1'],
    [0.363, 'f'],
    [0.404, 't'],
    [0.418, '+'],
    [0.425, '/'],
    [0.439, '−'],
    [0.472, 'r'],
    [0.485, 's'],
    [0.5, 'z'],
    [0.506, '–'],
    [0.515, '7'],
    [0.518, 'ac'],
    [0.53, 'g'],
    [0.535, 'ev'],
    [0.542, 'x'],
    [0.546, 'y'],
    [0.548, 'L'],
    [0.551, 'o'],
    [0.555, 'hnu'],
    [0.558, 'k'],
    [0.56, 'F'],
    [0.561, 'd'],
    [0.565, 'bpq'],
    [0.571, 'T'],
    [0.58, 'E'],
    [0.587, 'JZ'],
    [0.609, '8'],
    [0.615, '2'],
    [0.621, '36'],
    [0.624, '9'],
    [0.626, 'P'],
    [0.628, '5'],
    [0.629, 'S4'],
    [0.646, 'B$'],
    [0.647, '…'],
    [0.655, 'R'],
    [0.656, 'K'],
    [0.66, 'U'],
    [0.664, 'Y'],
    [0.669, 'V'],
    [0.67, 'X'],
    [0.675, '0€'],
    [0.68, 'HN'],
    [0.682, 'D'],
    [0.692, 'C'],
    [0.696, 'A'],
    [0.72, 'G'],
    [0.744, 'OQ'],
    [0.783, 'w'],
    [0.83, 'M'],
    [0.841, 'm'],
    [0.85, '%'],
    [0.974, 'W'],
  ],
  body: [
    [0.196, ' '],
    [0.236, 'ijl.,:'],
    [0.258, 'I'],
    [0.286, 'f'],
    [0.316, 't'],
    [0.333, '()'],
    [0.35, '/'],
    [0.383, 'r'],
    [0.396, '-'],
    [0.5, '–'],
    [0.508, 'z'],
    [0.523, 's'],
    [0.531, 'v'],
    [0.534, 'x'],
    [0.539, 'k'],
    [0.54, 'Jy'],
    [0.544, 'L'],
    [0.554, 'c'],
    [0.572, 'u'],
    [0.576, 'Faeo0123456789$€+−'],
    [0.578, 'hn'],
    [0.581, 'bd'],
    [0.582, 'gpq'],
    [0.584, 'E'],
    [0.61, 'P'],
    [0.611, 'S'],
    [0.618, 'Z'],
    [0.619, 'Y'],
    [0.623, 'T'],
    [0.63, 'R'],
    [0.635, 'B'],
    [0.638, 'K'],
    [0.655, 'X'],
    [0.685, 'U'],
    [0.686, 'C'],
    [0.688, 'AV'],
    [0.7, 'HN'],
    [0.701, 'D'],
    [0.706, 'G'],
    [0.742, '…'],
    [0.751, 'OQ'],
    [0.796, '%'],
    [0.83, 'w'],
    [0.872, 'M'],
    [0.873, 'm'],
    [1.052, 'W'],
  ],
}

function advanceOf(face: 'display' | 'body' | 'mono', letter: string): number {
  if (face === 'mono') return 0.6
  return advances[face].find(([, letters]) => letters.includes(letter))?.[0] ?? 0.6
}

const ruler: Ruler = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce((sum, letter) => sum + advanceOf(face, letter) * size + track, 0),
  riseOf: ({ size }) => size * 0.68,
}

function textsOf(
  years: [YearTotals, ...Year[]],
  metrics: YearReportMetric[],
  { locale = 'en-US', creationDay = '2019-03-01' } = {},
): TextMark[] {
  const report = answer({ ...running, creationDay }, 2026, years)
  const image = yearImageOf(report, 'Sample channel', metrics, locale)
  return yearImageLayoutOf(image, 'chat', ruler)
    .marks.filter((mark) => mark.kind === 'text')
    .filter(({ within }) => !within)
}

const withAverage: YearReportMetric[] = ['engagedViews', 'averageViewDuration', 'estimatedRevenue']

test.for([
  { locale: 'en-US', views: 18_000_000, before: 14_000_000, revenue: 62_345.67, last: 48_210.4 },
  { locale: 'en-GB', views: 1_900_000, before: 1_500_000, revenue: 6_789.1, last: 5_321.4 },
  { locale: 'fr-FR', views: 190_000, before: 150_000, revenue: 678.9, last: 532.1 },
])('no metric name is cut in a chat picture of three: $locale', (row) => {
  const texts = textsOf(
    [
      totals(1, {
        engagedViews: row.views,
        averageViewDuration: 245,
        revenue: dollars(row.revenue),
      }),
      totals(1, { engagedViews: row.before, averageViewDuration: 231, revenue: dollars(row.last) }),
    ],
    withAverage,
    { locale: row.locale },
  )
  expect(texts.map(({ text }) => text).filter((text) => text.includes('…'))).toEqual([])
})

test('a total is never set smaller than the 9 units of the small print', () => {
  const texts = textsOf(
    [
      totals(1, {
        engagedViews: 12_345_670,
        subscribersGained: 0,
        subscribersLost: 12_000,
        revenue: dollars(43_215.5),
      }),
      totals(1, {
        engagedViews: 9_876_540,
        subscribersGained: 13_000,
        subscribersLost: 0,
        revenue: dollars(37_902),
      }),
    ],
    ['engagedViews', 'netSubscribers', 'estimatedRevenue'],
  )
  const sizeOf = (total: string) =>
    texts.find(({ text, style }) => text === total && style.face === 'display')?.style.size
  expect(sizeOf('−12,000')).toBeGreaterThanOrEqual(9)
  expect(sizeOf('$43,215.50')).toBeGreaterThanOrEqual(9)
})

test('a year whose read was refused says so beside it', () => {
  const texts = textsOf(
    [
      totals(1, { engagedViews: 90_000_000, averageViewDuration: 245, revenue: dollars(315_000) }),
      totals(1, { engagedViews: 72_000_000, averageViewDuration: 231, revenue: dollars(252_000) }),
      { refusal: 'google_failed' },
    ],
    withAverage,
    { creationDay: '2024-05-12' },
  ).map(({ text }) => text)
  expect(texts).toContain('2024')
  expect(texts).toContain('Unavailable')
})
