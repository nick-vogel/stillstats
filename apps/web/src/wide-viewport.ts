import { useSyncExternalStore } from 'react'
import { twoMonthsQuery } from './custom-range.ts'

function subscribeTo(media: string): (onChange: () => void) => () => void {
  return (onChange) => {
    const query = window.matchMedia(media)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }
}

/** Whether `media` matches, read again on every change that `subscribe` hears. */
function useMedia(media: string, subscribe: ReturnType<typeof subscribeTo>): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(media).matches,
    // Only the tests' server renderer reads this, as no server renders the app: a desktop window.
    () => true,
  )
}

const subscribeToViewport = subscribeTo(twoMonthsQuery)

/**
 * Whether the screen is at least `twoMonthsQuery` wide, 40rem: two Calendar months, the desktop
 * picker, and the controls bar that sticks (stillstats#570). Below it the phone layout of epic
 * stillstats#568 applies (direction C, "Chart first").
 */
export const useWideViewport = () => useMedia(twoMonthsQuery, subscribeToViewport)

/**
 * The date range picker opens its desktop panel on a screen at least 40rem wide and 40rem tall,
 * and its phone sheet on any other (stillstats#608). The panel stands 509px tall at 1440x900 and
 * opens 115px from the top, under the date range field, so it needs about 624px to show whole: on
 * a phone held sideways, or a desktop window at 200% zoom, it left its choices a strip.
 */
export const pickerPanelQuery = '(min-width: 40rem) and (min-height: 40rem)'

const subscribeToPickerPanel = subscribeTo(pickerPanelQuery)

/**
 * Whether the date range picker opens its desktop panel (`pickerPanelQuery`), read apart from
 * `useWideViewport`, so the screens laid out by width keep their rule.
 */
export const usePickerPanel = () => useMedia(pickerPanelQuery, subscribeToPickerPanel)
