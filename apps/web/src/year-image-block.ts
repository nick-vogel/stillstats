import type { YearImageMetric } from './year-image.ts'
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

// One block of a **Year image** (stillstats#688): the years down the side, then a column of bars for
// each metric it holds. A picture has one, or a story of two or three metrics one above another.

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
  rowGap: number
  /** An earlier year's bar by how many years there are: its height, and the most it grows to. */
  rows: number[]
  rowMost: number[]
  /** The most the selected year's bar and its total grow to. */
  barMost: number
  totalMost: number
  inset: number
  /** The smallest a change or an earlier total goes. */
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
  /** Whether the earlier years write their totals where they fit. */
  totals: boolean
  /**
   * Whether it is the smaller block under a first one: its totals share one size, and it leaves the
   * days of a year the channel started in to the block above.
   */
  minor: boolean
}

export interface Block {
  /** The height of everything in it but the selected year's bars. */
  fixed: number
  /** Its marks from `y` down, what it left of its height, and the size of its largest total. */
  place(y: number, height: number): { marks: Mark[]; left: number; total: number }
}

/** The line height of a label and of the line under a bar. */
const lineHeight = 1.22

/** Lines of one style, one under another. */
interface Lines {
  lines: string[]
  style: TextStyle
  ink: TextMark['ink']
}

/** One metric's place across the picture. */
interface Column {
  metric: YearImageMetric
  x: number
  width: number
  /** Where zero lies on its bars' scale. */
  zero: number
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
  const around = noteHeight > 0 ? 6 : spec.rowGap + 2
  const fixedOf = (row: number) => {
    const rows = count * row + Math.max(0, count - 1) * spec.rowGap
    const spaces = around * ((noteHeight > 0 ? 1 : 0) + (count > 0 ? 1 : 0))
    return labelHeight + 5 + noteHeight + rows + spaces
  }

