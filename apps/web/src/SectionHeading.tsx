import type { ToggletipNote } from './card-notes.ts'
import { Toggletip } from './Toggletip.tsx'

/**
 * A section's heading, a chart's or an Audience section's, and with a `note` its info button after
 * it (stillstats#482), as a column heading holds one (stillstats#383). The button follows the
 * heading as its sibling, not inside it, so the heading's accessible name stays its text. The pair
 * keeps the heading's line (app.css, `.section-heading-with-info`), so the heading's row stays as
 * tall as the heading alone. Without a note, the heading alone.
 */
export function SectionHeading({
  heading,
  note = null,
}: {
  heading: string
  note?: ToggletipNote | null | undefined
}) {
  if (!note) return <h2>{heading}</h2>
  return (
    <div className="heading-with-info section-heading-with-info">
      <h2>{heading}</h2>
      <Toggletip note={note} />
    </div>
  )
}
