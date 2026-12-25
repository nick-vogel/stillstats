import type { YearImageMetric } from './year-image.ts'
import {
  earlierCircleOf,
  type SelectedCircle,
  selectedCircleMarksOf,
  selectedCircleOf,
} from './year-image-circle.ts'
import {
  earlierLineMarksOf,
  largestOverLineOf,
  lineHeightOf,
  selectedLineMarksOf,
  selectedLineOf,
} from './year-image-line.ts'
import { barOf, earlierRowsOf, numberLeast, rowsWidthOf } from './year-image-rows.ts'
import {
  bodyStyle,
  displayStyle,
  fittedStyleOf,
  linesOf,
  type Mark,
  monoStyle,
  type Ruler,
  type TextMark,
  type TextStyle,
} from './year-image-text.ts'
import type { YearRow } from './year-report.ts'

// One block of a **Year image** (stillstats#688): the years down the side, then a column for each
// metric it holds, with its years as bars, on a number line or as circles (`YearChart`). A picture
// has one, or a story of two or three metrics one above another.

/** The type and the spaces of a block. A pair holds the first metric's size, then the others'. */
export interface BlockSpec {
  yearColumn: number
  gap: number
  year: number
  /** The day the year runs through, under it. */
  through: number
  label: [number, number]
  change: [number, number]
  row: number
  /**
   * By how many earlier years there are: a bar's height, the most it grows to and the space between
   * two. The space for none also sets the one under a selected year with no change.
   */
  rows: number[]
  rowMost: number[]
  rowGaps: number[]
  /** The most the selected year's bar and its total grow to. */
  barMost: number
  totalMost: number
  inset: number
  /** The largest an earlier year's number is, and its space from the ends of its bar. */
  number: number
  numberInset: number
  /** The smallest a change goes. */
  least: number
  /** Each metric's part of the width, and the smallest part the first one keeps. */
  weights: number[]
  firstLeast: number
}

export interface BlockContent {
  metrics: YearImageMetric[]
  year: string
  through: string | null
  spec: BlockSpec
  /** Whether the earlier years' bars hold their numbers, where they all fit. */
  numbers: boolean
  /**
   * Whether it is the smaller block under a first one: its totals share one size, and it leaves the
   * days of a year the channel started in to the block above.
   */
  minor: boolean
}

export interface Block {
  /** The height of everything in it but the selected year's bars. */
  fixed: number
  /**
   * Its marks from `y` down, what it left of its height, the size of its largest total, and whether
   * its bars hold their numbers.
   */
  place(
    y: number,
    height: number,
  ): { marks: Mark[]; left: number; total: number; numbered: boolean }
}

/** The line height of a label and of the line under a bar. */
const lineHeight = 1.22

/** The size of an earlier year's days under it, where they fill the width it has. */
const daysUnder = 9

/** Lines of one style, one under another. */
interface Lines {
  lines: string[]
  style: TextStyle
  ink: TextMark['ink']
}

/** One metric's place across the picture. Its bars start at `x`. */
export interface Column {
  metric: YearImageMetric
  x: number
  width: number
  label: Lines
  /** Under the selected year's bar: the change, or the days of a year the channel started in. */
  note: Lines | null
}

