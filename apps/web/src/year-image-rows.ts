import type { YearImageMetric, YearImageRow } from './year-image.ts'
import type { BlockContent, BlockSpec, Column } from './year-image-block.ts'
import { pastCircleOf } from './year-image-circle.ts'
import type { NumberLine } from './year-image-line.ts'
import { monoStyle, type Ruler, type TextMark, type TextStyle } from './year-image-text.ts'
import type { YearRow } from './year-report.ts'

// The texts on the earlier years' rows of a **Year image** (stillstats#688), all small and muted:
// each year's number, or the word of a year with no figure. Bars are as long as their figures make
// them, so a text finds its place around one. A number line gives up its end instead, and a circle has
// its number beside it whatever the others do, since two small circles do not compare.

/** A text on an earlier year's row, by the row's place from the top. */
interface RowText extends Pick<TextMark, 'text' | 'x' | 'style'> {
  index: number
}

export interface EarlierRows {
  texts: RowText[]
  /** Each column's number line, for the selected year's row too, or null for one with none. */
  lines: (NumberLine | null)[]
  /** Whether the bars hold their numbers. */
  numbered: boolean
}

/** The space between a bar and the text past it, and between a line's end and the numbers past it. */
const pastBar = 8
const between = 10

/** The least a number line keeps beside its texts: a width, and a share of its column. */
const lineLeast = { width: 52, share: 0.4 }

/** The smallest a number goes: a little over the small print, which a Discord preview loses. */
export const numberLeast = 9.5

/** The smallest the words of a year with no figure go. */
const wordsLeast = 8

/**
 * How tall a number is around the middle of its figures, for each unit those figures rise: a dollar
 * sign stands above them and a comma hangs under them.
 */
const numberInk = 1.45
/** The space a number keeps from the top and the bottom of its bar, whose outline is one unit wide. */
const insideBar = 1.5

/** The largest size at which no number touches the outline of a bar `height` tall. */
function tallestIn(ruler: Ruler, style: TextStyle, height: number): number {
  return ((height - insideBar * 2) * style.size) / (ruler.riseOf(style) * numberInk)
}

/** The two ends of a year's bar, at least one unit apart, or null for a year with none. */
export function barOf({ x, width }: Column, { bar }: YearRow): { from: number; to: number } | null {
  return bar && { from: x, to: x + Math.max(1, (bar.width * width) / 100) }
}

/**
 * The width a metric's earlier rows ask of its column, its numbers past a line or circle at `size`. A
 * bar's number asks for room at its least, and only where the bars are `numbered`.
 */
export function rowsWidthOf(
  ruler: Ruler,
  { chart, rows }: YearImageMetric,
  { least, numberInset }: BlockSpec,
  size: number,
  numbered: boolean,
): number {
  const widest = (each: YearImageRow[], at = least) =>
    Math.max(0, ...each.map(({ number }) => ruler.widthOf(number, monoStyle(at))))
  const earlier = rows.slice(1)
  if (chart.kind === 'bars') {
    const empty = earlier.filter(({ bar }) => !bar)
    const asked = earlier.map(({ bar, number }) => {
      if (!bar || !numbered) return 0
      const wide = ruler.widthOf(number, monoStyle(numberLeast))
      const share = bar.width / 100
      // Inside its bar, or past it, whichever asks less.
      return Math.min((wide + numberInset * 2) / share, (wide + pastBar - 1) / (1 - share))
    })
    return Math.max(empty.length > 0 ? pastBar + widest(empty) : 0, ...asked)
  }
  const known = earlier.filter(({ figure }) => figure !== null)
  const numbers = widest(known, size)
  const past = between + numbers
  const asked =
    chart.kind === 'circles'
      ? pastCircleOf(Number.POSITIVE_INFINITY) + numbers
      : Math.max(lineLeast.width + past, past / (1 - lineLeast.share))
  const beside = known.length > 0 ? asked : 0
  return Math.max(beside, widest(earlier.filter(({ figure }) => figure === null)))
}

/**
 * What the earlier years' rows say, each `height` tall. Every bar holds its number or none does, never
 * some of them, and every number line likewise: a number too long for its place sets them all smaller
 * first. The narrow column past a line sets the size of its own numbers alone, so the others stay as
 * large as their bars allow. A year with no bar says why, as a zero or as "Unavailable".
 */
