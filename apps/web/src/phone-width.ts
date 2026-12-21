import { useSyncExternalStore } from 'react'

/**
 * From this width up a screen keeps its desktop layout, and below it the phone layout of epic
 * stillstats#568 applies (direction C, "Chart first"): the web app's narrow breakpoint, where the
 * summary already goes to one column and the date picker becomes a sheet.
 */
export const desktopLayoutQuery = '(min-width: 40rem)'

function subscribeToWidth(onChange: () => void): () => void {
  const query = window.matchMedia(desktopLayoutQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the window is narrower than `desktopLayoutQuery`, read again on every change. */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(
    subscribeToWidth,
    () => !window.matchMedia(desktopLayoutQuery).matches,
    // No server renders the app: the desktop layout.
    () => false,
  )
}
