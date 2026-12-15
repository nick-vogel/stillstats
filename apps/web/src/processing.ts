import type { CustomRange, VideoRow } from '@creator-analytics/api-types'

export const notProcessedText =
  'YouTube has not processed this video yet. Its numbers usually appear two to three days after it goes live.'

// Whether each video the page has had an answer for awaits processing, by id: the list unmounts
// when a video's screen opens, and the screen has only the id from the address. The flag does not
// depend on the window, so one per video is enough.
const awaitingVideos = new Map<string, boolean>()

/** Remembers whether each video awaits processing, replacing what an earlier answer said. */
export function rememberAwaitingProcessingOf(
  videos: readonly Pick<VideoRow, 'id' | 'awaitingProcessing'>[],
): void {
  for (const { id, awaitingProcessing } of videos) awaitingVideos.set(id, awaitingProcessing)
}

/** Whether the page's last answer for a video said Google has not processed it, false for none. */
export function awaitingProcessingFor(videoId: string): boolean {
  return awaitingVideos.get(videoId) ?? false
}

/**
 * A count of days, "1 day" in the singular and every other count in the plural. Nick asked for the
 * singular on 2026-10-10 for the creator-analytics#64 PR, in the partial label and the video's age.
 */
export function dayCountOf(count: number): string {
  return `${count} ${count === 1 ? 'day' : 'days'}`
}

/**
 * The "N of M days" label: the days held of a span's days, its unit following the span's length,
 * so a one-day span reads "0 of 1 day". Every partial span says it this way: a window after
 * publish, a range the stored history holds part of, and a grouped period the range holds part of.
 */
export function heldDaysLabelOf(held: number, of: number): string {
  return `${held} of ${dayCountOf(of)}`
}

/** The days of a window after publish Google has processed for a partial video, or null. */
export function partialLabelOf({ partial }: Pick<VideoRow, 'partial'>): string | null {
  return partial ? heldDaysLabelOf(partial.days, partial.of) : null
}

/** A YYYY-MM-DD day in the long date format of the reader's locale, "12 March 2019" in en-GB. */
export function longDateOf(day: string, locale?: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, {
    dateStyle: 'long',
    timeZone: 'UTC',
  })
}

/**
 * A dash or tilde between a range's two ends, as a locale writes it, and the spaces around it: at
 * the end of the part before the end date, since that part can carry the start's own suffix first,
 * as Kyrgyz's '-ж. - ' does.
 */
const rangeSeparator = /\s*[-\u2013\u2014~\uFF5E]\s*$/u

/**
 * A range of YYYY-MM-DD days formatted with `options` in UTC, its two ends joined by "to" and
 * sharing what they share as the reader's locale writes a range.
 */
export function formattedRangeOf(
  { from, to }: CustomRange,
  options: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
  const parts = format.formatRangeToParts(
    new Date(`${from}T00:00:00Z`),
    new Date(`${to}T00:00:00Z`),
  )
  // The locale's separator is the part just before the end's first part.
  const separator = parts.findIndex(({ source }) => source === 'endRange') - 1
  return parts
    .map(({ value }, index) =>
      index === separator ? value.replace(rangeSeparator, ' to ') : value,
    )
    .join('')
}

/**
 * A range of YYYY-MM-DD days in the long date format of the reader's locale (`longDateOf`), its two
 * ends joined by "to" and sharing what they share, as the locale writes a range: "2 to 31 October
 * 2026", "18 October to 14 November 2026" and "31 December 2022 to 31 December 2023" in en-GB, and
 * the day alone for a one-day range, "11 December 2026" (stillstats#493, Decisions, item 3).
 */
export function longRangeOf(range: CustomRange, locale?: string): string {
  return formattedRangeOf(range, { dateStyle: 'long' }, locale)
}

/** The note on how current a screen's numbers are. */
export function delayNoteOf(lastProcessedDay: string, locale?: string): string {
  return `YouTube has processed data up to ${longDateOf(lastProcessedDay, locale)}. New numbers usually take two to three days to appear.`
}

// The controls bar's line and its info button's name. Approved word for word in stillstats#385. Change them only with Nick.
export const processedNoteName = 'About the processed data'

/** The controls bar's line on how current a screen's numbers are, "Data through <long date>". */
export function dataThroughOf(lastProcessedDay: string, locale?: string): string {
  return `Data through ${longDateOf(lastProcessedDay, locale)}`
}