export function earlierRowsOf(
  ruler: Ruler,
  columns: Column[],
  content: BlockContent,
  height: number,
): EarlierRows {
  const { spec } = content
  const { number } = spec
  const barred = columns.some(({ metric }) => metric.chart.kind === 'bars')
  const tallest = barred ? tallestIn(ruler, monoStyle(number), height) : number
  const most = Math.min(number, tallest)
  const besideAt = (written: boolean) => (style: TextStyle) =>
    besideRowsAt(ruler, columns, spec, height, written, style)
  const pastAt = (written: boolean) => (style: TextStyle) =>
    pastRowsAt(ruler, columns, written, style)

  const full = content.numbers ? largestOf(most, numberLeast, besideAt(true)) : null
  // The words that say why a year has no bar may go smaller than a number.
  const beside = full?.whole ? full : largestOf(number, wordsLeast, besideAt(false))
  const numbered = beside === full
  const long = largestOf(numbered ? beside.size : number, numberLeast, pastAt(true))
  const past = long.whole ? long : largestOf(number, wordsLeast, pastAt(false))
  const texts = [...beside.texts, ...past.texts]
  return { texts, lines: past.lines, numbered }
}

/** The texts of some columns at one size. */
interface RowTexts {
  texts: RowText[]
  /** Whether every text has room. One without is left out. */
  whole: boolean
}

/** The texts at the largest size with room for them all, or at the smallest where none has. */
function largestOf<T extends RowTexts>(
  most: number,
  least: number,
  textsAt: (style: TextStyle) => T,
): T & { size: number } {
  let size = most
  let texts = textsAt(monoStyle(size))
  while (!texts.whole && size > least) {
    size = Math.max(least, size - 0.25)
    texts = textsAt(monoStyle(size))
  }
  return { ...texts, size }
}

/** The texts beside the bars and the circles, with the bars' numbers where they are `written`. */
function besideRowsAt(
  ruler: Ruler,
  columns: Column[],
  { numberInset }: BlockSpec,
  height: number,
  written: boolean,
  style: TextStyle,
): RowTexts {
  const rows: RowTexts = { texts: [], whole: true }
  const years = columns[0]?.metric.rows.slice(1) ?? []
  for (const index of years.keys()) {
    for (const column of columns.filter(({ metric }) => metric.chart.kind !== 'line')) {
      const row = column.metric.rows[index + 1]
      if (!row) continue
      const circles = column.metric.chart.kind === 'circles'
      const bar = circles ? null : barOf(column, row)
      if (bar && !written) continue
      const circle = row.figure === null ? 0 : pastCircleOf(height)
      const after = circles ? column.x + circle : (bar?.to ?? column.x) + pastBar
      const wide = ruler.widthOf(row.number, style)
      const x = numberPlaceOf(column, bar, after, wide, numberInset)
      if (x === null) rows.whole = false
      else rows.texts.push({ index, text: row.number, x, style })
    }
  }
  return rows
}

/** The texts past the ends of the number lines, and the lines. */
function pastRowsAt(
  ruler: Ruler,
  columns: Column[],
  written: boolean,
  style: TextStyle,
): RowTexts & Pick<EarlierRows, 'lines'> {
  const rows: RowTexts = { texts: [], whole: true }
  const lines = columns.map((column): NumberLine | null => {
    if (column.metric.chart.kind !== 'line') return null
    const own = lineRowsOf(ruler, column, written, style)
    if (!own.whole) rows.whole = false
    rows.texts.push(...own.texts)
    return { x: column.x, ...column.metric.chart, width: own.width }
  })
  return { ...rows, lines }
}

/**
 * A number line's texts, and the width they leave its lines: every line of a metric is cut alike, so
 * its years keep one scale. The numbers stand in a column past the lines, their last figures one under
 * another. A year with no figure has no line, so its word has that room too. It is not `whole` where
 * the lines would be too short to read.
 */
function lineRowsOf(
  ruler: Ruler,
  { x, width, metric }: Column,
  written: boolean,
  style: TextStyle,
): RowTexts & { width: number } {
  const wideOf = (text: string) => ruler.widthOf(text, style)
  const earlier = metric.rows.slice(1)
  const known = earlier.filter(({ figure }) => figure !== null)
  const numbered = written && known.length > 0
  const column = numbered ? between + Math.max(...known.map(({ number }) => wideOf(number))) : 0
  const room = width - Math.max(lineLeast.width, width * lineLeast.share) - column
  const end = x + width
  const texts = earlier.flatMap(({ figure, number }, index): RowText[] => {
    if (figure !== null && !numbered) return []
    const at = numbered ? Math.max(x, end - wideOf(number)) : x
    return [{ index, text: number, x: at, style }]
  })
  return { width: Math.max(0, end - x - column), texts, whole: room >= 0 }
}

/**
 * Where a number `wide` starts: in its year's bar, or `after` that bar or its circle, or null with no
 * room.
 */
function numberPlaceOf(
  { x, width }: Column,
  bar: { from: number; to: number } | null,
  after: number,
  wide: number,
  inset: number,
): number | null {
  if (bar && wide + inset * 2 <= bar.to - bar.from) return bar.from + inset
  return after + wide <= x + width + 1 ? after : null
}
