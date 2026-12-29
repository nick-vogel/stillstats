import { DURATION_BADGE_TEXT } from './thumbnail-sizes.ts'

const TIME = /^(?:(\d{1,3}):)?(\d{1,3}):([0-5]\d)$/

/**
 * The time a creator typed, as YouTube writes it on the badge, or `null` when it is not a time.
 * YouTube starts at the first unit that counts and never shows sixty minutes, so `05:12` is `5:12`
 * and `75:30` is `1:15:30`. The digit caps keep a pasted run of digits off the badge.
 */
export function videoLengthText(typed: string): string | null {
  const match = TIME.exec(typed.trim())
  if (!match) return null
  const [, hoursTyped, minutesTyped, seconds] = match
  const minutes = Number(minutesTyped)
  if (hoursTyped !== undefined && (minutesTyped?.length !== 2 || minutes > 59)) return null

  const hours = Number(hoursTyped ?? 0) + Math.floor(minutes / 60)
  const minutesLeft = minutes % 60
  return hours > 0
    ? `${hours}:${String(minutesLeft).padStart(2, '0')}:${seconds}`
    : `${minutesLeft}:${seconds}`
}

/** What the badge reads: the typed time, or the default while the field holds no time. */
export const durationBadgeText = (typed: string): string =>
  videoLengthText(typed) ?? DURATION_BADGE_TEXT
