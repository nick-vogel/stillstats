import { XIcon } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { Dialog, DialogClose, DialogSheet, DialogTitle } from '@/components/ui/dialog'
import type { OptionsSheetState } from './OptionsSheetButton.tsx'

/** What a tab stop can be, for the sheet's first choice. */
const tabbable =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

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