  const place = (y: number, height: number) => {
    let row = spec.rows[count] ?? 0
    let bar = height - fixedOf(row)
    // Totals held by their columns' width leave their bars too tall: the earlier years take some.
    const most = Math.max(...largestTotalsOf(ruler, columns, spec, bar)) * 1.3
    if (count > 0 && bar > most) {
      row = Math.max(row, Math.min(spec.rowMost[count] ?? 0, row + (bar - most) / count))
      bar = height - fixedOf(row)
    }
    bar = Math.min(bar, spec.barMost)
    const top = y + labelHeight + 5
    const noteTop = top + bar + around
    const rowsTop = noteTop + (noteHeight > 0 ? noteHeight + around : 0)
    const tops = earlier.map((_, index) => rowsTop + index * (row + spec.rowGap))
    const bottom = rowsTop + count * (row + spec.rowGap) - (count > 0 ? spec.rowGap : 0)
    const sizes = totalSizesOf(ruler, columns, spec, bar, minor)
    // A figure's middle, not its line's, sits in the middle of its row.
    const centred = (top: number, style: TextStyle) => top + (row + ruler.riseOf(style)) / 2

    const marks = [
      ...columns.flatMap((column, index) => [
        // Labels of two sizes stand on one baseline.
        ...lineMarksOf(column.x, y + labelHeight - 4, column.label),
        ...totalMarksOf(ruler, column, spec, displayStyle(sizes[index] ?? 0), top, bar),
        ...noteMarksOf(column, noteTop),
      ]),
      ...yearMarksOf(ruler, x, top + bar / 2, spec, year, through),
      ...earlier.map((each, index): Mark => {
        const style = bodyStyle(spec.row)
        const y = centred(tops[index] ?? 0, style)
        return { kind: 'text', text: String(each.year), x, y, style, ink: 'inkSoft' }
      }),
      ...columns.flatMap((column) =>
        column.metric.rows.slice(1).flatMap((each, index): Mark[] => {
          const ends = barOf(column, each)
          if (!ends) return []
          const y = tops[index] ?? 0
          return [{ kind: 'outlined', x: ends.from, y, width: ends.to - ends.from, height: row }]
        }),
      ),
      ...rowTextsOf(ruler, columns, content).map(({ index, text, x, style, ink }): Mark => {
        return { kind: 'text', text, x, y: centred(tops[index] ?? 0, style), style, ink }
      }),
      // Zero runs beside the bars alone, never through the change between them.
      ...columns
        .filter(({ metric }) => metric.zero !== null)
        .flatMap(({ zero }): Mark[] => {
          const line = { kind: 'zero' as const, x: zero - 0.5, width: 1 }
          const rows = { ...line, y: rowsTop, height: bottom - rowsTop }
          return [{ ...line, y: top, height: bar }, ...(count > 0 ? [rows] : [])]
        }),
    ]
    return { marks, left: y + height - bottom, total: Math.max(...sizes) }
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
  const kept = metrics.map(({ label, rows }, index) => {
    const style = bodyStyle(spec.label[index === 0 ? 0 : 1])
    const empty = rows.slice(1).filter(({ bar }) => !bar)
    const beside = empty.map(({ value }) => 8 + ruler.widthOf(value, monoStyle(spec.least)))
    return Math.max(needs[index] ?? 0, widthOnTwoLinesOf(ruler, label, style), ...beside)
  })
  const room = width - spec.yearColumn - spec.gap * (metrics.length - 1)
  const widths = columnWidthsOf(room, spec, kept)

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
      zero: x + ((metric.zero ?? 0) * width) / 100,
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
 * from those with some to spare. It needs its change on one line, its label on two, and the word of
 * a year with no bar beside zero.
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

/** The two ends of a year's bar, at least one unit apart, or null for a year with none. */
function barOf({ x, width }: Column, { bar }: YearRow): { from: number; to: number } | null {
  if (!bar) return null
  const from = x + (bar.start * width) / 100
  return { from, to: from + Math.max(1, (bar.width * width) / 100) }
}

/**
 * The smallest a total goes beside zero before it runs across it: near the size of the year on the
 * same row (`BlockSpec.year`), which a total should not read smaller than.
 */
const besideLeast = 24

/**
 * Where a column's total starts, which way it runs from there, and how wide it may run. It stands on
 * the wider side of zero. With years on both sides, one that would be smaller there than
 * `besideLeast` runs across zero instead, from the column's left edge.
 */
function totalSideOf(ruler: Ruler, column: Column, { inset }: BlockSpec) {
  const { x, width, zero, metric } = column
  const [left, right] = [zero - x, x + width - zero]
  const toRight = right >= width / 2
  const room = (toRight ? right : left) - inset * 1.9
  const bothSides = metric.zero !== null && metric.zero < 100
  if (!bothSides || room / unitWidthOf(ruler, column) >= besideLeast) {
    return { from: zero, toRight, across: false, room }
  }
  return { from: x, toRight: true, across: true, room: width - inset * 1.9 }
}

/** The largest each column's total can be over a bar `height` tall. */
function largestTotalsOf(ruler: Ruler, columns: Column[], spec: BlockSpec, height: number) {
  return columns.map((column) => {
    const room = totalSideOf(ruler, column, spec).room / unitWidthOf(ruler, column)
    return Math.max(0, Math.min(spec.totalMost, height * 0.98, room))
  })
}

/** How wide a column's total runs at a size of 1. */
function unitWidthOf(ruler: Ruler, { metric }: Column): number {
  return ruler.widthOf(metric.total, displayStyle(100)) / 100
}

/**
 * The size of each column's total over a bar `height` tall. The first metric's is as large as it can
 * be, and the others share one size, never above it.
 */
function totalSizesOf(
  ruler: Ruler,
  columns: Column[],
  spec: BlockSpec,
  height: number,
  minor: boolean,
): number[] {
  const largest = largestTotalsOf(ruler, columns, spec, height)
  // A total that would end right at its bar's end steps back inside it. One that runs well past the
  // end keeps its size.
  const clearOf = (column: Column, size: number) => {
    const row = column.metric.rows[0]
    const bar = row ? barOf(column, row) : null
    if (!bar) return size
    const { toRight, across } = totalSideOf(ruler, column, spec)
    if (across) return size
    const length = toRight ? bar.to - column.zero : column.zero - bar.from
    const share = (length - spec.inset * 1.9) / (unitWidthOf(ruler, column) * size)
    return share < 1 && share > 0.88 ? size * share : size
  }
  const [first] = columns
  const lead = first && !minor ? clearOf(first, largest[0] ?? 0) : null
  const others = lead === null ? columns : columns.slice(1)
  const most = Math.min(lead ?? Number.POSITIVE_INFINITY, ...largest.slice(lead === null ? 0 : 1))
  const shared = Math.min(most, ...others.map((column) => clearOf(column, most)))
  return columns.map((_, index) => (index === 0 && lead !== null ? lead : shared))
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
  const { from, toRight } = totalSideOf(ruler, column, spec)
  const x = from + (toRight ? spec.inset : -spec.inset - ruler.widthOf(text, style))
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
  const yearStyle = displayStyle(spec.year)
  const style = fittedStyleOf(ruler, lines, bodyStyle, spec.through, spec.yearColumn - 4)
  const rise = ruler.riseOf(yearStyle)
  const step = spec.through * 1.2
  const top = middle - (rise + (lines.length > 0 ? lines.length * step + 2 : 0)) / 2
  return [
    { kind: 'text', text: year, x, y: top + rise, style: yearStyle, ink: 'ink' },
    ...lines.map((text, index): Mark => {
      return {
        kind: 'text',
        text,
        x,
        y: top + rise + 2 + (index + 1) * step,
        style,
        ink: 'inkSoft',
      }
    }),
  ]
}

/** A text on an earlier year's row: its total, or the days of a year the channel started in. */
interface RowText extends Pick<TextMark, 'text' | 'x' | 'style' | 'ink'> {
  index: number
}

/**
 * The texts of the earlier years' rows. Every one shows its total or none does, never some of them,
 * and a long currency sets them smaller first. A year with no bar says why, as a zero or as
 * "Unavailable". Only where some text has no room any other way (`tight`) do a year's days stand to
 * the left of zero, and the words of a year with no bar go under `spec.least`.
 */
function rowTextsOf(ruler: Ruler, columns: Column[], content: BlockContent): RowText[] {
  const { spec, totals } = content
  for (const tight of [false, true]) {
    for (const written of totals ? [true, false] : [false]) {
      const least = tight && !written ? wordsLeast : spec.least
      for (let size = spec.row * 0.93; size >= least; size -= 0.25) {
        const texts = rowTextsAt(ruler, columns, content, written, monoStyle(size), tight)
        if (texts) return texts
      }
    }
  }
  return []
}

/** The rows' texts with their totals in `style`, or null when one of them has no room. */
function rowTextsAt(
  ruler: Ruler,
  columns: Column[],
  { spec, minor }: BlockContent,
  written: boolean,
  style: TextStyle,
  tight: boolean,
): RowText[] | null {
  const texts: RowText[] = []
  const years = columns[0]?.metric.rows.slice(1) ?? []
  for (const [index, { days }] of years.entries()) {
    // Where each column's row has room again, past its bar and its total, and what its bar holds.
    const rooms: RowRoom[] = []
    for (const column of columns) {
      const row = column.metric.rows[index + 1]
      if (!row) return null
      const bar = barOf(column, row)
      const room = {
        column,
        bar,
        before: Math.min(column.zero, bar?.from ?? column.zero) - 8,
        after: Math.max(column.zero, bar?.to ?? 0) + 8,
        inside: 0,
      }
      rooms.push(room)
      if (bar && !written) continue
      const text = row.value
      const wide = ruler.widthOf(text, style)
      const place = totalPlaceOf(column, bar, wide, spec.inset)
      if (!place) return null
      texts.push({ index, text, x: place.x, style, ink: place.inside ? 'ink' : 'inkSoft' })
      const end = place.x + wide + 10
      if (place.inside) room.inside = end
      else if (place.x >= column.zero) room.after = Math.max(room.after, end)
      else room.before = Math.min(room.before, place.x - 10)
    }
    if (!days || minor) continue
    const place = daysPlaceOf(ruler, rooms, days, spec, tight)
    if (!place) return null
    texts.push({ index, text: days, ...place })
  }
  return texts
}

/** Where a total goes on an earlier year's row, in its bar or beside it, or null with no room. */
function totalPlaceOf(
  { x, width, zero }: Column,
  bar: { from: number; to: number } | null,
  wide: number,
  inset: number,
): { x: number; inside: boolean } | null {
  const inside = bar && wide + inset * 2 <= bar.to - bar.from ? [bar.from + inset] : []
  const { from, to } = bar ?? { from: zero, to: zero }
  const after = to + 8 + wide <= x + width + 1 ? [to + 8] : []
  const before = from - 8 - wide >= x ? [from - 8 - wide] : []
  // A year below zero has the room past zero to itself, so its total stands there, clear of its bar.
  const places = from < zero ? [after, inside, before] : [inside, after, before]
  const place = places.find((each) => each.length > 0)
  return place?.[0] === undefined ? null : { x: place[0], inside: place === inside }
}

/**
 * What one column's row has left: before and past its bar and its total, and inside the bar past a
 * total.
 */
interface RowRoom {
  column: Column
  bar: { from: number; to: number } | null
  before: number
  after: number
  inside: number
}

/**
 * The smallest a year's days go, and the words of a year with no bar. In a picture of three metrics,
 * a bar near half its column's width leaves the days no more room than this beside it or inside it.
 */
const wordsLeast = 8

/**
 * Where a year's days go: past a bar or inside it, as large as a column has room for. In a `tight`
 * picture they may stand before it too, to the left of zero.
 */
function daysPlaceOf(
  ruler: Ruler,
  rooms: RowRoom[],
  days: string,
  { row, inset }: BlockSpec,
  tight: boolean,
): Pick<RowText, 'x' | 'style' | 'ink'> | null {
  for (let size = row; size >= wordsLeast; size -= 0.25) {
    const style = bodyStyle(size)
    const wide = ruler.widthOf(days, style)
    for (const { column, bar, before, after, inside } of rooms) {
      if (after + wide <= column.x + column.width + 1) return { x: after, style, ink: 'inkSoft' }
      const x = (bar?.to ?? 0) - inset - wide
      if (bar && x >= Math.max(inside, bar.from + inset)) return { x, style, ink: 'ink' }
      if (tight && before - wide >= column.x) return { x: before - wide, style, ink: 'inkSoft' }
    }
  }
  return null
}