export function blockOf(ruler: Ruler, x: number, width: number, content: BlockContent): Block {
  const { spec, year, through, minor } = content
  const columns = columnsOf(ruler, x, width, content)
  const earlier = (columns[0]?.metric.rows ?? []).slice(1)
  const count = earlier.length
  const labelHeight = Math.max(...columns.map(({ label }) => heightOf(label)))
  const noteHeight = Math.max(...columns.map(({ note }) => heightOf(note)))
  const rowGap = spec.rowGaps[count] ?? 0
  const around = noteHeight > 0 ? 6 : (spec.rowGaps[0] ?? 0) + 2
  const fixedOf = (row: number) => {
    const rows = count * row + Math.max(0, count - 1) * rowGap
    const spaces = around * ((noteHeight > 0 ? 1 : 0) + (count > 0 ? 1 : 0))
    return labelHeight + 5 + noteHeight + rows + spaces
  }

  const place = (y: number, height: number) => {
    let row = spec.rows[count] ?? 0
    let bar = height - fixedOf(row)
    // Totals held by their columns' width leave their bars too tall: the earlier years take some.
    const most = Math.max(
      ...largestTotalsOf(ruler, columns, spec, bar).map((size, index) =>
        columns[index]?.metric.chart.kind === 'line' ? lineHeightOf(ruler, size) : size * 1.3,
      ),
    )
    if (count > 0 && bar > most) {
      row = Math.max(row, Math.min(spec.rowMost[count] ?? 0, row + (bar - most) / count))
      bar = height - fixedOf(row)
    }
    bar = Math.min(bar, spec.barMost)
    const top = y + labelHeight + 5
    const noteTop = top + bar + around
    const rowsTop = noteTop + (noteHeight > 0 ? noteHeight + around : 0)
    const tops = earlier.map((_, index) => rowsTop + index * (row + rowGap))
    const bottom = rowsTop + count * (row + rowGap) - (count > 0 ? rowGap : 0)
    const { texts, lines, numbered, under } = earlierRowsOf(ruler, columns, content, row)
    const circles = columns.map(({ metric, width }, index) => {
      const least = index === 0 && !minor ? spec.year : insideLeast
      const circle = selectedCircleOf(ruler, metric.total, { width, height: bar }, least)
      return metric.chart.kind === 'circles' ? circle : null
    })
    const sizes = totalSizesOf(ruler, columns, spec, bar, minor, circles)
    const overLines = sizes.filter((_, index) => lines[index])
    const level = selectedLineOf(ruler, Math.max(0, ...overLines), top, bar)
    const selectedOf = (column: Column, index: number): Mark[] => {
      const { total, rows } = column.metric
      const [line, circle, size = 0] = [lines[index], circles[index], sizes[index]]
      const year = { total, figure: rows[0]?.figure ?? 0, size }
      if (line) return selectedLineMarksOf(ruler, line, year, level)
      const place = { x: column.x, middle: top + bar / 2 }
      if (circle) return selectedCircleMarksOf(ruler, circle, year, place)
      return totalMarksOf(ruler, column, spec, displayStyle(size), top, bar)
    }
    const earlierOf = (column: Column, each: YearRow, y: number, index: number): Mark[] => {
      const line = lines[index]
      if (column.metric.chart.kind !== 'bars' && each.figure !== null) {
        const middle = y + row / 2
        if (line) return earlierLineMarksOf(line, each.figure, middle)
        return [earlierCircleOf(each.figure, column.x, middle, row)]
      }
      const ends = column.metric.chart.kind === 'bars' ? barOf(column, each) : null
      if (!ends) return []
      return [{ kind: 'outlined', x: ends.from, y, width: ends.to - ends.from, height: row }]
    }
    // A figure's middle, not its line's, sits in the middle of its row.
    const centred = (top: number, style: TextStyle) => top + (row + ruler.riseOf(style)) / 2

    const marks = [
      ...columns.flatMap((column, index) => [
        // Labels of two sizes stand on one baseline.
        ...lineMarksOf(column.x, y + labelHeight - 4, column.label),
        ...selectedOf(column, index),
        ...noteMarksOf(column, noteTop),
      ]),
      ...yearMarksOf(ruler, x, top + bar / 2, spec, year, through),
      ...earlier.flatMap((each, index) => {
        const days = under?.index === index ? [under.days] : []
        const middle = (tops[index] ?? 0) + row / 2
        const label = {
          text: String(each.year),
          style: bodyStyle(spec.row),
          ink: 'inkSoft' as const,
        }
        return yearStackOf(ruler, x, middle, label, days, daysUnder, spec.yearColumn - 6)
      }),
      ...columns.flatMap((column, place) =>
        column.metric.rows
          .slice(1)
          .flatMap((each, index) => earlierOf(column, each, tops[index] ?? 0, place)),
      ),
      ...texts.map(({ index, text, x, style }): Mark => {
        const y = centred(tops[index] ?? 0, style)
        return { kind: 'text', text, x, y, style, ink: 'inkSoft' }
      }),
    ]
    return { marks, left: y + height - bottom, total: Math.max(...sizes), numbered }
  }
  return { fixed: fixedOf(spec.rows[count] ?? 0), place }
}

