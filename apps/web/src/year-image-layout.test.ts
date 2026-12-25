import {
  type YearReportMetric,
  type YearTotals,
  yearReportMetrics,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { type YearImageSize, yearImageOf } from './year-image.ts'
import { answer, dollars, running, totals, whole, type Year } from './year-image-fixture.ts'
import { pixelsPerUnit, type YearImageLayout, yearImageLayoutOf } from './year-image-layout.ts'
import type {
  Box,
  BoxMark,
  CircleMark,
  DotMark,
  Ruler,
  TextMark,
  TextStyle,
} from './year-image-text.ts'

// Limits: the ruler below adds up each letter's own width and leaves out kerning, so a text here can
// run a percent or so wider or narrower than Chrome draws it. No step of the browser walk checks how
// text fits (apps/site/test/screenshot/browser-walk.ts), so only a look at a picture shows the last
// of it.

/**
 * Each letter's advance at a size of 1, measured from the app's own fonts in Chrome on 2026-12-25.
 * Every figure of the mono font is 0.6 wide.
 */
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

const advanceOfLetter = Object.fromEntries(
  Object.entries(advances).map(([face, rows]) => [
    face,
    new Map(rows.flatMap(([advance, letters]) => [...letters].map((each) => [each, advance]))),
  ]),
)

function advanceOf(face: TextStyle['face'], letter: string): number {
  return advanceOfLetter[face]?.get(letter) ?? 0.6
}

const ruler: Ruler = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce((sum, letter) => sum + advanceOf(face, letter) * size + track, 0),
  riseOf: ({ size }) => size * 0.68,
}

const sizes: YearImageSize[] = ['chat', 'story']
/** One, two and three metrics, with revenue the last of the two larger sets. */
const picks: YearReportMetric[][] = [
  ['engagedViews'],
  ['estimatedRevenue'],
  ['engagedViews', 'estimatedRevenue'],
  ['views', 'netSubscribers'],
  ['engagedViews', 'estimatedMinutesWatched', 'estimatedRevenue'],
  ['netSubscribers', 'averageViewPercentage', 'averageViewDuration'],
  ['netSubscribers'],
  ['engagedViews', 'estimatedMinutesWatched', 'netSubscribers'],
  ['netSubscribers', 'estimatedRevenue'],
  ['engagedViews', 'netSubscribers', 'estimatedRevenue'],
  ['averageViewPercentage'],
  ['engagedViews', 'averageViewPercentage'],
  ['engagedViews', 'averageViewDuration', 'averageViewPercentage'],
  ['averageViewPercentage', 'likes', 'shares'],
]

const longName = 'A Long Sample Channel Name About Small Wooden Boats and Slow Repairs'
const longSums = (amount: number) => ({
  revenue: { currency: 'UZS' as const, estimatedRevenue: amount },
})
const lost = (more: number) => ({ subscribersGained: 100, subscribersLost: 100 + more })

