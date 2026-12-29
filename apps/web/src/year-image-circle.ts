import { displayStyle, type Mark, type Ruler } from './year-image-text.ts'

// The circles of a **Year image** (stillstats#688), for average view percentage: each year is one,
// filled to its share of 100%, the selected year's large and an earlier one's small, with its number
// beside it. A year over 100%, as rewatched Shorts can reach, fills its own and the number says the
// rest.

/** The band of the selected year's circle, as a share of its width. */
const band = 0.15
/** How far across the circle's opening its total may reach, corner to corner, clear of the band. */
const opening = 0.87
/** The most of its column a circle takes with its total beside it. */
const besideMost = 0.37
/** The most an earlier year's circle grows to, whatever its row's height, and the space past it. */
const earlierMost = 17
const pastCircle = 7

/** The space between a circle and the total beside it. */
function spaceBeside(width: number): number {
  return Math.max(8, width * 0.12)
}

function shareOf(figure: number): number {
  return Math.min(1, Math.max(0, figure / 100))
}

/** The selected year's circle in its column, and the largest its total can be there. */
export interface SelectedCircle {
  width: number
  inside: boolean
  size: number
}

/**
 * The selected year's circle, as large as its place allows. Its total stands inside, or past it where
 * the circle is too small to hold it at `least`.
 */
export function selectedCircleOf(
  ruler: Ruler,
  total: string,
  { width, height }: { width: number; height: number },
  least: number,
): SelectedCircle {
  const style = displayStyle(100)
  const unit = ruler.widthOf(total, style) / 100
  const large = Math.min(width, height)
  const inside = (large * (1 - band * 2) * opening) / Math.hypot(unit, ruler.riseOf(style) / 100)
  if (inside >= least) return { width: large, inside: true, size: inside }
  const small = Math.min(height, width * besideMost)
  return { width: small, inside: false, size: (width - small - spaceBeside(small)) / unit }
}

export function selectedCircleMarksOf(
  ruler: Ruler,
  { width, inside }: SelectedCircle,
  { total, figure, size }: { total: string; figure: number; size: number },
  { x, middle }: { x: number; middle: number },
): Mark[] {
  const style = displayStyle(size)
  const [radius, y] = [width / 2, middle + ruler.riseOf(style) / 2]
  const start = inside ? (width - ruler.widthOf(total, style)) / 2 : width + spaceBeside(width)
  const circle = { x: x + radius, y: middle, radius, thick: width * band }
  return [
    { kind: 'circle', ...circle, share: shareOf(figure), soft: false },
    { kind: 'text', text: total, x: x + start, y, style, ink: 'ink' },
  ]
}

function earlierRadiusOf(row: number): number {
  return Math.min(row / 2, earlierMost)
}

/** Where the number of an earlier year starts, from the left edge of its circle. */
export function pastCircleOf(row: number): number {
  return earlierRadiusOf(row) * 2 + pastCircle
}

/** An earlier year's circle, in the middle of its row. */
export function earlierCircleOf(figure: number, x: number, middle: number, row: number): Mark {
  const radius = earlierRadiusOf(row)
  const circle = { x: x + radius, y: middle, radius, thick: Math.max(2.5, radius * 0.3) }
  return { kind: 'circle', ...circle, share: shareOf(figure), soft: true }
}
