import type { YearImageMetric } from './year-image.ts'
import type { BlockContent, BlockSpec, Column } from './year-image-block.ts'
import { pastCircleOf } from './year-image-circle.ts'
import type { NumberLine } from './year-image-line.ts'
import {
  bodyStyle,
  monoStyle,
  type Ruler,
  type TextMark,
  type TextStyle,
} from './year-image-text.ts'
import type { YearRow } from './year-report.ts'

// The texts on the earlier years' rows of a **Year image** (stillstats#688): their totals, the word
// of a year with no figure, and the days of a year the channel started in. Bars are as long as their
// figures make them, so a text finds its place around one. A number line gives up its end instead, and
// a circle has its number beside it whatever the others do, since two small circles do not compare.

/** A text on an earlier year's row. */
interface RowText extends Pick<TextMark, 'text' | 'x' | 'style' | 'ink'> {
  index: number
}

export interface EarlierRows {
  texts: RowText[]
  /** Each column's number line, for the selected year's row too, or null for one with bars. */
  lines: (NumberLine | null)[]
}

/** The space between a bar and the text past it, and between two texts of one row or a line's end. */
const pastBar = 8
const between = 10

/** The least a number line keeps beside its texts: a width, and a share of its column. */
const lineLeast = { width: 60, share: 0.4 }

/**
 * The smallest a year's days go, and the words of a year with no figure. In a picture of three
 * metrics, a bar near half its column's width leaves the days no more room than this beside it or
 * inside it.
 */
const wordsLeast = 8

/** The two ends of a year's bar, at least one unit apart, or null for a year with none. */
export function barOf({ x, width }: Column, { bar }: YearRow): { from: number; to: number } | null {
  return bar && { from: x, to: x + Math.max(1, (bar.width * width) / 100) }
}

/** The width a metric's earlier rows ask of its column. */
export function rowsWidthOf(
  ruler: Ruler,
  { chart, rows }: YearImageMetric,
  spec: BlockSpec,
  written: boolean,
): number {
  const widest = (each: YearRow[]) =>
    Math.max(0, ...each.map(({ value }) => ruler.widthOf(value, monoStyle(spec.least))))
  const earlier = rows.slice(1)
  if (chart.kind === 'bars') {
    const empty = earlier.filter(({ bar }) => !bar)
    return empty.length > 0 ? pastBar + widest(empty) : 0
  }
  const known = earlier.filter(({ figure }) => figure !== null)
  const past =
    chart.kind === 'circles' ? pastCircleOf(Number.POSITIVE_INFINITY) : lineLeast.width + between
  const beside =
    known.length > 0 && (written || chart.kind === 'circles') ? past + widest(known) : 0
  return Math.max(beside, widest(earlier.filter(({ figure }) => figure === null)))
}

/**
 * What the earlier years' rows say, each `height` tall. Every one shows its total or none does, never
 * some of them, and a long currency sets them smaller first. A year with no bar says why, as a zero
 * or as "Unavailable". Where even the smallest words have no room, those alone are left out.
 */
export function earlierRowsOf(
  ruler: Ruler,
  columns: Column[],
  content: BlockContent,
  height: number,
): EarlierRows {
  const { spec, totals } = content
  for (const written of totals ? [true, false] : [false]) {
    // The words that say why a year has no bar may go smaller than a total.
    const least = written ? spec.least : wordsLeast
    for (let size = spec.row * 0.93; size >= least; size -= 0.25) {
      const rows = rowsAt(ruler, columns, content, height, written, monoStyle(size), false)
      if (rows) return rows
    }
  }
  const rows = rowsAt(ruler, columns, content, height, false, monoStyle(wordsLeast), true)
  return rows ?? { texts: [], lines: columns.map(() => null) }
}

/**
 * The rows with their totals in `style`, or null when one of their texts has no room. With `loose`,
 * a text with no room is left out.
 */