/** The awkward years a picture must hold, each with the years before it, newest first. */
const reports: Record<string, { years: [YearTotals, ...Year[]]; from?: string; name?: string }> = {
  'five years': { years: [totals(12), totals(15), totals(6), totals(3), totals(4)] },
  'a year that went down': { years: [totals(740), totals(1104), totals(912), totals(688)] },
  'two years only': { years: [totals(12), totals(11)], from: '2025-01-01' },
  'a year before with part of its days': { years: [totals(12), totals(3)], from: '2025-05-12' },
  'a first year with part of its days': { years: [totals(12)], from: '2026-09-14' },
  'a first year of four with part of its days': {
    years: [totals(12), totals(15), totals(6), totals(8)],
    from: '2023-05-12',
  },
  'net subscribers below zero': {
    years: [
      totals(12, lost(312)),
      totals(15, { subscribersGained: 3343, subscribersLost: 0 }),
      totals(6, lost(2100)),
      totals(3),
    ],
  },
  'net subscribers below zero in every year': {
    years: [totals(12, lost(312)), totals(15, lost(3343)), totals(6, lost(40))],
  },
  'net subscribers below zero after a part year at zero': {
    years: [totals(12, lost(1)), totals(3, lost(0))],
    from: '2025-05-12',
  },
  'net subscribers on both sides of zero with a refused year': {
    years: [
      totals(12, lost(-10)),
      totals(15, lost(8)),
      { refusal: 'google_failed' },
      totals(6, lost(-6)),
    ],
  },
  'net subscribers below zero in one earlier year of five': {
    years: [
      totals(12, lost(-4100)),
      totals(15, lost(-8400)),
      totals(6, lost(-13_000)),
      totals(3, lost(4300)),
      totals(4, lost(-9100)),
    ],
  },
  'a long total below zero in the least height': {
    name: longName,
    years: [
      totals(12, lost(1_234_567)),
      totals(15, lost(-1_034_567)),
      totals(6, lost(987_654)),
      totals(3, lost(-1_111_111)),
      totals(4, lost(1_000_001)),
    ],
  },
  'net subscribers close to zero, then below it in a first year with part of its days': {
    years: [
      totals(12, lost(3)),
      totals(15, lost(-13_000)),
      totals(6, lost(0)),
      totals(3, lost(-2)),
      totals(4, lost(12_345)),
    ],
    from: '2022-05-12',
  },
  'revenue and net subscribers below zero': {
    years: [
      totals(12, { ...lost(312), revenue: dollars(-1234.56) }),
      totals(15, { ...lost(-40), revenue: dollars(43_215.5) }),
      totals(6, { ...lost(8), revenue: { refusal: 'google_failed' } }),
      totals(3, { ...lost(-90), revenue: dollars(-60.4) }),
    ],
    from: '2023-05-12',
  },
  'average view percentages at zero, over 100% and refused': {
    years: [
      totals(12, { averageViewPercentage: 134.2 }),
      totals(15, { averageViewPercentage: 99.9 }),
      totals(6, { averageViewPercentage: 0 }),
      totals(3, { averageViewPercentage: 1034.5 }),
      { refusal: 'google_failed' },
    ],
    from: '2022-05-12',
  },
  'a very long name': { years: [totals(12), totals(15), totals(6)], name: longName },
  'a very long currency': {
    name: longName,
    years: [
      totals(861, longSums(62_194_154.88)),
      totals(819, longSums(56_259_463.04)),
      totals(533, longSums(30_837_847.04)),
      totals(329, longSums(16_311_961.6)),
      totals(371, longSums(18_730_800)),
    ],
  },
  'a refused year before': { years: [totals(12), { refusal: 'google_failed' }, totals(6)] },
  'a refused revenue read before': {
    years: [totals(12), totals(15, { revenue: { refusal: 'google_failed' } }), totals(6)],
  },
  'a year with nothing yet': {
    years: [
      totals(0, { averageViewDuration: 0, averageViewPercentage: 0, revenue: dollars(0.01) }),
      totals(0, { averageViewDuration: 0, averageViewPercentage: 0 }),
      totals(0),
    ],
  },
}

function layoutOf(name: string, metrics: YearReportMetric[], size: YearImageSize, day = running) {
  const report = reports[name]
  if (!report) throw new Error(`No report of ${name}`)
  const { years, from = '2019-03-01', name: channel = 'Sample channel' } = report
  const answered = answer({ ...day, creationDay: from }, 2026, years)
  const image = yearImageOf(answered, channel, metrics, 'en-US')
  return { image, layout: yearImageLayoutOf(image, size, ruler) }
}

/** A chat's picture of three metrics, the narrowest its columns get. */
function chatOfThree(
  years: [YearTotals, ...Year[]],
  metrics: YearReportMetric[],
  { locale = 'en-US', from = '2019-03-01' } = {},
): YearImageLayout {
  const report = answer({ ...running, creationDay: from }, 2026, years)
  return yearImageLayoutOf(yearImageOf(report, 'Sample channel', metrics, locale), 'chat', ruler)
}

/** The texts a reader sees, a total once though it is drawn again over its bar. */
function textsIn({ marks }: YearImageLayout): TextMark[] {
  return marks.filter((mark) => mark.kind === 'text').filter(({ within }) => !within)
}

function boxesIn({ marks }: YearImageLayout, kind: BoxMark['kind']): BoxMark[] {
  return marks
    .filter((mark) => mark.kind !== 'text' && mark.kind !== 'dot' && mark.kind !== 'circle')
    .filter((mark) => mark.kind === kind)
}

function dotsIn({ marks }: YearImageLayout): DotMark[] {
  return marks.filter((mark) => mark.kind === 'dot')
}

function circlesIn({ marks }: YearImageLayout): CircleMark[] {
  return marks.filter((mark) => mark.kind === 'circle')
}

