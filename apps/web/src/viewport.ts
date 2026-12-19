import { useSyncExternalStore } from 'react'
import { twoMonthsQuery } from './custom-range.ts'

function subscribeToViewport(onChange: () => void): () => void {
  const query = window.matchMedia(twoMonthsQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Whether the viewport is at least `twoMonthsQuery` wide (40rem): desktop controls bar, desktop
 * date picker, and desktop video list table. Below 40rem, phone layouts apply behind their flags.
 */
export function useWideViewport(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(twoMonthsQuery).matches,
    // Only the tests' server renderer reads this, as no server renders the app: desktop width.
    () => true,
  )
}
