import { SlidersHorizontalIcon, XIcon } from 'lucide-react'
import { type ReactNode, type RefObject, useRef, useState } from 'react'
import { Dialog, DialogClose, DialogSheet, DialogTitle } from '@/components/ui/dialog'

/** What a tab stop can be, for the sheet's first choice. */
const tabbable =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** One options sheet's state: whether it is open, and the button that opens it. */
export interface OptionsSheetState {
  open: boolean
  setOpen: (open: boolean) => void
  button: RefObject<HTMLButtonElement | null>
}

/**
 * The state of a phone's options sheet (stillstats#572), held by the screen that owns its choices,
 * so the sheet stays open, with focus where it was, when a choice inside it moves or remounts its
 * button, as turning the first chart off moves Chart options to the next chart's heading. With
 * `active` false, as from 40rem up, where the sheet and its button are gone, the sheet closes, so a
 * resize back below 40rem never finds it open.
 */
export function useOptionsSheet(active: boolean): OptionsSheetState {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement | null>(null)
  if (!active && open) setOpen(false)
  return { open, setOpen, button }
}

/**
 * The button that opens a phone's options sheet: an icon and `text`, such as "Monthly", under the
 * spoken name `name`, such as "Chart options, Monthly". It can sit anywhere on the screen and move
 * between renders while the sheet stays put.
 */
export function OptionsSheetButton({
  sheet,
  text,
  name,
}: {
  sheet: OptionsSheetState
  text: string
  name: string
}) {
  return (
    <button
      type="button"
      ref={sheet.button}
      className="button button-quiet options-sheet-button"
      aria-label={name}
      aria-haspopup="dialog"
      aria-expanded={sheet.open}
      onClick={() => sheet.setOpen(true)}
    >
      <SlidersHorizontalIcon className="size-4 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </button>
  )
}

/**
 * A phone's options sheet (stillstats#572): a modal sheet from the bottom of the screen, with a
 * title and Close at its top, the choices scrolling under them, and Done at its foot. The date range
 * picker's sheet (stillstats#498) is its precedent, and the video list's Filters and Columns
 * (stillstats#574) reuse it, each with its own `useOptionsSheet` and `OptionsSheetButton`.
 *
 * It is Base UI's modal dialog, so focus moves into it on opening, to the first choice in its body
 * (or `initialFocus`), Tab stays inside it, and Escape, Close and Done close it, giving focus back to
 * the button, wherever the button is by then. The choices inside take effect as they are made, as
 * they do outside the sheet: opening, browsing and closing it change nothing and send nothing. The
 * header and Done stay put while the choices scroll, the sheet is never taller than the screen less
 * 3rem, and its foot clears the device's bottom inset (app.css, `.options-sheet`).
 */
export function OptionsSheet({
  sheet,
  title,
  closeName,
  doneText,
  initialFocus,
  slot,
  children,
}: {
  sheet: OptionsSheetState
  /** The sheet's heading, which names the dialog. */
  title: string
  /** Close's spoken name, such as "Close chart options". */
  closeName: string
  doneText: string
  /** Where focus lands on opening, in place of the first choice in the body. */
  initialFocus?: (() => HTMLElement | boolean | null) | undefined
  /** The sheet's `data-slot`, which names it for the browser walk. */
  slot: string
  children: ReactNode
}) {
  const body = useRef<HTMLDivElement>(null)
  const focusOnOpen = () =>
    initialFocus?.() ?? body.current?.querySelector<HTMLElement>(tabbable) ?? true
  return (
    <Dialog open={sheet.open} onOpenChange={sheet.setOpen}>
      <DialogSheet
        data-slot={slot}
        className="options-sheet"
        initialFocus={focusOnOpen}
        finalFocus={() => sheet.button.current ?? true}
      >
        <div className="options-sheet-header">
          <DialogTitle className="options-sheet-title">{title}</DialogTitle>
          <DialogClose className="options-sheet-close" aria-label={closeName}>
            <XIcon className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>
        <div className="options-sheet-body" ref={body}>
          {children}
        </div>
        <div className="options-sheet-footer">
          <DialogClose className="button options-sheet-done">{doneText}</DialogClose>
        </div>
      </DialogSheet>
    </Dialog>
  )
}
