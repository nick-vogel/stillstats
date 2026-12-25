import {
  type YearReportMetric,
  type YearTotals,
  yearReportMetrics,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { type YearImageSize, yearImageOf } from './year-image.ts'
import { answer, dollars, running, totals, whole, type Year } from './year-image-fixture.ts'
import { pixelsPerUnit, type YearImageLayout, yearImageLayoutOf } from './year-image-layout.ts'
import type { Box, BoxMark, Ruler, TextMark } from './year-image-text.ts'

// Limits: the ruler below gives every digit of a font one width and every other letter another, near
// what each font's own run, so only the browser walk shows the real fonts' widths
// (apps/site/test/screenshot/browser-walk.ts).

const widths = {
  display: { digit: 0.62, letter: 0.5 },
  body: { digit: 0.52, letter: 0.47 },
  mono: { digit: 0.6, letter: 0.6 },
}

const ruler: Ruler = {
  widthOf: (text, { face, size, track }) =>
    [...text].reduce((sum, letter) => {
      return sum + widths[face][/\d/.test(letter) ? 'digit' : 'letter'] * size + track
    }, 0),
  riseOf: ({ size }) => size * 0.72,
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

/** The texts a reader sees, a total once though it is drawn again over its bar. */
function textsIn({ marks }: YearImageLayout): TextMark[] {
  return marks.filter((mark) => mark.kind === 'text').filter(({ within }) => !within)
}

function boxesIn({ marks }: YearImageLayout, kind: BoxMark['kind']): BoxMark[] {
  return marks.filter((mark) => mark.kind !== 'text').filter((mark) => mark.kind === kind)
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

/** Every pair of texts that overlap, and every text across the edge of a bar it does not name. */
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
  return [...pairs, ...edges]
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
        for (const { label, total, change, rows } of image.metrics) {
          expect(written).toContain(label)
          expect(written).toContain(total)
          if (change) expect(written).toContain(change.text)
          for (const { year, bar, value } of rows.slice(1)) {
            expect(written).toContain(String(year))
            if (!bar) expect(written).toContain(value)
          }
        }
        for (const { days } of image.metrics[0]?.rows ?? []) {
          if (days) expect(written).toContain(days)
        }
      }
    }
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
      expect(boxesIn(layout, 'zero')).toEqual([])
    },
  )

  test('a year below zero draws to the left of the line at zero, and the others to its right', () => {
    const { layout } = layoutOf('net subscribers below zero', ['netSubscribers'], 'chat')
    const [zero] = boxesIn(layout, 'zero')
    if (!zero) throw new Error('No line at zero')
    const at = zero.x + zero.width / 2
    const sides = [...boxesIn(layout, 'solid'), ...boxesIn(layout, 'outlined')].map(
      ({ x, width }) =>
        Math.abs(x - at) < 0.01 ? 'right' : Math.abs(x + width - at) < 0.01 ? 'left' : x,
    )
    // −312, 3,343, −2,100 and 63.
    expect(sides).toEqual(['left', 'right', 'left', 'right'])
  })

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
