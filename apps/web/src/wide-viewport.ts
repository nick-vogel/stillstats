import { useSyncExternalStore } from 'react'
import { twoMonthsQuery } from './custom-range.ts'

function subscribeToViewport(onChange: () => void): () => void {
  const query = window.matchMedia(twoMonthsQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Whether the screen is at least `twoMonthsQuery` wide, 40rem: two Calendar months, the desktop
 * picker, and the layouts `release_phone_controls` leaves as they are (stillstats#570, #571).
 */
export function useWideViewport(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(twoMonthsQuery).matches,
    // Only the tests' server renderer reads this, as no server renders the app: desktop width.
    () => true,
  )
}

/**
 * Whether a screen takes its phone layout under `release_phone_controls` (stillstats#568): the flag
 * on, which App reads, and the screen below 40rem.
 */
export function usePhoneLayout(phoneControls: boolean): boolean {
  const wide = useWideViewport()
  return phoneControls && !wide
}
