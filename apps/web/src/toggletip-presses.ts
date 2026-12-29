// The presses a toggletip's tests send in happy-dom (stillstats#255, stillstats#383), and the open
// toggletips they read. The toggletip is Base UI's Popover, portalled to the document's body, so the
// open ones are found there, by their role. happy-dom activates no button from a key and moves no
// focus on a press, so Enter is sent with the click of detail 0 a browser sends, and a press outside
// sends the press's events to the body and takes focus off the popup itself, as a browser does
// (app-*.test.ts's header holds the same caveats). Base UI gives focus back after a press outside only
// where `focus()` reads its `preventScroll` option, which happy-dom's does not, so the press outside
// lends it a `focus()` that reads it, as a browser's does. The browser walk opens a toggletip with a
// real press and a real Enter in Chrome, and closes it with a real Escape.

import { act } from 'react'
import { onTestFinished, vi } from 'vitest'
import { settle } from './fake-api.ts'

/** The open toggletips, found by their role in the document's body, as their name and texts. */
export function openToggletips(): { name: string | null; texts: (string | null)[] }[] {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].map((dialog) => ({
    name: dialog.getAttribute('aria-label'),
    texts: [...dialog.querySelectorAll('p')].map(({ textContent }) => textContent),
  }))
}

/** How many times `text` shows in the document. */
export function timesShown(text: string): number {
  return (document.body.textContent ?? '').split(text).length - 1
}

export async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

/** Sends `key` to the focused element, as a keyboard does. */
export async function press(key: string): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await settle()
}

/**
 * Sends Enter to the focused button as a keyboard does, with the click whose detail is 0 that a
 * browser activates the button with unless a handler prevents the key.
 */
export async function pressEnter(): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    const keptDown = target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
    if (keptDown) {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }))
    }
    target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
  })
  await settle()
}

/**
 * A press on nothing outside the toggletip, as a browser sends it. Base UI gives focus back to the
 * button after a press outside only where `focus()` reads its `preventScroll` option, as Chrome,
 * Safari and Firefox do; happy-dom reads no option, so for the press its `focus()` reads it too.
 */
export async function pressOutside(): Promise<void> {
  const focus = HTMLElement.prototype.focus
  const readsOptions = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
    this: HTMLElement,
    options?: FocusOptions,
  ) {
    void options?.preventScroll
    focus.call(this)
  })
  onTestFinished(() => readsOptions.mockRestore())
  await act(async () => {
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    // A browser takes focus off the popup when the press lands on nothing focusable; happy-dom
    // moves no focus on a press, so the test does.
    ;(document.activeElement as HTMLElement | null)?.blur()
    document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  })
  await settle()
}
