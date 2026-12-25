// Limits: this ruler gives each font one width a digit and one a letter, as
// apps/web/src/year-image-layout.test.ts does. The same reports broke in Chrome with the app's fonts.
import type { YearReportMetric, YearTotals } from '@creator-analytics/api-types'
import { expect, test } from 'vitest'
import { type YearImageSize, yearImageOf } from '../../../../apps/web/src/year-image.ts'
import { answer, dollars, totals, type Year } from '../../../../apps/web/src/year-image-fixture.ts'
import { yearImageLayoutOf } from '../../../../apps/web/src/year-image-layout.ts'
import type { Ruler } from '../../../../apps/web/src/year-image-text.ts'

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
  riseOf: ({ size }) => size * 0.72,
}

function textsOf(
  years: [YearTotals, ...Year[]],
  creationDay: string,
  metrics: YearReportMetric[],
  size: YearImageSize,
): string {
  const report = answer({ lastProcessedDay: '2026-09-30', creationDay }, 2026, years)
  const image = yearImageOf(report, 'Sample channel', metrics, 'en-US')
  return yearImageLayoutOf(image, size, ruler)
    .marks.filter((mark) => mark.kind === 'text')
    .map(({ text }) => text)
    .join(' ')
}

const net = (gained: number, lost: number) => ({ subscribersGained: gained, subscribersLost: lost })

test('a label is never cut beside two long changes', () => {
  const written = textsOf(
    [
      totals(100, {
        engagedViews: 10_143_610,
        averageViewDuration: 369,
        revenue: dollars(18_095.3),
      }),
      totals(100, {
        engagedViews: 25_957_720,
        averageViewDuration: 838,
        revenue: dollars(31_253.4),
      }),
    ],
    '2010-01-01',
    ['engagedViews', 'averageViewDuration', 'estimatedRevenue'],
    'chat',
  )
  expect(written).toContain('Average view duration')
})

test.for(['chat', 'story'] as const)(
  'a year the channel started in says its days when no year is above zero: %s',
  (size) => {
    const years: [YearTotals, ...Year[]] = [totals(1, net(7, 8)), totals(1, net(1, 1))]
    expect(textsOf(years, '2025-03-12', ['netSubscribers'], size)).toContain('203 of 273 days')
  },
)

test('a refused year says so beside net subscribers on both sides of zero', () => {
  const written = textsOf(
    [
      totals(1, net(14, 4)),
      totals(1, net(8, 13)),
      { refusal: 'google_failed' },
      totals(2, net(9, 4)),
    ],
    '2010-01-01',
    ['engagedViews', 'estimatedMinutesWatched', 'netSubscribers'],
    'chat',
  )
  expect(written).toContain('Unavailable')
})