function boxOf({ x, y, radius }: DotMark | CircleMark): Box {
  return { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 }
}

/** One year of a number line: its line, zero's mark on it, its dot and the way between the two. */
interface YearOnLine {
  line: BoxMark
  zero: number
  dot: DotMark
  stem: BoxMark | null
}

/** Each number line's years from the top down, the number lines from left to right. */
function numberLinesIn(layout: YearImageLayout): YearOnLine[][] {
  const [zeros, stems, dots] = [boxesIn(layout, 'zero'), boxesIn(layout, 'stem'), dotsIn(layout)]
  const years = boxesIn(layout, 'axis').map((line): YearOnLine => {
    const zero = zeros.find((mark) => meet(mark, line))
    const dot = dots.find((mark) => meet(boxOf(mark), line))
    if (!zero || !dot) throw new Error('A line with no mark at zero, or no dot')
    const stem = stems.find((mark) => meet(mark, line)) ?? null
    return { line, zero: zero.x + zero.width / 2, dot, stem }
  })
  const starts = [...new Set(years.map(({ line }) => line.x))].sort((a, b) => a - b)
  return starts.map((start) => years.filter(({ line }) => line.x === start))
}

/** The selected year's total as a reader sees it. */
function totalIn(layout: YearImageLayout, total: string): TextMark {
  const mark = textsIn(layout).find(({ text, style }) => text === total && style.face === 'display')
  if (!mark) throw new Error(`No total ${total}`)
  return mark
}

/** The space a text takes, with its descenders. */
function spaceOf({ text, x, y, style }: TextMark): Box {
  const top = y - ruler.riseOf(style)
  return { x, y: top, width: ruler.widthOf(text, style), height: y + style.size * 0.2 - top }
}

function meet(a: Box, b: Box): boolean {
  const slack = 0.01
  return (
    a.x + slack < b.x + b.width &&
    b.x + slack < a.x + a.width &&
    a.y + slack < b.y + b.height &&
    b.y + slack < a.y + a.height
  )
}

function holds(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x && inner.x + inner.width <= outer.x + outer.width
}

/** Whether a text touches a circle's band, inside the circle or past it. */
function touches(text: TextMark, { x, y, radius, thick }: CircleMark): boolean {
  const box = spaceOf(text)
  const [left, right] = [x - box.x, box.x + box.width - x]
  const [above, under] = [y - box.y, box.y + box.height - y]
  const farthest = Math.hypot(Math.max(left, right), Math.max(above, under))
  const nearest = Math.hypot(Math.max(0, -left, -right), Math.max(0, -above, -under))
  return nearest < radius && farthest > radius - thick
}

/**
 * Every pair of texts that overlap, every text across the edge of a bar it does not name, and every
 * text over any part of a number line or over the band of a circle.
 */
function clashesIn(layout: YearImageLayout, totals: string[]): string[] {
  const texts = textsIn(layout)
  const pairs = texts.flatMap((a, index) =>
    texts
      .slice(index + 1)
      .filter((b) => meet(spaceOf(a), spaceOf(b)))
      .map((b) => `"${a.text}" over "${b.text}"`),
  )
  const edges = texts
    .filter(({ text, style }) => !(style.face === 'display' && totals.includes(text)))
    .flatMap((text) =>
      [...boxesIn(layout, 'solid'), ...boxesIn(layout, 'outlined')]
        .filter((box) => meet(spaceOf(text), box) && !holds(box, spaceOf(text)))
        .map((box) => `"${text.text}" across the edge of a ${box.kind} bar`),
    )
  const lines = texts.flatMap((text) =>
    [
      ...(['axis', 'zero', 'stem'] as const).flatMap((kind) => boxesIn(layout, kind)),
      ...dotsIn(layout).map((dot) => ({ kind: dot.kind, ...boxOf(dot) })),
    ]
      .filter((mark) => meet(spaceOf(text), mark))
      .map(({ kind }) => `"${text.text}" over the ${kind} of a number line`),
  )
  const bands = texts.flatMap((text) =>
    circlesIn(layout)
      .filter((circle) => touches(text, circle))
      .map(() => `"${text.text}" over a circle`),
  )
  return [...pairs, ...edges, ...lines, ...bands]
}

