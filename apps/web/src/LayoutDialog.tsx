import type { BuiltInLayoutKey } from '@creator-analytics/api-types'
import { type RefObject, useId, useRef } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  applyLayoutQuestionOf,
  currentLayoutMark,
  type LayoutChoice,
  layoutChoicesOf,
  layoutDialogCloseText,
  layoutItemText,
} from './layout-dialog.ts'
import { usePreferences } from './preferences.ts'

/**
 * The layout dialog (stillstats#128), which the "Layout" item opens from the sidebar's footer and
 * from the header's Menu below 48rem: its title, then one button per built-in layout, Everything
 * then Revenue only, each its name, the current one marked with `aria-current` and a visible mark,
 * and Revenue only described by its line; then the close button. It opens with focus on the current
 * layout, and gives focus back to `returnFocus` when it closes. A click on the current layout does
 * nothing. A click on the other asks first, as it replaces the current layout: a yes calls
 * `onApply` with its key and closes the dialog, and a no changes nothing and leaves it open. Escape
 * and a press outside close it, and change nothing. App holds what an apply saves and sends.
 */
export function LayoutDialog({
  open,
  onOpenChange,
  returnFocus,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The control focus goes back to once the dialog closes. */
  returnFocus: RefObject<HTMLElement | null>
  /** Applies a copy of the built-in layout, once the creator confirms it. */
  onApply: (layout: BuiltInLayoutKey) => void
}) {
  const { saved } = usePreferences()
  const current = useRef<HTMLButtonElement>(null)
  const id = useId()

  function choose(choice: LayoutChoice) {
    if (choice.current) return
    if (!window.confirm(applyLayoutQuestionOf(choice.name))) return
    onApply(choice.key)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="layout-dialog" initialFocus={current} finalFocus={returnFocus}>
        <DialogTitle>{layoutItemText}</DialogTitle>
        <ul className="layout-choices">
          {layoutChoicesOf(saved).map((choice) => {
            const descriptionId = `${id}-${choice.key}`
            return (
              <li key={choice.key}>
                <button
                  type="button"
                  className="layout-choice"
                  aria-current={choice.current ? 'true' : undefined}
                  aria-describedby={choice.description ? descriptionId : undefined}
                  ref={choice.current ? current : undefined}
                  onClick={() => choose(choice)}
                >
                  <span>{choice.name}</span>
                  {/* The mark is for the eye; `aria-current` says it to assistive technology. */}
                  {choice.current && (
                    <span className="layout-choice-mark" aria-hidden="true">
                      {currentLayoutMark}
                    </span>
                  )}
                </button>
                {choice.description && (
                  <p id={descriptionId} className="layout-choice-description">
                    {choice.description}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
        <DialogClose className="button button-quiet layout-dialog-close">
          {layoutDialogCloseText}
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
