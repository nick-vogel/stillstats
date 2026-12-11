import { InfoIcon } from 'lucide-react'
import { useId } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ToggletipNote } from './card-notes.ts'

/**
 * A note as a toggletip, a summary card's (stillstats#255) or the controls bar's on how current the
 * numbers are (stillstats#385): an info button named by the note's name, which opens a popover of
 * the note's texts on a press, a tap or Enter, never on a hover, and closes it on Escape, a press
 * outside it or a second press, with focus back on the button. It is the app's
 * Popover, with no motion (ADR 0011). The popup is a dialog named as its button is and described by
 * its note's paragraphs, in order (stillstats#316); it holds nothing to tab to, so it takes focus
 * itself as it opens, and that description is what a screen reader reads as the note.
 */
export function Toggletip({ note: { name, texts } }: { note: ToggletipNote }) {
  const id = useId()
  const describedBy = texts.map((_, index) => `${id}-${index}`).join(' ')
  return (
    <Popover>
      <PopoverTrigger className="card-info" aria-label={name}>
        <InfoIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        layer="page"
        className="card-info-popup"
        aria-label={name}
        aria-describedby={describedBy}
      >
        {texts.map((text, index) => (
          <p key={text} id={`${id}-${index}`}>
            {text}
          </p>
        ))}
      </PopoverContent>
    </Popover>
  )
}