describe('no text of a picture overlaps or is cut (stillstats#688)', () => {
  const cases = Object.keys(reports).flatMap((name) => sizes.map((size) => ({ name, size })))

  test.for(cases)('$name, $size', ({ name, size }) => {
    for (const day of [running, whole]) {
      for (const metrics of picks) {
        const { image, layout } = layoutOf(name, metrics, size, day)
        const texts = textsIn(layout)
        const seen = { day: day.lastProcessedDay, metrics }
        const clashes = clashesIn(
          layout,
          image.metrics.map(({ total }) => total),
        )
        expect({ ...seen, clashes }).toEqual({ ...seen, clashes: [] })

        // Inside the picture's own margins, and on a story clear of the app's controls over it.
        const pad = size === 'chat' ? 26 : 22
        const [top, bottom] = size === 'chat' ? [20, 332] : [250 / pixelsPerUnit, 553]
        for (const { x, y, width, height } of texts.map(spaceOf)) {
          expect(x).toBeGreaterThanOrEqual(pad)
          expect(x + width).toBeLessThanOrEqual(layout.width - pad + 1.01)
          expect(y).toBeGreaterThanOrEqual(top)
          expect(y + height).toBeLessThanOrEqual(bottom)
        }

        // Every word of it is there, whole: a change may break before its percent, a label in two.
        const written = texts.map(({ text }) => text).join(' ')
        expect(written).not.toContain('…')
        for (const { label, total, change, chart, rows } of image.metrics) {
          expect(written).toContain(label)
          expect(written).toContain(total)
          if (change) expect(written).toContain(change.text)
          for (const { year, bar, figure, value } of rows.slice(1)) {
            expect(written).toContain(String(year))
            // A zero on a number line has its dot there.
            const empty = chart.kind === 'line' ? figure === null : !bar
            if (empty) expect(written).toContain(value)
          }
        }
        for (const { days } of image.metrics[0]?.rows ?? []) {
          if (days) expect(written).toContain(days)
        }
      }
    }
  })

  test.for([
    { locale: 'en-US', views: 18_000_000, before: 14_000_000, revenue: 62_345.67, last: 48_210.4 },
    { locale: 'en-GB', views: 1_900_000, before: 1_500_000, revenue: 6_789.1, last: 5_321.4 },
    { locale: 'fr-FR', views: 190_000, before: 150_000, revenue: 678.9, last: 532.1 },
  ])('a metric between two long changes keeps its whole name: $locale', (row) => {
    const layout = chatOfThree(
      [
        totals(1, { engagedViews: row.views, revenue: dollars(row.revenue) }),
        totals(1, { engagedViews: row.before, revenue: dollars(row.last) }),
      ],
      ['engagedViews', 'averageViewDuration', 'estimatedRevenue'],
      row,
    )
    const written = textsIn(layout).map(({ text }) => text)
    expect(written.join(' ')).toContain('Average view duration')
  })

  test('a refused year between two long changes says so no smaller than the small print', () => {
    const layout = chatOfThree(
      [
        totals(1, { engagedViews: 180_000_000, shares: 900, revenue: dollars(3_150_000) }),
        totals(1, { engagedViews: 300_000_000, shares: 900, revenue: dollars(4_213_000) }),
        { refusal: 'google_failed' },
      ],
      ['engagedViews', 'shares', 'estimatedRevenue'],
    )
    const words = textsIn(layout).filter(({ text }) => text === 'Unavailable')
    expect(words).toHaveLength(3)
    for (const { style } of words) expect(style.size).toBeGreaterThan(9)
  })

  test('a year with part of its days says how many beside a bar of any length', () => {
    for (let share = 0; share <= 100; share += 1) {
      const years: [YearTotals, ...Year[]] = [totals(100), totals(90), totals(80), totals(share)]
      const report = answer({ ...running, creationDay: '2023-05-12' }, 2026, years)
      for (const metrics of picks) {
        const image = yearImageOf(report, 'Sample channel', metrics, 'en-US')
        for (const size of sizes) {
          const layout = yearImageLayoutOf(image, size, ruler)
          const seen = { share, metrics, size }
          const clashes = clashesIn(
            layout,
            image.metrics.map(({ total }) => total),
          )
          const days = textsIn(layout).filter(({ text }) => text === '231 of 362 days').length
          expect({ ...seen, clashes, days }).toEqual({
            ...seen,
            clashes: [],
            // A story of two metrics says it in each of its two blocks.
            days: size === 'story' && metrics.length === 2 ? 2 : 1,
          })
        }
      }
    }
  })

  test('a year with part of its days says how many beside a number line, wherever its dot is', () => {
    for (let net = -1000; net <= 1000; net += 50) {
      const years: [YearTotals, ...Year[]] = [
        totals(100, lost(700)),
        totals(90, lost(-1000)),
        totals(80, lost(net)),
      ]
      const report = answer({ ...running, creationDay: '2024-05-12' }, 2026, years)
      for (const metrics of picks.filter((each) => each.includes('netSubscribers'))) {
        const image = yearImageOf(report, 'Sample channel', metrics, 'en-US')
        for (const size of sizes) {
          const layout = yearImageLayoutOf(image, size, ruler)
          const seen = { net, metrics, size }
          const clashes = clashesIn(layout, [])
          const days = textsIn(layout).filter(({ text }) => / of 363 days$/.test(text)).length
          expect({ ...seen, clashes, days }).toEqual({
            ...seen,
            clashes: [],
            days: size === 'story' && metrics.length === 2 ? 2 : 1,
          })
        }
      }
    }
  })

  test('a name too long for its lines ends in an ellipsis, between letters and never in one', () => {
    const family = '👩‍👩‍👧'
    for (const name of [`${longName} `.repeat(4), '長い名前'.repeat(40), family.repeat(60)]) {
      for (const size of sizes) {
        const report = answer(running, 2026, [totals(12), totals(15)])
        const image = yearImageOf(report, name, ['engagedViews', 'likes'], 'en-US')
        const lines = textsIn(yearImageLayoutOf(image, size, ruler)).slice(0, 3)
        expect(lines[1]?.text).toMatch(/…$/)
        // The third text is the address, so the name has two lines.
        expect(lines[2]?.text).toBe('stillstats.com')
        if (name.startsWith(family)) {
          expect(lines[1]?.text.slice(0, -1).split(family).join('')).toBe('')
        }
      }
    }
  })
})

