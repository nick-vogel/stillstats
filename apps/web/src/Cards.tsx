import { ExternalLink } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { track } from './analytics.ts'
import { changeTextAt } from './card-change.ts'
import type { ToggletipNote } from './card-notes.ts'
import type { Card, NoConsentCard } from './cards.ts'
import type { ChartCardChoice } from './metric-charts.ts'
import { QuietButton } from './QuietButton.tsx'
import { getMoreViewsText, type StudioLink } from './studio-links.ts'
import { Toggletip } from './Toggletip.tsx'
import { UploadLinkHelp } from './UploadLinkHelp.tsx'

type ConsentProps = { onGiveRevenueConsent: () => void } | { onGiveRevenueConsent?: undefined }

/**
 * One headline number in its box: the label, the number, and its smaller lines under it. A number
 * too long for its card at full size, such as "UZS 62,193,167.99", shrinks to fit it. A card with a
 * message shows its sentence in place of the number, and its button that opens the revenue consent
 * screen at once. With a `choice`, a card whose chart the days draw toggles it, at every size: with
 * the charts card in the layout (stillstats#290), or on a video's detail screen, which always holds
 * its charts (stillstats#292). Its label is a button
 * stretched over the whole card, pressed when its chart is among the charts shown
 * (`choice.shown`). A smaller line with a chart of its own, the revenue card's RPM line, is a
 * second button raised above the label's, pressed when its chart shows. Either is also
 * `aria-disabled` when its chart is the screen's fallback (`choice.fallback`, stillstats#351), the
 * default shown in place of a choice the screen cannot draw, which a press leaves as it is. Its
 * **Change** line, when it has one, sits right under the number (stillstats#248), as the text that
 * fits on one line at its width in the summary's grid, `columns` (`changeTextAt`, stillstats#277).
 * The card is marked when either of its charts shows. With a `note` (stillstats#255), its head ends
 * in the note's info button, which opens the note as a toggletip; without one it has none. Its `dt`
 * and `dd` sit in a `div`, so it goes inside a `dl`: `Cards`' row, or the channel summary grid's
 * card (stillstats#127). `children`, more `dd`s, end the card, as the Year report's bars do
 * (stillstats#677).
 */
export function MetricCard({
  card: { label, text, change, detail, ratio, message, consentButton, chart, detailChart },
  choice,
  note,
  columns,
  onGiveRevenueConsent,
  children,
}: {
  card: Card
  choice?: ChartCardChoice | undefined
  note?: ToggletipNote | null | undefined
  /** The card's width in the summary's grid, in columns; none outside it. */
  columns?: number | undefined
  children?: ReactNode
} & ConsentProps) {
  const chooses = chart && choice?.charts.includes(chart) ? chart : undefined
  const chosen = chooses !== undefined && choice?.shown.includes(chooses) === true
  const detailChooses =
    detailChart && choice?.charts.includes(detailChart) ? detailChart : undefined
  const detailChosen = detailChooses !== undefined && choice?.shown.includes(detailChooses) === true
  return (
    <div
      className={
        chooses === undefined
          ? 'card'
          : `card card-chooser${chosen || detailChosen ? ' card-chosen' : ''}`
      }
    >
      <dt>
        {chooses === undefined ? (
          note ? (
            // In a span, so the edit-mode head can size the label as an item of its own (app.css).
            <span>{label}</span>
          ) : (
            label
          )
        ) : (
          <button
            type="button"
            className="card-choose"
            aria-pressed={chosen}
            aria-disabled={chooses === choice?.fallback || undefined}
            onClick={() => choice?.choose(chooses)}
          >
            {label}
          </button>
        )}
        {note && <Toggletip note={note} />}
      </dt>
      {message ? (
        <dd className="card-message">{text}</dd>
      ) : (
        // Its length in characters, so the stylesheet shrinks a long amount to the card.
        <dd className="card-number" style={{ '--chars': text.length } as CSSProperties}>
          {text}
        </dd>
      )}
      {change === null && <dd className="card-detail card-change" aria-hidden="true" />}
      {change && (
        // A screen reader reads the change in words, with the earlier range it is against.
        <dd className="card-detail card-change">
          <span aria-hidden="true">{changeTextAt(change, columns)}</span>
          <span className="visually-hidden">{change.spoken}</span>
        </dd>
      )}
      {detail && (
        <dd className="card-detail">
          {detailChooses === undefined ? (
            detail
          ) : (
            <button
              type="button"
              className="card-choose-detail"
              aria-pressed={detailChosen}
              aria-disabled={detailChooses === choice?.fallback || undefined}
              onClick={() => choice?.choose(detailChooses)}
            >
              {detail}
            </button>
          )}
        </dd>
      )}
      {ratio === null && <dd className="card-detail" aria-hidden="true" />}
      {ratio && (
        // A screen reader reads the words, with "times" for the "×" sign or "about" for the "~",
        // which it may not read so.
        <dd className="card-detail">
          <span aria-hidden="true">{ratio.text}</span>
          <span className="visually-hidden">{ratio.spoken}</span>
        </dd>
      )}
      {consentButton && onGiveRevenueConsent && (
        <dd className="card-message">
          <QuietButton onClick={onGiveRevenueConsent}>{consentButton}</QuietButton>
        </dd>
      )}
      {children}
    </div>
  )
}

/** Headline numbers in a row of cards (`MetricCard`), as a video's detail screen shows them. */
export function Cards({
  cards,
  choice,
  onGiveRevenueConsent,
}: { choice?: ChartCardChoice | undefined } & (
  | { cards: Card[]; onGiveRevenueConsent: () => void }
  | { cards: NoConsentCard[]; onGiveRevenueConsent?: undefined }
)) {
  return (
    <dl className="cards">
      {cards.map((card) => (
        <MetricCard
          key={card.label}
          card={card}
          choice={choice}
          onGiveRevenueConsent={onGiveRevenueConsent}
        />
      ))}
    </dl>
  )
}

/**
 * A link out to YouTube as a short card, one line high: the channel summary's "Get more views"
 * (stillstats#123), a card of the summary's grid (stillstats#127). The whole card is the link, which
 * opens YouTube in a new tab with an external link icon after its text; a click sends its event and
 * leaves the rest to the browser. Its "(?)" (stillstats#531) lies over the link, just after the
 * centred text or, on a narrow card, at the card's end, so the card keeps its size.
 */
export function ShortCard({ link }: { link: StudioLink }) {
  return (
    <>
      <a
        className="short-card"
        href={link.href}
        target="_blank"
        rel="noopener"
        aria-label={link.label}
        onClick={() => track(link.event)}
      >
        {link.text}
        <ExternalLink aria-hidden="true" className="short-card-icon" />
      </a>
      <UploadLinkHelp
        layer="page"
        className="absolute! inset-y-0 left-[min(50%+4.5rem,100%-1.5rem)] my-auto!"
      />
    </>
  )
}

/**
 * The short card's place while the summary is read: the card's own classes, text and icon, hidden in
 * the fill, so it wraps to the lines the landed card does at every width (stillstats#331).
 */
export function ShortCardPlace() {
  return (
    <div className="placeholder placeholder-short-card short-card" aria-hidden="true">
      {getMoreViewsText}
      <ExternalLink className="short-card-icon" />
    </div>
  )
}
