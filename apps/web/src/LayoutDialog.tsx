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

/** A saved layout as its "Rename" and "Delete" name it. */
type NamedLayout = Pick<SavedLayout, 'id' | 'name'>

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
  savedChoices: readonly Extract<LayoutChoice, { kind: 'saved' }>[]
  choiceButton: (choice: LayoutChoice, descriptionId: string) => ReactNode
  onRename: (id: string, name: string) => Promise<LayoutNameAnswer>
  onRemove: (layout: NamedLayout) => void
}) {
  // The saved layout "Rename" names, while the name dialog is open for it.
  const [renaming, setRenaming] = useState<NamedLayout | null>(null)
  const renameButton = useRef<HTMLElement | null>(null)
  return (
    <>
      {savedChoices.length > 0 && (
        <>
          <p id={`${id}-saved`} className="layout-saved-label">
            {savedLayoutsLabel}
          </p>
          <ul className="layout-choices layout-saved-choices" aria-labelledby={`${id}-saved`}>
            {savedChoices.map((choice) => (
              <li key={choice.id} className="layout-saved-choice">
                {choiceButton(choice, `${id}-${choice.id}`)}
                <button
                  type="button"
                  className="button button-quiet layout-saved-action"
                  aria-label={renameLayoutLabelOf(choice.name)}
                  onClick={(event) => {
                    renameButton.current = event.currentTarget
                    setRenaming(choice)
                  }}
                >
                  {renameLayoutText}
                </button>
                <button
                  type="button"
                  className="button button-quiet layout-saved-action"
                  aria-label={deleteLayoutLabelOf(choice.name)}
                  onClick={() => onRemove(choice)}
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
 * The layout dialog (stillstats#128): the built-in layouts, then the creator's saved ones
 * (stillstats#131). A click on the current layout does nothing while its cards and switches are as
 * it gave them; once they were edited (stillstats#196), it asks first, as a click on another does,
 * since it replaces the current layout. App gives `onEdit` only once the server's preferences are
 * known (their read landed, or a reset cleared them), so a draft is never built from the default
 * layout and saved over the stored one: a failed read leaves the button out.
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
  onDelete: (layout: NamedLayout) => Promise<boolean>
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

  async function remove(layout: NamedLayout) {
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

  const savedChoices = choices.filter((choice) => choice.kind === 'saved')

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
