/** The widths, in pixels, that decide whether the processed line shows its text (stillstats#385). */
export interface ProcessedLineWidths {
  /** The controls bar's item the date range and the line share: 0 where nothing is laid out. */
  item: number
  /** The date range's basis, the narrowest the line's text may leave it. */
  basis: number
  /** The gap between the date range and the line. */
  itemGap: number
  /** The text at its full width, whether or not it shows. */
  text: number
  /** The gap between the text and the info button. */
  lineGap: number
  button: number
}

/**
 * Whether the line's item holds the date range at its basis beside the whole line, its text and
 * its info button. An item nothing has laid out keeps the text, as a test renderer draws it.
 */
export function processedTextFitsIn({
  item,
  basis,
  itemGap,
  text,
  lineGap,
  button,
}: ProcessedLineWidths): boolean {
  return item === 0 || item >= basis + itemGap + text + lineGap + button
}

type Resizes<T> = new (onResize: () => void) => { observe(target: T): void; disconnect(): void }

/**
 * Writes whether the processed line's text fits (`processedTextFitsIn`), at once and again each
 * time one of `targets` resizes and the answer changes: the item, which a narrower window or the
 * bar's wrapping resizes, and the text, which a web font landing resizes. Returns the cleanup.
 */
export function holdProcessedTextFitOn<T>(
  targets: readonly T[],
  read: () => ProcessedLineWidths,
  ResizeObserver: Resizes<NoInfer<T>>,
  write: (fits: boolean) => void,
): () => void {
  let written: boolean | null = null

  function fit() {
    const fits = processedTextFitsIn(read())
    if (fits === written) return
    written = fits
    write(fits)
  }

  const resizes = new ResizeObserver(fit)
  for (const target of targets) resizes.observe(target)
  fit()
  return () => resizes.disconnect()
}
