/**
 * The most bytes, uncompressed, the web app's initial JavaScript may weigh: the entry and every
 * script the page loads or preloads, not the chunks a dynamic import loads later.
 *
 * 679,579 bytes plus 10%: the six initial files production served at /app/ on 2026-12-04, after
 * stillstats#146 split the bundle (docs/performance/baseline.md, suspect 7 and cause 4). Raise it
 * only with a new measurement and the reason the startup cost is worth it.
 */
export const initialJavaScriptBudget = 747_537

/** One script the page loads before its first render, by its URL, and its size on disk. */
export type InitialScript = { url: string; bytes: number }

/** The scripts a page loads before its first render, by `<script src>` and `modulepreload`. */
export function initialScriptsIn(html: string): string[] {
  const urls = [...html.matchAll(/<(script|link)\b[^>]*>/gi)].flatMap(([tag, name = '']) => {
    if (name.toLowerCase() === 'script') return /\bsrc="([^"]+)"/i.exec(tag)?.[1] ?? []
    if (!/\brel="modulepreload"/i.test(tag)) return []
    return /\bhref="([^"]+)"/i.exec(tag)?.[1] ?? []
  })
  return [...new Set(urls)]
}

/**
 * Undefined when the files together weigh no more than `budget`, else the message a failed build
 * shows: the total, the excess over the budget, and each file with its size, largest first.
 */
export function initialJavaScriptOverBudget(
  files: InitialScript[],
  budget: number,
): string | undefined {
  const total = files.reduce((sum, { bytes }) => sum + bytes, 0)
  if (total <= budget) return undefined

  const format = (bytes: number) => bytes.toLocaleString('en-US')
  const sizes = [...files]
    .sort((a, b) => b.bytes - a.bytes)
    .map(({ url, bytes }) => ({ url, size: format(bytes) }))
  const width = Math.max(...sizes.map(({ size }) => size.length))
  return [
    `The web app's initial JavaScript is ${format(total)} bytes, ${format(total - budget)} over its budget of ${format(budget)}:`,
    ...sizes.map(({ url, size }) => `  ${size.padStart(width)}  ${url}`),
  ].join('\n')
}