/** The block's metrics side by side, each with its label and the line under its bar. */
function columnsOf(ruler: Ruler, x: number, width: number, content: BlockContent): Column[] {
  const { metrics, spec, minor } = content
  const notes = metrics.map(({ change, rows }, index) => {
    const size = spec.change[index === 0 ? 0 : 1]
    if (change) return { ...change, size, styleOf: monoStyle, ink: 'ink' as const }
    const days = index === 0 && !minor ? rows[0]?.days : null
    if (!days) return null
    const percent = undefined
    return { text: days, percent, size: spec.row, styleOf: bodyStyle, ink: 'inkSoft' as const }
  })
  const needs = notes.map((note) =>
    note ? ruler.widthOf(note.text, note.styleOf(note.size)) + 1 : 0,
  )
  const rowsAt = (number: number, numbered = false) =>
    metrics.map((metric) => rowsWidthOf(ruler, metric, spec, number, numbered))
  const room = width - spec.yearColumn - spec.gap * (metrics.length - 1)
  // What the columns ask for, with this width for their earlier rows and their changes at a share of
  // their size.
  const keptWith = (rows: number[], changes = 1) =>
    metrics.map(({ label }, index) => {
      const style = bodyStyle(spec.label[index === 0 ? 0 : 1])
      const words = widthOnTwoLinesOf(ruler, label, style)
      return Math.max((needs[index] ?? 0) * changes, words, rows[index] ?? 0)
    })
  // The numbers past a line or a circle are as large as leaves no other column short.
  let size = spec.number
  while (size - 0.25 >= numberLeast && sumOf(keptWith(rowsAt(size))) > room) size -= 0.25
  let widths = columnWidthsOf(room, spec, keptWith(rowsAt(size)))
  // At their least, those numbers and the bars' own come before the changes, which then go down to
  // their smallest and, where that is not enough, break before their percent. Bars ask only here,
  // where one is short, so a picture with room for their numbers keeps its columns.
  const least = rowsAt(numberLeast, content.numbers)
  for (const changes of [spec.least / Math.max(...spec.change), 0]) {
    if (!least.some((each, index) => each > (widths[index] ?? 0))) break
    // A hair over what they ask, or a rounding error leaves a column just short of it.
    const rows = least.map((each) => each + 0.01)
    widths = columnWidthsOf(room, spec, keptWith(rows, changes))
  }

  const noteOf = (index: number, width: number): Lines | null => {
    const note = notes[index]
    if (!note) return null
    // Changes of one size keep one size: the longest sets it for them all, down to the least.
    const alike = notes.map((each, other) => {
      const share = (widths[other] ?? 0) / (needs[other] || 1)
      return each?.size === note.size ? note.size * share : note.size
    })
    const size = Math.max(spec.least, Math.min(note.size, ...alike))
    const { text, percent = '', styleOf, ink } = note
    // One still too long breaks before its percent.
    const whole = !percent || ruler.widthOf(text, styleOf(size)) <= width
    const lines = whole ? [text] : [text.slice(0, -percent.length).trimEnd(), percent]
    return { lines, style: fittedStyleOf(ruler, lines, styleOf, size, width), ink }
  }

  let next = x + spec.yearColumn
  return metrics.map((metric, index) => {
    const width = widths[index] ?? 0
    const x = next
    next += width + spec.gap
    const style = bodyStyle(spec.label[index === 0 ? 0 : 1])
    return {
      metric,
      x,
      width,
      label: { lines: linesOf(ruler, metric.label, style, width, 2), style, ink: 'ink' },
      note: noteOf(index, width),
    }
  })
}

/** The least width that holds a text on one or two lines, its words whole. */
function widthOnTwoLinesOf(ruler: Ruler, text: string, style: TextStyle): number {
  const words = text.split(' ')
  const breaks = words.map((_, index) => {
    const lines = [words.slice(0, index).join(' '), words.slice(index).join(' ')]
    return Math.max(...lines.map((line) => ruler.widthOf(line, style)))
  })
  return Math.min(...breaks) + 1
}

/**
 * The width of each column. Each starts from its weight, then one short of what it needs takes that
 * from those with some to spare. It needs its change on one line, its label on two, and what its
 * earlier years ask (`rowsWidthOf`).
 */
function columnWidthsOf(room: number, spec: BlockSpec, needs: number[]): number[] {
  const { weights, firstLeast } = spec
  const columns = weights.map((weight, index) => {
    const width = (room * weight) / sumOf(weights)
    const need = needs[index] ?? 0
    const kept = Math.max(need, index === 0 ? room * firstLeast : 0)
    return { width, short: Math.max(0, need - width), spare: Math.max(0, width - kept) }
  })
  const short = sumOf(columns.map((column) => column.short))
  const spare = sumOf(columns.map((column) => column.spare))
  const moved = Math.min(short, spare)
  return columns.map((column) => {
    if (moved === 0) return column.width
    return column.width + (moved * column.short) / short - (moved * column.spare) / spare
  })
}

function sumOf(numbers: number[]): number {
  return numbers.reduce((sum, each) => sum + each, 0)
}

function heightOf(part: Lines | null): number {
  return part ? part.lines.length * part.style.size * lineHeight : 0
}

/** The lines from the last one's baseline up. */
function lineMarksOf(x: number, base: number, { lines, style, ink }: Lines): Mark[] {
  return lines.map((text, index) => {
    const y = base - (lines.length - 1 - index) * style.size * lineHeight
    return { kind: 'text', text, x, y, style, ink }
  })
}

function noteMarksOf({ x, note }: Column, top: number): Mark[] {
  return note ? lineMarksOf(x, top + heightOf(note) - note.style.size * 0.3, note) : []
}

/**
 * The smallest total that stands inside its circle, as Nick approved it at five years. The picture's
 * large metric asks for the size of the year beside it (`BlockSpec.year`).
 */
const insideLeast = 15

