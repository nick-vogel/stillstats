import {
  type RangeBounds,
  type YearReportAnswer,
  yearDaysOf,
  yearsOf,
  yearsOnViewOf,
} from '@creator-analytics/api-types'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { track } from './analytics.ts'
import { latestOnly, readAnswer } from './api.ts'
import { MetricCard } from './Cards.tsx'
import { ProcessedLine } from './ControlsBar.tsx'
import { phoneControlsBarClass } from './controls-bar.ts'
import { boundsOf } from './custom-range.ts'
import { ListSelect } from './ListSelect.tsx'
import { loadingText } from './loading.ts'
import { LoadingStatus, Placeholder } from './Placeholder.tsx'
import { refusalMessageOf } from './refusals.ts'
import { type Navigate, type Route, routeToYearReport } from './route.ts'
import { usePhoneLayout } from './wide-viewport.ts'
import {
  barsNameOf,
  type YearCard,
  yearCardsOf,
  yearChangedEvent,
  yearHeadOf,
  yearOnViewOf,
  yearReportOpenedEvent,
  yearReportText,
} from './year-report.ts'

/** What a read of the report gave, for the channel and the address's year it was sent for. */
type YearReportView = { read: string } & (
  | { kind: 'report'; answer: YearReportAnswer }
  | { kind: 'refused'; message: string }
)

/** How many cards the page shows, whose places it holds while the report is read. */
const cardCount = 3

/**
 * The **Year report** (stillstats#677): one year of the channel, picked in the Year select, as a card
 * for each metric with its total, its **Change** from the year before and a bar for each of up to
 * five years. The heading, the line under it and the select follow the pick at once, from the
 * channel's bounds, and the cards all land together with the one answer. A refused selected year
 * shows why in place of the cards, with the select kept to leave it by. The address keeps the year.
 * It hands the answer's bounds to `onBounds`, as the channel's other screens do. It sends
 * `year_report_opened` once a visit, and `year_report_year_changed` for each pick.
 */
export function YearReport({
  name,
  channelId,
  route,
  navigate,
  bounds,
  onBounds,
  phoneControls,
  onGiveRevenueConsent,
}: {
  /**
   * The page's name, as the sidebar's item reads. App passes it, since an import of the sidebar's
   * text here would move the sidebar and its icons into the shared chunk of the first load.
   */
  name: string
  channelId: string | null
  route: Route
  navigate: Navigate
  bounds: RangeBounds | null
  onBounds: (bounds: RangeBounds) => void
  /** Whether `release_phone_controls` is on (stillstats#570), which App reads. */
  phoneControls: boolean
  onGiveRevenueConsent: () => void
}) {
  const asked = route.year
  const read = `${channelId} ${asked}`
  const [view, setView] = useState<YearReportView | null>(null)
  // A view of another year or channel is out of date from the first render that asks for this one.
  const landed = view?.read === read ? view : null
  const phoneBar = usePhoneLayout(phoneControls)
  const processed = useRef<HTMLDivElement>(null)

  // Whether the year changed since the page opened, from when a landed year is announced.
  const [openedOn] = useState(asked)
  const [yearChanged, setYearChanged] = useState(false)
  if (asked !== openedOn && !yearChanged) setYearChanged(true)

  const opened = useRef(false)
  useEffect(() => {
    if (channelId === null || opened.current) return
    opened.current = true
    track(yearReportOpenedEvent)
  }, [channelId])

  useEffect(() => {
    if (channelId === null) return
    const query = asked === undefined ? '' : `?year=${asked}`
    return latestOnly(
      readAnswer<YearReportAnswer>(`/api/channels/${channelId}/year-report${query}`),
      (body) => {
        if ('refusal' in body || 'error' in body) {
          setView({ read, kind: 'refused', message: refusalMessageOf(body, 'the year report') })
          return
        }
        onBounds(boundsOf(body))
        setView({ read, kind: 'report', answer: body })
      },
      (message) => setView({ read, kind: 'refused', message }),
    )
  }, [channelId, asked, read, onBounds])

  const known = landed?.kind === 'report' ? landed.answer : bounds
  const year = known && yearOnViewOf(asked, known)
  const head = known && year !== null ? yearHeadOf(year, known) : null

  function pick(picked: number, of: RangeBounds) {
    navigate(routeToYearReport(route, picked))
    track(yearChangedEvent(picked, of))
  }

  return (
    <section className="year-report" aria-label={name}>
      {known && year !== null ? (
        <div className={cn('controls-bar', phoneBar && phoneControlsBarClass)}>
          <ListSelect
            label={yearReportText.year}
            className="year-field"
            value={String(year)}
            options={yearsOf(known).map((each) => ({ value: String(each), label: String(each) }))}
            onChange={(picked) => pick(Number(picked), known)}
          />
          {/* A past year has every day it will ever have. */}
          {known.lastProcessedDay.startsWith(String(year)) && (
            <ProcessedLine lastProcessedDay={known.lastProcessedDay} line={processed} ownLine />
          )}
        </div>
      ) : (
        landed === null && (
          <div className={cn('controls-bar', phoneBar && phoneControlsBarClass)}>
            <Placeholder shape="year-field" />
          </div>
        )
      )}
      {head ? (
        <div className="year-head">
          <h1>
            {head.year}
            {head.through !== null && (
              <>
                {' '}
                <span className="year-through">{head.through}</span>
              </>
            )}
          </h1>
          {landed?.kind !== 'refused' && <p>{head.compared}</p>}
        </div>
      ) : (
        <h1 className="visually-hidden">{name}</h1>
      )}
      {!head && landed === null && (
        <div className="year-head">
          <Placeholder shape="year-heading" />
          <Placeholder shape="year-compared" />
        </div>
      )}
      <LoadingStatus
        text={
          landed === null
            ? loadingText.channel
            : landed.kind === 'report' && yearChanged && head
              ? `${head.name}. ${head.compared}`
              : null
        }
      />
      {landed === null ? (
        <YearCardsPlaceholder year={year} bounds={known} />
      ) : landed.kind === 'refused' ? (
        <p role="alert">{landed.message}</p>
      ) : (
        <dl className="year-cards">
          {yearCardsOf(landed.answer).map((card) => (
            <MetricCard
              key={card.card.label}
              card={card.card}
              onGiveRevenueConsent={onGiveRevenueConsent}
            >
              {card.rows.length > 0 && (
                <dd className="year-bars">
                  <YearBars card={card} />
                </dd>
              )}
            </MetricCard>
          ))}
        </dl>
      )}
    </section>
  )
}

