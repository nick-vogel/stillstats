/**
 * The plots' x for the day at `index` of `count` days, from 0 to 1: the index over the last index,
 * and a single day at the middle, where the plots' domain of -1 to 1 draws it.
 */
export function placeOf(index: number, count: number): number {
  return count === 1 ? 0.5 : index / (count - 1)
}

export interface AxisTick {
  place: number
  /** An unlabelled tick marks a period between labels. */
  label: string | null
}

/** Allow a rem per point for the dots and short ticks between labels. */
export function periodDotsFit(count: number, widthRem: number): boolean {
  return count > 1 && widthRem >= count - 1
}

/**
 * Put labels on actual points, including both ends. Try fewer labels until there's room for
 * the text and a gap, accounting for the end labels facing inwards. The axis uses 0.75rem
 * monospace type. Only format candidates, even for a lifetime of daily points.
 */
export function axisTicksOf(
  count: number,
  widthRem: number,
  labelOf: (index: number, previous: number | undefined) => string,
  options: { minorTicks?: boolean; labelCounts?: readonly number[] } = {},
): AxisTick[] {
  if (!count) return []
  if (count === 1) return [{ place: 0.5, label: labelOf(0, undefined) }]
  const last = count - 1
  // Dates get at least 5rem per interval. Short percentage labels can use closer,
  // equally spaced candidates and rely on the text fit below.
  const limit = options.labelCounts
    ? count
    : Math.min(count, Math.max(2, 1 + Math.floor(widthRem / 5)))
  for (const size of options.labelCounts ?? [7, 6, 5, 4, 3, 2]) {
    if (size > limit) continue
    const labels = new Map<number, string>()
    let previous: number | undefined
    let right = 0
    for (let i = 0; i < size; i++) {
      const index = Math.round((i * last) / (size - 1))
      const label = labelOf(index, previous)
      const width = label.length * 0.5
      const x = placeOf(index, count) * widthRem
      const left = index === 0 ? 0 : x - (index === last ? width : width / 2)
      if (size > 2 && i > 0 && left < right + 1) break
      labels.set(index, label)
      previous = index
      right = left + width
    }
    if (labels.size === size) {
      const indices = options.minorTicks
        ? Array.from({ length: count }, (_, i) => i)
        : [...labels.keys()]
      return indices.map((i) => ({ place: placeOf(i, count), label: labels.get(i) ?? null }))
    }
  }
  return []
}

/** A chart axis or marker track, read as its border box, subpixel. */
interface Track {
  getBoundingClientRect(): { readonly width: number }
}

type Resizes<T> = new (onResize: () => void) => { observe(target: T): void; disconnect(): void }

/**
 * Writes the track's width in px, at once and again each time the track resizes, but only
 * when it changed. Returns the release.
 */
export function holdTrackWidthOn<T extends Track>(
  track: T,
  ResizeObserver: Resizes<NoInfer<T>>,
  write: (width: number) => void,
): () => void {
  let written: number | null = null

  function read() {
    const { width } = track.getBoundingClientRect()
    if (width === written) return
    written = width
    write(width)
  }

  const resizes = new ResizeObserver(read)
  resizes.observe(track)
  read()
  return () => resizes.disconnect()
}
