import { lazy, type RefObject, useEffect } from 'react'

export const LazyCustomRangeCalendar = lazy(() =>
  import('./CustomRangeCalendar.tsx').then((module) => ({ default: module.CustomRangeCalendar })),
)

/** The Calendar's day that takes focus in it, the one its arrow keys start from, or null. */
export function focusTargetDayIn(popup: HTMLElement | null): HTMLButtonElement | null {
  return popup?.querySelector<HTMLButtonElement>('[role="grid"] button[tabindex="0"]') ?? null
}

/**
 * Moves focus onto the Calendar's focused day once the lazy Calendar mounts inside `popup`: when
 * the popup holds focus itself (stillstats#209), when focus dropped to the body after switching
 * views inside the picker, or on the next frame when the popup takes focus. Focus on any other
 * control inside the popup stays where it is.
 */
export function FocusDayOnShow({ popup }: { popup: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const shown = popup.current
    if (!shown) return
    const active = document.activeElement
    if (active === shown || active === document.body) {
      focusTargetDayIn(shown)?.focus()
      return
    }
    if (shown.contains(active)) return
    const onFocusIn = (event: FocusEvent) => {
      if (event.target === shown) focusTargetDayIn(shown)?.focus()
    }
    shown.addEventListener('focusin', onFocusIn, { once: true })
    return () => shown.removeEventListener('focusin', onFocusIn)
  }, [popup])
  return null
}
