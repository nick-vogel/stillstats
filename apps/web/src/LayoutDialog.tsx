import type { SavedLayout } from '@creator-analytics/api-types'
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { type LayoutNameAnswer, LayoutNameDialog } from './LayoutNameDialog.tsx'
import {
  applyLayoutQuestionOf,
  currentLayoutMark,
  deleteLayoutLabelOf,
  deleteLayoutText,
  editLayoutText,
  type LayoutChoice,
  type LayoutPick,
  layoutChoicesOf,
  layoutDialogCloseText,
  layoutItemText,
  renameLayoutLabelOf,
  renameLayoutText,
  renameLayoutTitle,
  savedLayoutsLabel,
} from './layout-dialog.ts'
import { editOfferedQueryOf } from './layout-edit.ts'
import { usePreferences } from './preferences.ts'

function subscribeToResize(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** Whether the window is wide enough for edit mode (`editOfferedQueryOf`, stillstats#129, #194). */
export function useEditOffered(besideOpenSidebar: boolean): boolean {
  return useSyncExternalStore(
    subscribeToResize,
    () => window.matchMedia(editOfferedQueryOf(besideOpenSidebar)).matches,
    // No server renders the app.
    () => true,
  )
}

/**
 * The creator's saved layouts in the layout dialog, each with its "Rename" and "Delete", and the
 * name dialog "Rename" opens. It is on the page only while the layout dialog is, so a rename ends
 * with it.
 */
function SavedLayoutChoices({
  id,
  savedChoices,
  choiceButton,
  onRename,
  onRemove,
}: {
  /** The layout dialog's id, which the label's starts with. */
  id: string
  savedChoices: readonly { choice: LayoutChoice; layout: SavedLayout }[]
  choiceButton: (choice: LayoutChoice, descriptionId: string) => ReactNode
  onRename: (id: string, name: string) => Promise<LayoutNameAnswer>
  onRemove: (layout: SavedLayout) => void
}) {
  // The saved layout "Rename" names, while the name dialog is open for it.
  const [renaming, setRenaming] = useState<SavedLayout | null>(null)
  const renameButton = useRef<HTMLElement | null>(null)
  return (
    <>
      {savedChoices.length > 0 && (
        <>
          <p id={`${id}-saved`} className="layout-saved-label">
            {savedLayoutsLabel}
          </p>
          <ul className="layout-choices layout-saved-choices" aria-labelledby={`${id}-saved`}>
            {savedChoices.map(({ choice, layout }) => (
              <li key={layout.id} className="layout-saved-choice">
                {choiceButton(choice, `${id}-${layout.id}`)}
                <button
                  type="button"
                  className="button button-quiet layout-saved-action"
                  aria-label={renameLayoutLabelOf(layout.name)}
                  onClick={(event) => {
                    renameButton.current = event.currentTarget
                    setRenaming(layout)
                  }}
                >
                  {renameLayoutText}
                </button>
                <button
                  type="button"
                  className="button button-quiet layout-saved-action"
                  aria-label={deleteLayoutLabelOf(layout.name)}
                  onClick={() => onRemove(layout)}
                >
                  {deleteLayoutText}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* Inside the popup, so Base UI opens it as a dialog nested in this one. */}
      <LayoutNameDialog
        open={renaming !== null}
        onOpenChange={(next) => {
          if (!next) setRenaming(null)
        }}
        title={renameLayoutTitle}
        initialName={renaming?.name ?? ''}
        returnFocus={renameButton}
        onSubmit={(name) => (renaming ? onRename(renaming.id, name) : Promise.resolve('done'))}
      />
    </>
  )
}

/**
 * The layout dialog (stillstats#128), which the "Layout" item opens from the sidebar's footer and
 * from the header's Menu below 48rem: its title, then one button per built-in layout, Everything
 * then Revenue only, each its name, the current one marked with `aria-current` and a visible mark,
 * and Revenue only described by its line; then, under "Your layouts", the creator's saved layouts in
 * the order they were saved (stillstats#131), each a button marked as the built-ins' are, with
 * "Rename" and "Delete" beside it; then the close button. It opens with focus on the current layout,
 * and gives focus back to `returnFocus` when it closes. A click on the current layout does nothing
 * while its cards and switches are as it gave them. A click on it once they were edited
 * (stillstats#196), as on another, asks first, as it replaces the current layout: a yes calls `onApply` with it
 * and closes the dialog, and a no changes nothing and leaves it open. "Rename" opens the name dialog
 * on top of this one, filled with the name; "Delete" calls `onDelete`, which asks first, and focus
 * goes to the current layout's button, or the first, once it is gone. Escape and a press outside
 * close it, and change nothing. App holds what an apply, a rename and a delete save and send. With
 * `onEdit`, "Edit layout" follows the layouts (stillstats#129): a press closes the dialog without
 * moving focus back, and calls it, which starts edit mode and focuses its first card. App gives it
 * where the grid has its 12 columns (`useEditOffered`), once the server's preferences are known
 * (their read landed, or a reset cleared them), so a draft is never built from the default layout and
 * saved over the stored one. A failed read leaves them unknown, and the button out. On a first run
 * (`firstRun`, stillstats#132) it marks no layout current, as the summary shows the first-run
 * choice, and a click there or on a layout of no cards applies with no question, as no layout on
 * view is replaced (`replaces`).
 */
export function LayoutDialog({
  open,
  onOpenChange,
  returnFocus,
  savedLayouts,
  onApply,
  onRename,
  onDelete,
  onEdit,
  firstRun,
  replaces,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The control focus goes back to once the dialog closes. */
  returnFocus: RefObject<HTMLElement | null>
  /** The creator's saved layouts, none until their read lands or when it failed. */
  savedLayouts: readonly SavedLayout[]
  /** Applies a copy of the layout, once the creator confirms it. */
  onApply: (layout: LayoutPick) => void
  /** Renames the saved layout `id`, answering what the save did. */
  onRename: (id: string, name: string) => Promise<LayoutNameAnswer>
  /** Deletes the saved layout once the creator confirms it, answering whether it is gone. */
  onDelete: (layout: SavedLayout) => Promise<boolean>
  /** Starts edit mode, once the dialog has closed for it; null while edit mode cannot start. */
  onEdit: (() => void) | null
  /** Whether the creator holds no layout yet, whose summary shows the first-run choice. */
  firstRun: boolean
  /** Whether an apply replaces a layout of cards, so a click on a layout asks first. */
  replaces: boolean
}) {
  const { saved, layoutKnown = true } = usePreferences()
  const current = useRef<HTMLButtonElement>(null)
  const builtInList = useRef<HTMLUListElement>(null)
  const id = useId()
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
    if (choice.current && !choice.edited) return
    if (replaces && !window.confirm(applyLayoutQuestionOf(choice.name))) return
    onApply(choice.kind === 'builtIn' ? choice : { kind: 'saved', id: choice.id })
    onOpenChange(false)
  }

  // Once a delete's list has drawn, the first render after it, focus goes to the current layout's button, or the first
  // layout's, as the pressed "Delete" is gone with its row.
  const focusAfterDelete = useRef(false)
  useEffect(() => {
    if (!focusAfterDelete.current) return
    focusAfterDelete.current = false
    ;(current.current ?? builtInList.current?.querySelector('button'))?.focus()
  })

  async function remove(layout: SavedLayout) {
    // Set first, as the answer's list may draw before the delete's promise resolves here.
    focusAfterDelete.current = true
    if (!(await onDelete(layout))) focusAfterDelete.current = false
  }

  // No layout is marked while the creator's is not known, as on a first run (stillstats#169).
  const choices = layoutChoicesOf(saved, savedLayouts, firstRun || !layoutKnown)

  function choiceButton(choice: LayoutChoice, descriptionId: string) {
    return (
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
    )
  }

  const savedChoices = choices.flatMap((choice) => {
    if (choice.kind !== 'saved') return []
    const layout = savedLayouts.find((each) => each.id === choice.id)
    return layout ? [{ choice, layout }] : []
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="layout-dialog"
        initialFocus={current}
        finalFocus={() => (closedToEdit.current ? false : (returnFocus.current ?? true))}
      >
        <DialogTitle>{layoutItemText}</DialogTitle>
        <ul className="layout-choices" ref={builtInList}>
          {choices.map((choice) => {
            if (choice.kind !== 'builtIn') return null
            const descriptionId = `${id}-${choice.key}`
            return (
              <li key={choice.key}>
                {choiceButton(choice, descriptionId)}
                {choice.description && (
                  <p id={descriptionId} className="layout-choice-description">
                    {choice.description}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
        <SavedLayoutChoices
          id={id}
          savedChoices={savedChoices}
          choiceButton={choiceButton}
          onRename={onRename}
          onRemove={(layout) => void remove(layout)}
        />
        {onEdit && (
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
