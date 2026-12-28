import { newTabLink, whenOpened } from './dom.ts'
import type { AskBackground } from './messages.ts'
import type { PopupLink } from './popup.ts'
import { sendOnce } from './surfaces/line-clicks.ts'

/** A popup link that opens in a new tab, and asks the background to send its usage event. */
export function linkElement({
  document,
  link: { text, href, clickEvent },
  ask,
  onClick,
}: {
  document: Document
  link: PopupLink
  ask: AskBackground
  onClick?: (() => void) | undefined
}): HTMLAnchorElement {
  function opened(): void {
    onClick?.()
    // Not awaited: the message leaves inside the click, before the browser opens the tab and
    // closes the popup.
    if (clickEvent) sendOnce(ask, clickEvent)
  }
  return whenOpened(newTabLink(document, { text, href }), opened)
}