/**
 * The largest each column's total can be over a bar `height` tall, or over its number line there. A
 * metric with circles counts as one with bars here, so its circles leave the block's heights alone.
 */
function largestTotalsOf(ruler: Ruler, columns: Column[], spec: BlockSpec, height: number) {
  return columns.map((column) => {
    const line = column.metric.chart.kind === 'line'
    const room = column.width - (line ? 0 : spec.inset * 1.9)
    const most = line ? largestOverLineOf(ruler, height) : height * 0.98
    return Math.max(0, Math.min(spec.totalMost, most, room / unitWidthOf(ruler, column)))
  })
}

/** How wide a column's total runs at a size of 1. */
function unitWidthOf(ruler: Ruler, { metric }: Column): number {
  return ruler.widthOf(metric.total, displayStyle(100)) / 100
}

/**
 * The size of each column's total over a bar `height` tall. The first metric's is as large as it can
 * be, and the others share one size, never above it. A circle's total counts as one over a bar here
 * too, so the others keep the size they have beside bars. It then takes what its circle has room for,
 * inside the circle whatever the others have.
 */
function totalSizesOf(
  ruler: Ruler,
  columns: Column[],
  spec: BlockSpec,
  height: number,
  minor: boolean,
  circles: (SelectedCircle | null)[],
): number[] {
  const largest = largestTotalsOf(ruler, columns, spec, height)
  // A total that would end right at its bar's end steps back inside it. One that runs well past the
  // end keeps its size.
  const clearOf = (column: Column, size: number) => {
    const row = column.metric.rows[0]
    const bar = row && column.metric.chart.kind !== 'line' ? barOf(column, row) : null
    if (!bar) return size
    const length = bar.to - bar.from
    const share = (length - spec.inset * 1.9) / (unitWidthOf(ruler, column) * size)
    return share < 1 && share > 0.88 ? size * share : size
  }
  const unbound = Number.POSITIVE_INFINITY
  const [first] = columns
  const lead =
    first && !minor ? Math.min(clearOf(first, largest[0] ?? 0), circles[0]?.size ?? unbound) : null
  const others = lead === null ? columns : columns.slice(1)
  const most = Math.min(lead ?? unbound, ...largest.slice(lead === null ? 0 : 1))
  const shared = Math.min(most, ...others.map((column) => clearOf(column, most)))
  return columns.map((_, index) => {
    const circle = circles[index]
    if (index === 0 && lead !== null) return lead
    if (circle?.inside) return Math.min(lead ?? spec.totalMost, circle.size)
    return Math.min(shared, circle?.size ?? unbound)
  })
}

/** A total: in ink, then its bar over it, then the part inside the bar again, in the bar's ink. */
function totalMarksOf(
  ruler: Ruler,
  column: Column,
  spec: BlockSpec,
  style: TextStyle,
  top: number,
  height: number,
): Mark[] {
  const text = column.metric.total
  const x = column.x + spec.inset
  const y = top + (height + ruler.riseOf(style)) / 2
  const total: TextMark = { kind: 'text', text, x, y, style, ink: 'ink' }
  const row = column.metric.rows[0]
  const bar = row ? barOf(column, row) : null
  if (!bar) return [total]
  const box = { x: bar.from, y: top, width: bar.to - bar.from, height }
  return [total, { kind: 'solid', ...box }, { ...total, ink: 'onAccent', within: box }]
}

/** The selected year beside its own bars, with the day it runs through. */
function yearMarksOf(
  ruler: Ruler,
  x: number,
  middle: number,
  spec: BlockSpec,
  year: string,
  through: string | null,
): Mark[] {
  // "through 28 Dec" breaks after its first word.
  const [word, ...day] = through?.split(' ') ?? []
  const lines = word ? [word, day.join(' ')] : []
  const label = { text: year, style: displayStyle(spec.year), ink: 'ink' as const }
  return yearStackOf(ruler, x, middle, label, lines, spec.through, spec.yearColumn - 4)
}

/** A year with its lines under it, `size` at most and never past `width`, all around one middle. */
function yearStackOf(
  ruler: Ruler,
  x: number,
  middle: number,
  year: Pick<TextMark, 'text' | 'style' | 'ink'>,
  lines: string[],
  size: number,
  width: number,
): Mark[] {
  const style = fittedStyleOf(ruler, lines, bodyStyle, size, width)
  const rise = ruler.riseOf(year.style)
  const step = size * 1.2
  const top = middle - (rise + (lines.length > 0 ? lines.length * step + 2 : 0)) / 2
  return [
    { kind: 'text', ...year, x, y: top + rise },
    ...lines.map((text, index): Mark => {
      const y = top + rise + 2 + (index + 1) * step
      return { kind: 'text', text, x, y, style, ink: 'inkSoft' }
    }),
  ]
}
