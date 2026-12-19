import { useSyncExternalStore } from 'react'

/**
 * The web app's 40rem breakpoint (`app.css`'s `max-width: 40rem` rules): desktop controls bar,
 * two-month calendar, and desktop video list table at or above 40rem; phone layouts below it.
 */
export const wideViewportQuery = '(min-width: 40rem)'

function subscribeToViewport(onChange: () => void): () => void {
  const query = window.matchMedia(wideViewportQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the viewport is at least `wideViewportQuery` (40rem) wide. */
export function useWideViewport(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(wideViewportQuery).matches,
    // Only the tests' server renderer reads this, as no server renders the app: desktop width.
    () => true,
  )
}
