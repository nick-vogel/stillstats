import type { BuiltInLayoutKey } from '@creator-analytics/api-types'
import { type RefObject, useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  applyLayoutQuestionOf,
  currentLayoutMark,
  editLayoutText,
  type LayoutChoice,
  layoutChoicesOf,
  layoutDialogCloseText,
  layoutItemText,
} from './layout-dialog.ts'
import { editOfferedQuery } from './layout-edit.ts'
import { usePreferences } from './preferences.ts'

function subscribeToEditOffered(onChange: () => void): () => void {
  const query = window.matchMedia(editOfferedQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the window is wide enough for edit mode (`editOfferedQuery`, stillstats#129). */
export function useEditOffered(): boolean {
  return useSyncExternalStore(
    subscribeToEditOffered,
    () => window.matchMedia(editOfferedQuery).matches,
    // No server renders the app.
    () => true,
  )
}

/**
 * The layout dialog (stillstats#128), which the "Layout" item opens from the sidebar's footer and
 * from the header's Menu below 48rem: its title, then one button per built-in layout, Everything
 * then Revenue only, each its name, the current one marked with `aria-current` and a visible mark,
 * and Revenue only described by its line; then the close button. It opens with focus on the current
 * layout, and gives focus back to `returnFocus` when it closes. A click on the current layout does
 * nothing. A click on the other asks first, as it replaces the current layout: a yes calls
 * `onApply` with its key and closes the dialog, and a no changes nothing and leaves it open. Escape
 * and a press outside close it, and change nothing. App holds what an apply saves and sends. From
 * 48rem wide (`useEditOffered`) "Edit layout" follows the layouts (stillstats#129): a press closes
 * the dialog without moving focus back, and calls `onEdit`, which starts edit mode and focuses its
 * first card. It waits for `onEdit`, which App gives once the server's preferences are known (their
 * read landed, or a reset cleared them), so a draft is never built from the default layout and saved
 * over the stored one. A failed read leaves them unknown, and the button out.
 */
export function LayoutDialog({
  open,
  onOpenChange,
  returnFocus,
  onApply,
  onEdit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The control focus goes back to once the dialog closes. */
  returnFocus: RefObject<HTMLElement | null>
  /** Applies a copy of the built-in layout, once the creator confirms it. */
  onApply: (layout: BuiltInLayoutKey) => void
  /** Starts edit mode, once the dialog has closed for it; null while edit mode cannot start yet. */
  onEdit: (() => void) | null
}) {
  const { saved } = usePreferences()
  const current = useRef<HTMLButtonElement>(null)
  const id = useId()
  const editOffered = useEditOffered()
  // Whether this close is "Edit layout"'s, which leaves focus to edit mode.
  const closedToEdit = useRef(false)
  useEffect(() => {
    if (open) closedToEdit.current = false
  }, [open])

  function edit(start: () => void) {
    closedToEdit.current = true
    onOpenChange(false)
    start()
  }

  function choose(choice: LayoutChoice) {
    if (choice.current) return
    if (!window.confirm(applyLayoutQuestionOf(choice.name))) return
    onApply(choice.key)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="layout-dialog"
        initialFocus={current}
        finalFocus={() => (closedToEdit.current ? false : (returnFocus.current ?? true))}
      >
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
        {editOffered && onEdit && (
          <button type="button" className="button layout-dialog-edit" onClick={() => edit(onEdit)}>
            {editLayoutText}
          </button>
        )}
        <DialogClose className="button button-quiet layout-dialog-close">
          {layoutDialogCloseText}
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
