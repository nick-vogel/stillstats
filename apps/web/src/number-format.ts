const formats = new WeakMap<typeof Intl.NumberFormat, Map<string, Intl.NumberFormat>>()

/**
 * The number format of `options`, built once and kept. Building one costs far more than using it,
 * and the numbers table asks for the same few for every cell it draws. They are kept per
 * `Intl.NumberFormat`, so a stand-in for the reader's language never gets another's format.
 */
export function numberFormatOf(
  options: Intl.NumberFormatOptions,
  locale?: string,
): Intl.NumberFormat {
  const { NumberFormat } = Intl
  const kept = formats.get(NumberFormat) ?? new Map<string, Intl.NumberFormat>()
  formats.set(NumberFormat, kept)
  const key = JSON.stringify([locale, options])
  const format = kept.get(key) ?? new NumberFormat(locale, options)
  kept.set(key, format)
  return format
}