/**
 * The places of the cards while the report is read: each as tall as a card with a bar for each year
 * on view and a line of days under the one the channel started partway through, once the bounds say.
 */
function YearCardsPlaceholder({
  year,
  bounds,
}: {
  year: number | null
  bounds: RangeBounds | null
}) {
  const days =
    bounds && year !== null
      ? yearsOnViewOf(year, bounds).map((each) => yearDaysOf(each, year, bounds))
      : []
  const partial = days.filter(({ held, span }) => held < span).length
  const place = days.length > 0 ? { '--years': days.length, '--partial-years': partial } : {}
  return (
    <div className="year-cards" aria-busy="true">
      {Array.from({ length: cardCount }, (_, index) => (
        <Placeholder
          // biome-ignore lint/suspicious/noArrayIndexKey: the places are alike and never reorder.
          key={index}
          shape="year-card"
          style={place as CSSProperties}
        />
      ))}
    </div>
  )
}

/**
 * A card's years as a table: the year, its bar from zero and its exact total, newest first. The bar
 * is a picture of the total, so a screen reader skips it, and hears in the year's own cell that the
 * year is the selected one and how many of its days the channel had. On sight the selected year's
 * bar is solid beside outlined ones, and its text is heavier.
 */
function YearBars({ card: { card, rows, zero } }: { card: YearCard }) {
  return (
    <table className="year-table">
      <caption className="visually-hidden">{barsNameOf(card.label)}</caption>
      <thead className="visually-hidden">
        <tr>
          <th scope="col">{yearReportText.year}</th>
          <td aria-hidden="true" />
          <th scope="col">{card.label}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ year, selected, days, value, bar }) => {
          const notes = [selected ? yearReportText.selectedYear : null, days].filter(Boolean)
          return (
            <tr key={year} className={selected ? 'year-selected' : undefined}>
              <th scope="row">
                {year}
                {notes.length > 0 && (
                  <span className="visually-hidden">{`, ${notes.join(', ')}`}</span>
                )}
              </th>
              <td aria-hidden="true">
                <div className="year-plot">
                  {bar && (
                    <div
                      className="year-bar"
                      style={{ insetInlineStart: `${bar.start}%`, width: `${bar.width}%` }}
                    />
                  )}
                  {zero !== null && (
                    <div className="year-zero" style={{ insetInlineStart: `${zero}%` }} />
                  )}
                </div>
                {days && <span className="year-days">{days}</span>}
              </td>
              <td className="year-value">{value}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