describe("a picture's bars and totals (stillstats#688)", () => {
  test.for(sizes)(
    'each bar starts at zero and is as long as its share of the largest: %s',
    (size) => {
      const { layout } = layoutOf('five years', ['engagedViews'], size)
      const bars = [...boxesIn(layout, 'solid'), ...boxesIn(layout, 'outlined')]
      const longest = Math.max(...bars.map(({ width }) => width))
      expect(new Set(bars.map(({ x }) => x)).size).toBe(1)
      // 12,000 and then 15,000, 6,000, 3,000 and 4,000.
      expect(bars.map(({ width }) => Math.round((width / longest) * 1000) / 10)).toEqual([
        80, 100, 40, 20, 26.7,
      ])
      expect(bars.map(({ y }) => y)).toEqual(bars.map(({ y }) => y).sort((a, b) => a - b))
      expect(numberLinesIn(layout)).toEqual([])
    },
  )

  test.for(sizes)('every earlier year shows its total or none does: %s', (size) => {
    const totalsShown = (name: string, metrics: YearReportMetric[]) => {
      const { image, layout } = layoutOf(name, metrics, size)
      const written = textsIn(layout).map(({ text }) => text)
      return image.metrics.flatMap(({ rows }) =>
        rows.slice(1).map(({ value }) => written.includes(value)),
      )
    }
    expect(totalsShown('five years', ['engagedViews', 'estimatedRevenue'])).toEqual(
      Array(8).fill(true),
    )
    // The accepted limit of the ticket: a long currency leaves them out of the chat's picture.
    expect(totalsShown('a very long currency', ['engagedViews', 'estimatedRevenue'])).toEqual(
      Array(8).fill(size === 'story'),
    )
  })

  test.for(sizes)('the first metric has the largest total, whichever they are: %s', (size) => {
    for (const name of Object.keys(reports)) {
      for (const metrics of picks.filter(({ length }) => length > 1)) {
        const { image, layout } = layoutOf(name, metrics, size)
        const sizeOf = (total: string) =>
          Math.max(
            ...textsIn(layout)
              .filter(({ text, style }) => text === total && style.face === 'display')
              .map(({ style }) => style.size),
          )
        const [first = 0, ...others] = image.metrics.map(({ total }) => sizeOf(total))
        expect(first).toBeGreaterThanOrEqual(Math.max(...others))
      }
    }
  })

  test('the part of a total inside its bar is drawn again over it, in the ink made for the bar', () => {
    const { marks } = layoutOf('five years', ['engagedViews'], 'chat').layout
    const bar = marks.findIndex(({ kind }) => kind === 'solid')
    const solid = marks[bar]
    const over = marks[bar + 1]
    if (solid?.kind !== 'solid' || over?.kind !== 'text') throw new Error('No total over its bar')
    const { x, y, width, height } = solid
    const { text, ink, within } = over
    expect({ text, ink, within }).toEqual({
      text: '12,000',
      ink: 'onAccent',
      within: { x, y, width, height },
    })
  })

  test('a total that would end just past its bar steps back inside it, and a longer one keeps its size', () => {
    const totalOf = (scale: number) => {
      const report = answer(running, 2026, [totals(scale), totals(100)])
      const image = yearImageOf(report, 'Sample channel', ['engagedViews'], 'en-US')
      const layout = yearImageLayoutOf(image, 'chat', ruler)
      const { x, style, text } = totalIn(layout, image.metrics[0]?.total ?? '')
      const [bar] = boxesIn(layout, 'solid')
      const past = x + ruler.widthOf(text, style) - ((bar?.x ?? 0) + (bar?.width ?? 0))
      return { size: style.size, past }
    }
    const [well, just] = [totalOf(50), totalOf(82)]
    expect(just.past).toBeLessThan(0)
    expect(well.past).toBeGreaterThan(0)
    expect(just.size).toBeLessThan(well.size)
  })

  test('no total is smaller than the small print when net subscribers fall on both sides of zero', () => {
    const layout = chatOfThree(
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
    // The small print is 9 units tall. The total of net subscribers sets revenue's size too.
    const shown = ['12,345,670', '−12,000', '$43,215.50']
    for (const total of shown) expect(totalIn(layout, total).style.size).toBeGreaterThan(9)
    expect(clashesIn(layout, shown)).toEqual([])
  })

  test('a story that needs less height sits in the middle of what it may use', () => {
    const { layout } = layoutOf('a first year with part of its days', ['engagedViews'], 'story')
    const spaces = textsIn(layout).map(spaceOf)
    const above = Math.min(...spaces.map(({ y }) => y)) - 85
    const under = 550 - Math.max(...textsIn(layout).map(({ y }) => y))
    expect(above).toBeGreaterThan(30)
    expect(Math.abs(above - under)).toBeLessThan(8)
  })

  test('the file is 1650 by 1050 pixels for a chat and 1080 by 1920 for a story', () => {
    const pixelsOf = (size: YearImageSize) => {
      const { layout } = layoutOf('five years', yearReportMetrics.slice(0, 1), size)
      return [layout.width * pixelsPerUnit, layout.height * pixelsPerUnit]
    }
    expect(pixelsOf('chat')).toEqual([1650, 1050])
    expect(pixelsOf('story')).toEqual([1080, 1920])
  })
})

describe('a metric with a year below zero draws a number line in place of its bars (stillstats#688)', () => {
  const below = Object.keys(reports).filter((name) =>
    picks.some((metrics) =>
      layoutOf(name, metrics, 'chat').image.metrics.some(({ chart }) => chart.kind === 'line'),
    ),
  )

  test.for(below)('each year has a line, zero and a dot on one scale: %s', (name) => {
    for (const size of sizes) {
      for (const metrics of picks) {
        const { image, layout } = layoutOf(name, metrics, size)
        const onLines = image.metrics.filter(({ chart }) => chart.kind === 'line')
        const lines = numberLinesIn(layout)
        // A story of two has one number line above the other, both from the same left edge.
        const stacked = size === 'story' && onLines.length === 2 && metrics.length === 2
        expect(lines).toHaveLength(stacked ? 1 : onLines.length)
        const bars = image.metrics.filter(({ chart }) => chart.kind === 'bars')
        expect(boxesIn(layout, 'solid')).toHaveLength(bars.length)
        const first = onLines[0]?.rows.filter(({ figure }) => figure !== null).length ?? 0
        const each = stacked ? [lines[0]?.slice(0, first), lines[0]?.slice(first)] : lines

        for (const [index, { rows, total }] of onLines.entries()) {
          const drawn = each[index] ?? []
          // A refused year has no line.
          const known = rows.filter(({ figure }) => figure !== null)
          expect(drawn).toHaveLength(known.length)
          // One zero and one length, so the marks at zero line up down the column.
          expect(new Set(drawn.map((year) => year.zero.toFixed(6))).size).toBe(1)
          expect(new Set(drawn.map(({ line }) => line.width)).size).toBe(1)
          const at = drawn[0]?.zero ?? 0
          const reachOf = (of: number[]) => Math.max(...of.map(Math.abs))
          const farthest = reachOf(known.map(({ figure }) => figure ?? 0))
          const reach = reachOf(drawn.map(({ dot }) => dot.x - at))
          for (const [year, { line, dot, stem }] of drawn.entries()) {
            const row = known[year]
            if (!row) throw new Error('A line of no year')
            expect(dot.x - at).toBeCloseTo(((row.figure ?? 0) / farthest) * reach)
            expect(dot.open).toBe(!row.selected)
            // Whole inside its line, which starts under the label and ends inside the column.
            expect(holds(line, boxOf(dot))).toBe(true)
            expect(dot.y).toBeCloseTo(line.y + line.height / 2)
            const ends = [Math.min(at, dot.x), Math.abs(dot.x - at)]
            if (row.figure)
              expect([stem?.x, stem?.width]).toEqual(ends.map((n) => expect.closeTo(n)))
            else expect(stem).toBeNull()
          }

          const figure = totalIn(layout, total)
          const [selected] = drawn
          expect(figure.ink).toBe('ink')
          // Only a total over its bar is drawn a second time.
          const again = layout.marks.filter((mark) => mark.kind === 'text' && mark.within)
          expect(again).toHaveLength(bars.length)
          expect(figure.x).toBe(selected?.line.x)
          expect(figure.y).toBeLessThan(selected?.line.y ?? 0)
          // Longer than two dots on any picture, whatever stands beside it.
          expect(selected?.line.width).toBeGreaterThanOrEqual(60)
        }
      }
    }
  })

  test.for(sizes)("the earlier years' totals stand past the ends of the lines: %s", (size) => {
    const name = 'net subscribers below zero in one earlier year of five'
    for (const metrics of [['netSubscribers'], ['engagedViews', 'netSubscribers']] as const) {
      const { image, layout } = layoutOf(name, [...metrics], size)
      const [line] = numberLinesIn(layout)
      const rows = image.metrics.at(-1)?.rows.slice(1) ?? []
      const figures = rows.map(({ value }) => textsIn(layout).find(({ text }) => text === value))
      expect(figures).not.toContain(undefined)
      const ends = figures.map((mark) => (mark ? mark.x + ruler.widthOf(mark.text, mark.style) : 0))
      // One column of figures, ending at one edge.
      expect(new Set(ends.map((end) => end.toFixed(6))).size).toBe(1)
      for (const [index, mark] of figures.entries()) {
        const drawn = line?.[index + 1]?.line
        expect(mark?.x).toBeGreaterThan((drawn?.x ?? 0) + (drawn?.width ?? 0))
      }
    }
  })

  test('"0" stands under the mark at zero of the selected year where there is room, and nowhere else', () => {
    const zerosIn = (name: string, metrics: YearReportMetric[], size: YearImageSize) => {
      const { layout } = layoutOf(name, metrics, size)
      const [selected] = numberLinesIn(layout)[0] ?? []
      const written = textsIn(layout).filter(({ text, style }) => text === '0' && style.size < 12)
      for (const zero of written.filter(({ style }) => style.face === 'body')) {
        expect(zero.x + ruler.widthOf('0', zero.style) / 2).toBeCloseTo(selected?.zero ?? 0)
        expect(zero.y).toBeGreaterThan(selected?.line.y ?? 0)
      }
      return written.filter(({ style }) => style.face === 'body').length
    }
    const three: YearReportMetric[] = ['engagedViews', 'netSubscribers', 'estimatedRevenue']
    expect(zerosIn('net subscribers below zero in every year', three, 'chat')).toBe(1)
    expect(zerosIn('net subscribers below zero in every year', ['netSubscribers'], 'story')).toBe(1)
    const five = 'net subscribers below zero in one earlier year of five'
    expect(zerosIn(five, ['engagedViews', 'netSubscribers'], 'story')).toBe(0)
  })

  test('a refused year says so where its line would start', () => {
    const layout = chatOfThree(
      [
        totals(1, { engagedViews: 379_077_126, likes: 19_510_422, ...lost(48_011) }),
        totals(1, { engagedViews: 301_200_300, likes: 15_410_400, ...lost(-51_200) }),
        { refusal: 'google_failed' },
      ],
      ['engagedViews', 'likes', 'netSubscribers'],
    )
    const [line] = numberLinesIn(layout)
    const words = textsIn(layout).filter(({ text }) => text === 'Unavailable')
    expect(words).toHaveLength(3)
    expect(words.map(({ x }) => x)).toContain(line?.[0]?.line.x)
  })

  test('a total takes the width of its column, wherever zero is', () => {
    const totalOf = (net: number) => {
      const years: [YearTotals, ...Year[]] = [totals(1, lost(-net)), totals(1, lost(12_000))]
      const layout = chatOfThree(years, ['engagedViews', 'netSubscribers', 'averageViewDuration'])
      return totalIn(layout, net < 0 ? '−11,000' : '11,000').style.size
    }
    // Two of one length: the scale of the first ends at zero, and the second has zero near its middle.
    expect(totalOf(-11_000)).toBeGreaterThan(20)
    expect(totalOf(11_000)).toBeGreaterThan(20)
  })
})

describe('average view percentage draws circles in place of its bars (stillstats#688)', () => {
  const withCircles = picks.filter((metrics) => metrics.includes('averageViewPercentage'))

  test.for(sizes)('each circle is filled to its share of 100 and no further: %s', (size) => {
    for (const name of Object.keys(reports)) {
      for (const metrics of withCircles) {
        const { image, layout } = layoutOf(name, metrics, size)
        const metric = image.metrics.find(({ chart }) => chart.kind === 'circles')
        const known = metric?.rows.filter(({ figure }) => figure !== null) ?? []
        const circles = circlesIn(layout)
        expect(circles.map(({ share }) => share)).toEqual(
          known.map(({ figure }) => Math.min(1, (figure ?? 0) / 100)),
        )
        expect(circles.map(({ soft }) => soft)).toEqual(known.map(({ selected }) => !selected))
        // The selected year's is the largest, and all start at the column's left edge.
        const [first, ...others] = circles
        for (const circle of others) expect(circle.radius).toBeLessThan(first?.radius ?? 0)
        const starts = circles.map(({ x, radius }) => (x - radius).toFixed(6))
        expect(new Set(starts).size).toBe(1)
        const bars = image.metrics.filter(({ chart }) => chart.kind === 'bars')
        const outlined = bars.flatMap(({ rows }) => rows.slice(1).filter(({ bar }) => bar))
        expect(boxesIn(layout, 'outlined')).toHaveLength(outlined.length)
        // Each earlier year has its number, right past its circle.
        for (const [index, { value }] of known.slice(1).entries()) {
          const circle = others[index]
          const numbers = textsIn(layout).filter(({ text }) => text === value)
          const end = (circle?.x ?? 0) + (circle?.radius ?? 0)
          const beside = numbers.filter(
            (mark) => mark.x > end && mark.x < end + 12 && Math.abs(mark.y - (circle?.y ?? 0)) < 8,
          )
          expect({ name, metrics, value, beside: beside.length }).toMatchObject({ beside: 1 })
        }
      }
    }
  })

  test('the total stands in the middle of a large circle, and past a small one', () => {
    const placeOf = (metrics: YearReportMetric[], size: YearImageSize, name = 'five years') => {
      const { image, layout } = layoutOf(name, metrics, size)
      const { total = '' } = image.metrics.find(({ chart }) => chart.kind === 'circles') ?? {}
      const { x, style } = totalIn(layout, total)
      const [circle] = circlesIn(layout)
      if (!circle) throw new Error('No circle')
      const middle = x + ruler.widthOf(total, style) / 2
      return { inside: Math.abs(middle - circle.x) < 0.01, size: style.size }
    }
    const three: YearReportMetric[] = ['engagedViews', 'averageViewDuration']
    const chat = placeOf([...three, 'averageViewPercentage'], 'chat', 'two years only')
    expect(chat.inside).toBe(true)
    const story = placeOf([...three, 'averageViewPercentage'], 'story')
    expect(story.inside).toBe(false)
    // A total is never set small only to stand inside.
    for (const metrics of withCircles) {
      for (const size of sizes) {
        expect(placeOf(metrics, size).size).toBeGreaterThanOrEqual(15)
      }
    }
  })
})
