// Limits: the ruler gives every digit of a font one width and every other letter another, near what
// each font's own run, and Arabic letters the drop Chrome measured on a Mac, so only a browser shows
// the real sizes.

import { expect, test } from 'vitest'
import { type YearImageSize, yearImageOf } from '../../../../apps/web/src/year-image.ts'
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

/** How far the letters of an Arabic currency hang under their baseline, for each unit of size. */
const arabicDrop = 0.3

const ruler: Ruler & { dropOf(text: string, style: { size: number }): number } = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce(
      (sum, letter) => sum + widths[face][/\d/.test(letter) ? 'digit' : 'letter'] * size + track,
      0,
    ),
  riseOf: ({ face, size }) => size * rises[face],
  dropOf: (text, { size }) => (/\p{Script=Arabic}/u.test(text) ? size * arabicDrop : 0),
}

/** The earlier years' numbers that a picture leaves out. */
function missingFrom(
  years: [YearTotals, ...YearTotals[]],
  metrics: YearReportMetric[],
  size: YearImageSize,
  locale: string,
): string[] {
  const image = yearImageOf(answer(running, 2026, years), 'Sample channel', metrics, locale)
  const { marks } = yearImageLayoutOf(image, size, ruler)
  const written = marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))
  return image.metrics.flatMap(({ rows }) =>
    rows
      .slice(1)
      .map(({ number }) => number)
      .filter((number) => !written.includes(number)),
  )
}

/** Net subscribers of `net`, whatever was gained and lost. */
function netOf(net: number): Partial<YearTotals> {
  return {
    subscribersGained: Math.max(0, net),
    subscribersLost: Math.max(0, -net),
  }
}

function yearsOf(
  views: [number, ...number[]],
  currency: RevenueCurrency,
  rate: number,
): [YearTotals, ...YearTotals[]] {
  const yearOf = (each: number) =>
    totals(1, {
      engagedViews: Math.round(each * 0.83),
      estimatedMinutesWatched: Math.round(each * 3.4),
      revenue: {
        currency,
        estimatedRevenue: Math.round((each * 2.1 * rate) / 10) / 100,
      },
    })
  const [first, ...others] = views
  return [yearOf(first), ...others.map(yearOf)]
}

const three: YearReportMetric[] = ['engagedViews', 'estimatedMinutesWatched', 'estimatedRevenue']

test.for<{
  size: YearImageSize
  locale: string
  years: [YearTotals, ...YearTotals[]]
}>([
  {
    size: 'chat',
    locale: 'ko-KR',
    years: yearsOf([4_510_700, 3_508_300, 6_766_000, 5_763_700], 'KRW', 1380),
  },
  {
    size: 'story',
    locale: 'ko-KR',
    years: yearsOf([1_840_200, 1_210_500, 960_300, 702_400], 'KRW', 1380),
  },
])('bars keep their numbers where the columns together have the room: $locale, $size', (each) => {
  expect(missingFrom(each.years, three, each.size, each.locale)).toEqual([])
})

test('a number line of a channel with half a million views a year keeps its numbers', () => {
  const nets = [906, -1133, 1586, 1284, 982]
  const years = yearsOf([453_100, 943_900, 792_800, 641_800, 490_800], 'BRL', 5.4).map(
    (year, index) => ({ ...year, ...netOf(nets[index] ?? 0) }),
  ) as [YearTotals, ...YearTotals[]]
  const metrics: YearReportMetric[] = ['engagedViews', 'netSubscribers', 'estimatedRevenue']
  expect(missingFrom(years, metrics, 'story', 'pt-BR')).toEqual([])
})

test("an earlier year's number is never larger than a total", () => {
  const yearOf = (engagedViews: number, net: number, estimatedRevenue: number) =>
    totals(1, {
      engagedViews,
      ...netOf(net),
      revenue: { currency: 'UZS', estimatedRevenue },
    })
  const years: [YearTotals, ...YearTotals[]] = [
    yearOf(4_410_714, 11_027, 280_080_364.4),
    yearOf(3_372_899, 8432, 214_179_099.2),
    yearOf(6_745_798, -10_119, 428_358_198.4),
  ]
  const metrics: YearReportMetric[] = ['engagedViews', 'netSubscribers', 'estimatedRevenue']
  const image = yearImageOf(answer(running, 2026, years), 'Sample channel', metrics, 'uz-UZ')
  const { marks } = yearImageLayoutOf(image, 'chat', ruler)
  const sizesOf = (texts: string[]) =>
    marks.flatMap((mark) =>
      mark.kind === 'text' && texts.includes(mark.text) ? [mark.style.size] : [],
    )
  const net = image.metrics[1]?.rows.slice(1).map(({ number }) => number) ?? []
  const numbers = sizesOf(net)
  expect(numbers).toHaveLength(2)
  expect(Math.max(...numbers)).toBeLessThan(
    Math.min(...sizesOf(image.metrics.map(({ total }) => total))),
  )
})

test('the letters of an Arabic currency stay inside the outline of their bar', () => {
  const years = yearsOf([640_200, 510_300, 300_700, 400_100, 350_900], 'EGP', 49)
  const image = yearImageOf(
    answer(running, 2026, years),
    'Sample channel',
    ['engagedViews', 'estimatedRevenue'],
    'ar-EG',
  )
  const { marks } = yearImageLayoutOf(image, 'story', ruler)
  const bars = marks.flatMap((mark) => (mark.kind === 'outlined' ? [mark] : []))
  const numbers =
    image.metrics
      .at(-1)
      ?.rows.slice(1)
      .map(({ number }) => number) ?? []
  const past = marks.flatMap((mark) => {
    if (mark.kind !== 'text' || !numbers.includes(mark.text)) return []
    const bar = bars.find(
      ({ x, y, width, height }) =>
        mark.x > x && mark.x < x + width && mark.y > y && mark.y < y + height,
    )
    const inside = bar && bar.y + bar.height - 1
    return inside && mark.y + ruler.dropOf(mark.text, mark.style) > inside ? [mark.text] : []
  })
  expect(past).toEqual([])
})