function rowsAt(
  ruler: Ruler,
  columns: Column[],
  { spec, minor }: BlockContent,
  height: number,
  written: boolean,
  style: TextStyle,
  loose: boolean,
): EarlierRows | null {
  const texts: RowText[] = []
  // The days with no room at a bar, which then go past the end of a number line.
  let beside: { index: number; days: string } | null = null
  const years = columns[0]?.metric.rows.slice(1) ?? []
  for (const [index, { days }] of years.entries()) {
    const rooms: RowRoom[] = []
    for (const column of columns.filter(({ metric }) => metric.chart.kind !== 'line')) {
      const row = column.metric.rows[index + 1]
      if (!row) return null
      const circles = column.metric.chart.kind === 'circles'
      const bar = circles ? null : barOf(column, row)
      const circle = row.figure === null ? 0 : pastCircleOf(height)
      const after = circles ? column.x + circle : (bar?.to ?? column.x) + pastBar
      const room = { column, bar, after, inside: 0 }
      rooms.push(room)
      if (bar && !written) continue
      const wide = ruler.widthOf(row.value, style)
      const place = totalPlaceOf(room, wide, spec.inset)
      if (!place && loose) continue
      if (!place) return null
      const ink = place.inside ? 'ink' : 'inkSoft'
      texts.push({ index, text: row.value, x: place.x, style, ink })
      room[place.inside ? 'inside' : 'after'] = place.x + wide + between
    }
    if (!days || minor) continue
    const place = daysPlaceOf(ruler, rooms, days, spec)
    if (place) texts.push({ index, text: days, ...place })
    else beside = { index, days }
  }

  const lines: (NumberLine | null)[] = []
  for (const column of columns) {
    if (column.metric.chart.kind !== 'line') {
      lines.push(null)
      continue
    }
    const rows =
      lineRowsOf(ruler, column, spec, written, style, beside) ??
      (loose ? lineRowsOf(ruler, column, spec, false, style, null) : null)
    if (!rows) return null
    lines.push({ x: column.x, ...column.metric.chart, width: rows.width })
    texts.push(...rows.texts)
    beside = null
  }
  return beside && !loose ? null : { texts, lines }
}

/**
 * A number line's texts, and the width they leave its lines: every line of a metric is cut alike, so
 * its years keep one scale. The totals stand in a column past the lines, their last figures one under
 * another, then the days. A year with no figure has no line, so its word has that room too. Null when
 * the lines would be too short to read.
 */
function lineRowsOf(
  ruler: Ruler,
  { x, width, metric }: Column,
  { row }: BlockSpec,
  written: boolean,
  style: TextStyle,
  beside: { index: number; days: string } | null,
): { width: number; texts: RowText[] } | null {
  const wideOf = (text: string) => ruler.widthOf(text, style)
  const earlier = metric.rows.slice(1)
  const known = earlier.filter(({ figure }) => figure !== null)
  const totals = written && known.length > 0
  const column = totals ? between + Math.max(...known.map(({ value }) => wideOf(value))) : 0
  const room = width - Math.max(lineLeast.width, width * lineLeast.share) - column
  const days = beside && besideStyleOf(ruler, beside.days, row, room - between)
  if (room < 0 || (beside && !days)) return null
  const end = x + width - (days ? between + ruler.widthOf(beside?.days ?? '', days) : 0)
  const texts = earlier.flatMap(({ figure, value }, index): RowText[] => {
    if (figure !== null && !totals) return []
    const at = totals ? Math.max(x, end - wideOf(value)) : x
    return [{ index, text: value, x: at, style, ink: 'inkSoft' }]
  })
  if (beside && days) {
    texts.push({
      index: beside.index,
      text: beside.days,
      x: end + between,
      style: days,
      ink: 'inkSoft',
    })
  }
  return { width: end - x - column, texts }
}

/** The largest style of a year's days that fits `room`, or null. */
function besideStyleOf(ruler: Ruler, days: string, most: number, room: number): TextStyle | null {
  for (let size = most; size >= wordsLeast; size -= 0.25) {
    if (ruler.widthOf(days, bodyStyle(size)) <= room) return bodyStyle(size)
  }
  return null
}

/** Where a total goes on an earlier year's row, in its bar or past it, or null with no room. */
function totalPlaceOf(
  { column, bar, after }: RowRoom,
  wide: number,
  inset: number,
): { x: number; inside: boolean } | null {
  if (bar && wide + inset * 2 <= bar.to - bar.from) return { x: bar.from + inset, inside: true }
  return after + wide <= column.x + column.width + 1 ? { x: after, inside: false } : null
}

/** What one column's row has left: past its bar or circle and its total, and inside a bar past one. */
interface RowRoom {
  column: Column
  bar: { from: number; to: number } | null
  after: number
  inside: number
}

/** Where a year's days go: past a bar or circle, or inside a bar, as large as a column has room for. */
function daysPlaceOf(
  ruler: Ruler,
  rooms: RowRoom[],
  days: string,
  { row, inset }: BlockSpec,
): Pick<RowText, 'x' | 'style' | 'ink'> | null {
  for (let size = row; size >= wordsLeast; size -= 0.25) {
    const style = bodyStyle(size)
    const wide = ruler.widthOf(days, style)
    for (const { column, bar, after, inside } of rooms) {
      if (after + wide <= column.x + column.width + 1) return { x: after, style, ink: 'inkSoft' }
      const x = (bar?.to ?? 0) - inset - wide
      if (bar && x >= Math.max(inside, bar.from + inset)) return { x, style, ink: 'ink' }
    }
  }
  return null
}
