import {
  channelNameOf,
  type ListedChannel,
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
import { channelTitleOf } from './channel-picker.ts'
import { phoneControlsBarClass } from './controls-bar.ts'
import { boundsOf } from './custom-range.ts'
import { ListSelect } from './ListSelect.tsx'
import { loadingText } from './loading.ts'
import { LoadingStatus, Placeholder } from './Placeholder.tsx'
import { rpmAdsAndPremiumOnlyOf, usePreferences } from './preferences.ts'
import { dataThroughOf } from './processing.ts'
import { QuietButton } from './QuietButton.tsx'
import { refusalMessageOf } from './refusals.ts'
import { type Navigate, type Route, routeToYearReport } from './route.ts'
import { usePhoneLayout } from './wide-viewport.ts'
import { YearImageButton } from './YearImageButton.tsx'
import { YearMetrics } from './YearMetrics.tsx'
import {
  barsNameOf,
  defaultMetricsOf,
  type YearCard,
  yearCardsOf,
  yearChangedEvent,
  yearHeadOf,
  yearOnViewOf,
  yearReportOpenedEvent,
  yearReportText,
  yearSavedEvent,
} from './year-report.ts'
import { useYearReportChoice } from './year-report-choice.ts'

/** What a read of the report gave, for the channel and the address's year it was sent for. */
type YearReportView = { read: string; channelId: string } & (
  | { kind: 'report'; answer: YearReportAnswer }
  | { kind: 'refused'; message: string }
)

/** How many cards' places the page holds before it knows the channel's metrics: the defaults'. */
const defaultCardCount = 3

/**
 * The **Year report** (stillstats#677): one year of the channel, picked in the Year select, as a card
 * for each metric the channel chose (stillstats#679) with its total, its **Change** from the year
 * before and a bar for each of up to five years. The heading, the line under it and the select
 * follow the pick at once, from the channel's bounds, and the cards all land together, once the
 * report and the choice are both read. The answer holds every metric's totals, so a change of
 * metrics reads nothing. The RPM card and the picture's RPM follow the RPM switch on Settings, the
 * reader's own (stillstats#698). A refused selected year, or a refused read of the choice, shows why
 * in place of the cards, with the select kept to leave it by. The address keeps the year. It hands
 * the answer's bounds to `onBounds`, as the channel's other screens do.
 *
 * The actions beside the heading start with the **Year image**'s, "Share image" (stillstats#688).
 * "Save as PDF" after it opens the browser's print dialog (stillstats#680). That
 * one shows with the cards alone, as there is nothing to print before them, and holds its place while
 * they are read.
 * The print stylesheet (app.css) hides the shell, the controls bar and every button, and shows the
 * lines of `year-print-only`: the channel's name, the last day of the year's data and where the
 * metrics come from.
 *
 * It sends `year_report_opened` once a visit, `year_report_year_changed` for each pick,
 * `year_report_metric_toggled` for each tick and untick, and `year_report_saved` for each press of
 * "Save as PDF".
 */
export function YearReport({
  name,
  channel,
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
  /** The channel on view, or null while it is read. */
  channel: ListedChannel | null
  route: Route
  navigate: Navigate
  bounds: RangeBounds | null
  onBounds: (bounds: RangeBounds) => void
  /** Whether `release_phone_controls` is on (stillstats#570), which App reads. */
  phoneControls: boolean
  onGiveRevenueConsent: () => void
}) {
  const channelId = channel?.id ?? null
  const asked = route.year
  const read = `${channelId} ${asked}`
  const [view, setView] = useState<YearReportView | null>(null)
  // A view of another year or channel is out of date from the first render that asks for this one.
  const landed = view?.read === read ? view : null
  const choice = useYearReportChoice(channelId, read)
  // With no stored choice the defaults hang on whether the channel has revenue, which the channel's
  // last report says, so the Metrics field stays while another of its years is read.
  const answered = view?.kind === 'report' && view.channelId === channelId ? view.answer : null
  const defaults = choice.known && answered ? defaultMetricsOf(answered) : null
  const chosen = choice.metrics ?? defaults
  const refusal = landed?.kind === 'refused' ? landed.message : choice.refusal
  const report = refusal === null && landed?.kind === 'report' && chosen ? landed.answer : null
  const loading = refusal === null && report === null
  // App hands the page its channel once the preferences are read, so no RPM shows with the wrong one.
  const adsAndPremiumOnly = rpmAdsAndPremiumOnlyOf(usePreferences().saved)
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
          const message = refusalMessageOf(body, 'the year report')
          setView({ read, channelId, kind: 'refused', message })
          return
        }
        onBounds(boundsOf(body))
        setView({ read, channelId, kind: 'report', answer: body })
      },
      (message) => setView({ read, channelId, kind: 'refused', message }),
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
          {refusal === null &&
            (chosen ? (
              <YearMetrics chosen={chosen} failure={choice.failure} onChoose={choice.choose} />
            ) : (
              <Placeholder shape="year-field" />
            ))}
          {/* A past year has every day it will ever have. */}
          {known.lastProcessedDay.startsWith(String(year)) && (
            <ProcessedLine lastProcessedDay={known.lastProcessedDay} line={processed} ownLine />
          )}
        </div>
      ) : (
        loading && (
          <div className={cn('controls-bar', phoneBar && phoneControlsBarClass)}>
            <Placeholder shape="year-field" />
            <Placeholder shape="year-field" />
            {phoneBar && <Placeholder shape="year-processed" />}
          </div>
        )
      )}
      {head ? (
        <div className="year-head">
          {channel && <p className="year-print-only">{channelNameOf(channel)}</p>}
          <div className="year-title">
            <h1>
              {head.year}
              {head.through !== null && (
                <>
                  {' '}
                  <span className="year-through">{head.through}</span>
                </>
              )}
            </h1>
            {refusal === null && (
              <div className="year-actions">
                {channel && (
                  <YearImageButton
                    report={report}
                    channel={channelTitleOf(channel)}
                    shown={chosen ?? []}
                    adsAndPremiumOnly={adsAndPremiumOnly}
                  />
                )}
                {report && chosen ? (
                  <QuietButton
                    onClick={() => {
                      track(yearSavedEvent(chosen))
                      window.print()
                    }}
                  >
                    {yearReportText.savePdf}
                  </QuietButton>
                ) : (
                  <YearActionPlace text={yearReportText.savePdf} />
                )}
              </div>
            )}
          </div>
          {refusal === null && <p>{head.compared}</p>}
        </div>
      ) : (
        <h1 className="visually-hidden">{name}</h1>
      )}
      {!head && loading && (
        <div className="year-head">
          <div className="year-title">
            <Placeholder shape="year-heading" />
            <div className="year-actions">
              <YearActionPlace text={yearReportText.shareImage} />
              <YearActionPlace text={yearReportText.savePdf} />
            </div>
          </div>
          <Placeholder shape="year-compared" />
        </div>
      )}
      <LoadingStatus
        text={
          loading
            ? loadingText.channel
            : report && yearChanged && head
              ? `${head.name}. ${head.compared}`
              : null
        }
      />
      {refusal !== null && <p role="alert">{refusal}</p>}
      {loading && (
        <YearCardsPlaceholder
          count={chosen?.length ?? defaultCardCount}
          year={year}
          bounds={known}
        />
      )}
      {report && chosen && (
        <dl className="year-cards">
          {yearCardsOf(report, chosen, undefined, { adsAndPremiumOnly }).map((card) => (
            <MetricCard
              key={card.card.label}
              card={card.card}
              note={card.note}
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
      {report && (
        <div className="year-print-only">
          <p className="note">{dataThroughOf(report.selected.to)}</p>
          <p className="note">{yearReportText.source}</p>
        </div>
      )}
    </section>
  )
}

/** The place of a button beside the year while the report is read, as wide as its `text` makes it. */
function YearActionPlace({ text }: { text: string }) {
  return (
    <span className="button button-quiet placeholder placeholder-year-action" aria-hidden="true">
      {text}
    </span>
  )
}

/**
 * The places of `count` cards while the report is read: each as tall as a card with a bar for each
 * year on view and a line of days under the one the channel started partway through, once the bounds
 * say.
 */
function YearCardsPlaceholder({
  count,
  year,
  bounds,
}: {
  count: number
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
      {Array.from({ length: count }, (_, index) => (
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
