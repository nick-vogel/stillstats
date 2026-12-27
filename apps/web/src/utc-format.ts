const formats = new WeakMap<typeof Intl.DateTimeFormat, Map<string, Intl.DateTimeFormat>>()

/**
 * The date format of `options` in UTC, built once and kept. Building one costs far more than using
 * it, and a chart asks for the same one for every day it draws. They are kept per
 * `Intl.DateTimeFormat`, so a stand-in for the reader's language never gets another's format.
 */
export function utcFormatOf(
  options: Intl.DateTimeFormatOptions,
  locale?: string,
): Intl.DateTimeFormat {
  const { DateTimeFormat } = Intl
  const kept = formats.get(DateTimeFormat) ?? new Map<string, Intl.DateTimeFormat>()
  formats.set(DateTimeFormat, kept)
  const key = JSON.stringify([locale, options])
  const format = kept.get(key) ?? new DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
  kept.set(key, format)
  return format
}

/** A YYYY-MM-DD day as the reader's locale writes it, with the parts `options` names. */
export function dayTextOf(
  day: string,
  options: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  const date = new Date(`${day}T00:00:00Z`)
  // `format` throws on an invalid date, where `toLocaleDateString` says so.
  return Number.isNaN(date.getTime()) ? String(date) : utcFormatOf(options, locale).format(date)
}
