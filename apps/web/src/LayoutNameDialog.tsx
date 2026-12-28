import {
  cleanLayoutName,
  feedbackLengthOf,
  savedLayoutNameLimit,
} from '@creator-analytics/api-types'
import { type FormEvent, type RefObject, useEffect, useId, useRef, useState } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  layoutLimitMessage,
  layoutNameCancelText,
  layoutNameLabel,
  layoutNameSaveText,
  layoutNameTakenMessage,
} from './layout-dialog.ts'

/**
 * What a name's save did: saved (`done`), refused as a name one of the creator's saved layouts
 * holds (`taken`), refused as one more than the most saved layouts a creator holds (`full`), or
 * failed, which App says in the toast.
 */
export type LayoutNameAnswer = 'done' | 'taken' | 'full' | 'failed'

const refusalMessages = { taken: layoutNameTakenMessage, full: layoutLimitMessage }

/**
 * Holds the field to the name limit, counted as the API counts it, an emoji as one: `maxLength`
 * counts most emoji as two. What was just typed, pasted or dropped is cut, as a browser cuts it, and
 * the text after it stays. The new text ends where the selection does: Chrome selects dropped text.
 */
function holdToNameLimit(field: HTMLInputElement): void {
  if (feedbackLengthOf(field.value) <= savedLayoutNameLimit) return
  const end = field.selectionEnd ?? field.value.length
  const after = field.value.slice(end)
  const room = Math.max(0, savedLayoutNameLimit - feedbackLengthOf(after))
  const before = [...field.value.slice(0, end)].slice(0, room).join('')
  field.value = before + after
  field.setSelectionRange(before.length, before.length)
}

function NameForm({
  initialName,
  onSubmit,
  onDone,
}: {
  initialName: string
  onSubmit: (name: string) => Promise<LayoutNameAnswer>
  onDone: () => void
}) {
  const [name, setName] = useState(initialName)
  const [refusal, setRefusal] = useState<'taken' | 'full' | null>(null)
  const [busy, setBusy] = useState(false)
  const fieldId = useId()
  const refusalId = useId()
  const cleaned = cleanLayoutName(name)
  // Whether this form is still on the page once its save answers: one cancelled meanwhile closes no
  // dialog opened after it (stillstats#187).
  const onView = useRef(false)
  useEffect(() => {
    onView.current = true
    return () => {
      onView.current = false
    }
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (cleaned === '' || busy) return
    setBusy(true)
    const answer = await onSubmit(cleaned)
    if (!onView.current) return
    if (answer === 'done') {
      onDone()
      return
    }
    setBusy(false)
    setRefusal(answer === 'failed' ? null : answer)
  }

  return (
    <form className="layout-name-form" onSubmit={submit}>
      <label htmlFor={fieldId}>{layoutNameLabel}</label>
      <input
        id={fieldId}
        type="text"
        className="layout-name-field"
        value={name}
        autoComplete="off"
        aria-invalid={refusal ? 'true' : undefined}
        aria-describedby={refusal ? refusalId : undefined}
        onChange={(event) => {
          // Text an input method is still composing is cut once it is whole.
          if (!(event.nativeEvent as InputEvent).isComposing) holdToNameLimit(event.target)
          setName(event.target.value)
          setRefusal(null)
        }}
        onCompositionEnd={(event) => {
          holdToNameLimit(event.currentTarget)
          setName(event.currentTarget.value)
        }}
      />
      {refusal && (
        <p id={refusalId} className="layout-name-taken" role="alert">
          {refusalMessages[refusal]}
        </p>
      )}
      <div className="layout-name-actions">
        <button
          type="submit"
          className="button layout-name-action"
          disabled={cleaned === '' || busy}
        >
          {layoutNameSaveText}
        </button>
        <DialogClose className="button button-quiet layout-name-action">
          {layoutNameCancelText}
        </DialogClose>
      </div>
    </form>
  )
}

/**
 * The dialog that asks a saved layout's name (stillstats#131), for "Save as new layout" in edit
 * mode and for "Rename" in the layout dialog, inside which it opens as a nested dialog: its title, a
 * "Name" field filled with `initialName` and held to the name limit, "Save", disabled until the
 * field holds a name once cleaned, and "Cancel". "Save" calls `onSubmit` with the cleaned name: a
 * saved name closes the dialog, focus going to `doneFocus` when given; a name already held, or a
 * creator who holds the most saved layouts already, keeps it open with what was typed and says so;
 * a failure keeps it open too, and App's toast says it. "Cancel", Escape and a press outside close
 * it with nothing saved. Focus goes back to `returnFocus`, the control that opened it, which a
 * browser that does not focus a pressed button would otherwise lose.
 */
export function LayoutNameDialog({
  open,
  onOpenChange,
  title,
  initialName,
  onSubmit,
  returnFocus,
  doneFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initialName: string
  onSubmit: (name: string) => Promise<LayoutNameAnswer>
  /** The control that opened the dialog, which focus goes back to. */
  returnFocus: RefObject<HTMLElement | null>
  /** Where focus goes once a save closes the dialog, or `returnFocus` when not given. */
  doneFocus?: RefObject<HTMLElement | null>
}) {
  // Whether this close is a save's, which sends focus to `doneFocus`.
  const closedByDone = useRef(false)
  useEffect(() => {
    if (open) closedByDone.current = false
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="layout-name-dialog"
        finalFocus={() =>
          (closedByDone.current && doneFocus ? doneFocus.current : returnFocus.current) ?? true
        }
      >
        <DialogTitle>{title}</DialogTitle>
        <NameForm
          initialName={initialName}
          onSubmit={onSubmit}
          onDone={() => {
            closedByDone.current = true
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
