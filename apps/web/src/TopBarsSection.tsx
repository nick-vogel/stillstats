import { noNumbersText } from './audience.ts'
import { Bar } from './Bar.tsx'
import { sectionNoteOf } from './card-notes.ts'
import { SectionHeading } from './SectionHeading.tsx'
import { numberWithShareOf } from './share.ts'
import type { TopBar } from './top-bars.ts'

/**
 * A section of engaged views bars under its heading, each with its number and share, then each
 * note. With `notesInHeading`, as the Cities and US states sections take it (stillstats#482), the
 * notes are no lines: the heading's info button,
 * "About these numbers", holds them in its toggletip, in their order. With no bar, the heading and
 * the empty state alone, with no button.
 */
export function TopBarsSection({
  heading,
  bars,
  notes,
  notesInHeading = false,
}: {
  heading: string
  bars: TopBar[]
  notes: string[]
  notesInHeading?: boolean
}) {
  const empty = bars.length === 0
  return (
    <section className="video-detail-section">
      <SectionHeading
        heading={heading}
        note={notesInHeading && !empty ? sectionNoteOf(notes) : null}
      />
      {empty ? (
        <p>{noNumbersText}</p>
      ) : (
        <>
          <ul className="bars">
            {bars.map(({ key, name, engagedViews, share, width }) => (
              <li key={key}>
                <span className="bars-name" title={name}>
                  {name}
                </span>
                <span className="bars-number">{numberWithShareOf(engagedViews, share)}</span>
                <Bar width={width} />
              </li>
            ))}
          </ul>
          {!notesInHeading &&
            notes.map((note) => (
              <p key={note} className="note">
                {note}
              </p>
            ))}
        </>
      )}
    </section>
  )
}
