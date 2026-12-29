import { DURATION_BADGE_TEXT } from './thumbnail-sizes.ts'

/** `hh:mm:ss`. YouTube takes no upload past twelve hours. */
const MOST_DIGITS = 6
const LONGEST_SECONDS = 99 * 3600 + 59 * 60 + 59

const twoDigits = (value: number) => String(value).padStart(2, '0')

/**
 * What the Video length field shows for the text in it. The digits fill a time from the right, as
 * on a phone's timer, so a creator types `1234` and never a colon. `afterCaret` keeps its zeros:
 * with the hour of `1:02:25` erased, the minutes still hold their place. `null` is one digit too
 * many, which the field refuses, since cutting it would leave another time.
 */
export function typedVideoLength(beforeCaret: string, afterCaret = ''): string | null {
  const digits = beforeCaret.replace(/\D/g, '').replace(/^0+/, '') + afterCaret.replace(/\D/g, '')
  if (digits.length > MOST_DIGITS) return null
  if (!digits) return ''
  return digits.padStart(3, '0').replace(/\B(?=(?:\d\d)+$)/g, ':')
}

/**
 * A `typedVideoLength` as YouTube writes it on the badge, where no unit passes 59: `0:90` is
 * `1:30`, and `75:30` is `1:15:30`. Empty, or no time at all, is empty.
 */
export function videoLengthText(typed: string): string {
  const seconds = Math.min(
    typed.split(':').reduce((total, unit) => total * 60 + Number(unit), 0),
    LONGEST_SECONDS,
  )
  if (seconds === 0) return ''
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds % 60)}`
    : `${minutes}:${twoDigits(seconds % 60)}`
}

const MINUTES_ALONE = /^\s*\d{3}:\d\d\s*$/

/**
 * A whole time pasted as minutes alone, or `null`: `120:00` is two hours. Five digits otherwise
 * fill to `1:20:00`.
 */
export const pastedMinutes = (text: string): string | null =>
  MINUTES_ALONE.test(text) ? videoLengthText(text) : null

/** What the badge reads: the typed time, or the default while the field is empty. */
export const durationBadgeText = (typed: string): string =>
  videoLengthText(typed) || DURATION_BADGE_TEXT
