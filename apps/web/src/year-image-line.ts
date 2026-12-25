import { bodyStyle, displayStyle, type Mark, type Ruler } from './year-image-text.ts'

// The number line of a **Year image** (stillstats#688), for a metric with a year below zero: each
// year is a dot at its figure, and every line of one metric has one scale, so its marks at zero stand
// one under another.

export interface NumberLine {
  x: number
  width: number
  /** The figures at its two ends, zero between them. */
  low: number
  high: number
}

const dotRadius = { selected: 5.5, earlier: 4.5 }
/** What the scale leaves at each end of the line, so the dot of the lowest or highest year is whole. */
const endSpace = 7
/** How far the mark at zero stands over the line, and under it. */
const markRise = 6
/** The least space between a total and the label over it, and the marks under it. */
const clear = { label: 4, line: 3 }
/** How far a figure's comma hangs under its baseline, as a share of its size. */
const commaDrop = 0.2
/** The "0" under the selected year's mark, and how far its baseline is under the line. */
const zeroStyle = bodyStyle(11)
const zeroDrop = 18

function placeOn({ x, width, low, high }: NumberLine, figure: number): number {
  return x + endSpace + ((figure - low) / (high - low)) * (width - endSpace * 2)
}

/** One year's line at the height `y`: the line, zero, the way from there to its dot, and the dot. */
function yearMarksOf(line: NumberLine, figure: number, y: number, open: boolean): Mark[] {
  const [zero, at] = [placeOn(line, 0), placeOn(line, figure)]
  const heavy = open ? 1.5 : 3
  const stem = { x: Math.min(zero, at), y: y - heavy / 2, width: Math.abs(at - zero) }
  return [
    { kind: 'axis', x: line.x, y: y - 0.5, width: line.width, height: 1 },
    { kind: 'zero', x: zero - 0.5, y: y - markRise, width: 1, height: markRise * 2 },
    ...(figure === 0 ? [] : [{ kind: 'stem' as const, ...stem, height: heavy }]),
    { kind: 'dot', x: at, y, radius: open ? dotRadius.earlier : dotRadius.selected, open },
  ]
}

/** An earlier year's line, in the middle of its row. */
export function earlierLineMarksOf(line: NumberLine, figure: number, y: number): Mark[] {
  return yearMarksOf(line, figure, y, true)
}

/** What a total leaves clear over itself, and between its comma and the line under it. */
const spaces = clear.label + clear.line + markRise

/** The height of a total of `size` over its line, with what is under the line. */
function heightOver(ruler: Ruler, size: number, under: number): number {
  return ruler.riseOf(displayStyle(size)) + size * commaDrop + spaces + under
}

/** The height a total of `size` takes over its line, with "0" under it. */
export function lineHeightOf(ruler: Ruler, size: number): number {
  return heightOver(ruler, size, zeroDrop + 1)
}

/**
 * The largest total with room over its line in `height`. It leaves "0" its room under the line, but
 * where that would cost the total over a quarter of its size, "0" goes.
 */
export function largestOverLineOf(ruler: Ruler, height: number): number {
  const share = ruler.riseOf(displayStyle(100)) / 100 + commaDrop
  const sizeWith = (under: number) => (height - spaces - under) / share
  const [labelled, bare] = [sizeWith(zeroDrop + 1), sizeWith(markRise)]
  return labelled >= bare * 0.75 ? labelled : bare
}

/**
 * Where the selected year's line goes in `height`, for the largest total of `size` over a line of
 * the block, and whether "0" has room under it. Two number lines side by side stand level.
 */
export function selectedLineOf(ruler: Ruler, size: number, top: number, height: number) {
  const labelled = lineHeightOf(ruler, size) <= height + 0.01
  const under = labelled ? zeroDrop + 1 : markRise
  const above = heightOver(ruler, size, 0)
  return { y: top + (height - above - under) / 2 + above, labelled }
}

/** The selected year: its total in ink over its line, and "0" under the mark at zero. */
export function selectedLineMarksOf(
  ruler: Ruler,
  line: NumberLine,
  { total, figure, size }: { total: string; figure: number; size: number },
  { y, labelled }: { y: number; labelled: boolean },
): Mark[] {
  const base = y - markRise - clear.line - size * commaDrop
  const zero = placeOn(line, 0) - ruler.widthOf('0', zeroStyle) / 2
  const label = { text: '0', x: zero, y: y + zeroDrop, style: zeroStyle }
  return [
    { kind: 'text', text: total, x: line.x, y: base, style: displayStyle(size), ink: 'ink' },
    ...yearMarksOf(line, figure, y, false),
    ...(labelled ? [{ kind: 'text' as const, ...label, ink: 'inkSoft' as const }] : []),
  ]
}
