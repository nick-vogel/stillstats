import { SlidersHorizontalIcon } from 'lucide-react'
import { type RefObject, useRef, useState } from 'react'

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
 * The button that opens a phone's options sheet: an optional icon and `text`, such as "Monthly", under the
 * spoken name `name`, such as "Chart options, Monthly". It can sit anywhere on the screen and move
 * between renders while the sheet stays put.
 */
export function OptionsSheetButton({
  sheet,
  text,
  name,
  icon = true,
}: {
  sheet: OptionsSheetState
  text: string
  name: string
  icon?: boolean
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
      {icon && <SlidersHorizontalIcon className="size-4 shrink-0" aria-hidden="true" />}
      <span>{text}</span>
    </button>
  )
}
