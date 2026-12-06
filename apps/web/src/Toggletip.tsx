import { InfoIcon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { CardNote } from './card-notes.ts'

/**
 * A card's note as a toggletip (stillstats#255): an info button named by the note's name, which
 * opens a popover of the note's texts on a press, a tap or Enter, never on a hover, and closes it on
 * Escape, a press outside it or a second press, with focus back on the button. It is the app's
 * Popover, with no motion (ADR 0011). The popup is a dialog named as its button is; it holds
 * nothing to tab to, so it takes focus itself as it opens and a screen reader reads the note.
 */
export function Toggletip({ note: { name, texts } }: { note: CardNote }) {
  return (
    <Popover>
      <PopoverTrigger className="card-info" aria-label={name}>
        <InfoIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="card-info-popup" aria-label={name}>
        {texts.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </PopoverContent>
    </Popover>
  )
}
