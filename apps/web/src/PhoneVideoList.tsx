import type { RevenueCurrency, VideoListAnswer, VideoRow } from '@creator-analytics/api-types'
import { ChevronDownIcon } from 'lucide-react'
import { type KeyboardEvent, type RefObject, useId, useLayoutEffect, useRef, useState } from 'react'
import { LaunchSwatch } from './LaunchSwatch.tsx'
import { ListSelect } from './ListSelect.tsx'
import { Placeholder } from './Placeholder.tsx'
import {
  phoneColumnsShownOf,
  phoneRowDisclosureNameOf,
  phoneRowViewOf,
  phoneSortOptionsOf,
  sortByLabel,
} from './phone-video-list.ts'
import type { ColumnSwitches } from './preferences.ts'
import { notProcessedText, partialLabelOf } from './processing.ts'
import { RouteLink } from './RouteLink.tsx'
import { type ListControl, type Navigate, type Route, routeToVideo } from './route.ts'
import { Toggletip } from './Toggletip.tsx'
import {
  type ColumnConditions,
  type ListHeadingNotes,
  listCaptionOf,
  listRevenueCurrencyOf,
  privacyMarkerOf,
  type VideoListShown,
} from './video-list.ts'

/**
 * One expandable phone video row (stillstats#573): the title link with the active sort figure
 * beside it, publish date and impressions underneath, and a disclosure button named by the video's
 * title that expands the remaining figures.
 */
function PhoneVideoRow({
  video,
  route,
  switches,
  columnConditions,
  currency,
  adsAndPremiumOnly = false,
  headingNotes,
  navigate,
  marked,
  onHover,
  launchPosition,
}: {
  video: VideoRow
  route: Route
  switches: ColumnSwitches
  columnConditions: ColumnConditions
  currency: RevenueCurrency | undefined
  adsAndPremiumOnly?: boolean
  headingNotes: ListHeadingNotes
  navigate: Navigate
  marked: string | null
  onHover: (videoId: string | null) => void
  launchPosition: number | undefined
}) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const disclosureRef = useRef<HTMLButtonElement>(null)
  const partial = partialLabelOf(video)
  const marker = privacyMarkerOf(video.privacy)
  const videoRoute = routeToVideo(route, video.id)
  const view = phoneRowViewOf(video, {
    route,
    switches,
    columnConditions,
    currency,
    adsAndPremiumOnly,
    headingNotes,
  })
  const hasRemaining = view.remaining.length > 0

  function collapseOnEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || !expanded) return
    event.preventDefault()
    setExpanded(false)
    disclosureRef.current?.focus()
  }

  return (
    <li
      className={
        video.id === marked ? 'video-list-phone-row video-list-row-marked' : 'video-list-phone-row'
      }
      onPointerEnter={() => onHover(video.id)}
      onPointerLeave={() => onHover(null)}
    >
      <div className="video-list-phone-top">
        <div className="video-list-phone-title-wrap">
          {launchPosition !== undefined && <LaunchSwatch position={launchPosition} />}
          <RouteLink route={videoRoute} navigate={navigate} className="video-list-phone-title">
            {video.title}
          </RouteLink>
          {marker && <span className="video-list-privacy">{marker}</span>}
          {partial && <span className="video-list-partial">{partial}</span>}
        </div>
        <div
          className={
            view.sortFigure.notProcessed
              ? 'video-list-phone-sort-figure video-list-not-processed'
              : view.sortFigure.noData
                ? 'video-list-phone-sort-figure video-list-no-data'
                : 'video-list-phone-sort-figure'
          }
        >
          <span className="visually-hidden">{`${view.sortFigure.label}: `}</span>
          <span>{view.sortFigure.text}</span>
          {view.sortFigure.partial && (
            <span className="video-list-partial">{view.sortFigure.partial}</span>
          )}
        </div>
      </div>
      {(view.published || view.impressions || view.notProcessedUnderTitle || hasRemaining) && (
        <div className="video-list-phone-sub">
          <div className="video-list-phone-meta">
            {view.published && <span>{view.published}</span>}
            {view.impressions && (
              <span>
                {view.impressions.label}{' '}
                <span className="video-list-phone-meta-number">{view.impressions.text}</span>
                {view.impressions.partial && (
                  <span className="video-list-partial">{view.impressions.partial}</span>
                )}
              </span>
            )}
            {view.notProcessedUnderTitle && (
              <span className="video-list-not-processed">{notProcessedText}</span>
            )}
          </div>
          {hasRemaining && (
            <button
              ref={disclosureRef}
              type="button"
              className="video-list-phone-disclosure"
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={phoneRowDisclosureNameOf(video.title)}
              onClick={() => setExpanded((was) => !was)}
              onKeyDown={collapseOnEscape}
            >
              <ChevronDownIcon aria-hidden="true" className="video-list-phone-chevron" />
            </button>
          )}
        </div>
      )}
      {expanded && hasRemaining && (
        <dl id={detailsId} className="video-list-phone-details" onKeyDown={collapseOnEscape}>
          {view.remaining.map((figure) => (
            <div key={figure.label} className="video-list-phone-figure">
              <dt>
                {figure.note ? (
                  <span className="heading-with-info">
                    {figure.label}
                    <Toggletip note={figure.note} />
                  </span>
                ) : (
                  figure.label
                )}
              </dt>
              <dd
                className={
                  figure.notProcessed
                    ? 'video-list-not-processed'
                    : figure.noData
                      ? 'video-list-no-data'
                      : undefined
                }
              >
                {figure.text}
                {figure.partial && <span className="video-list-partial">{figure.partial}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

function PlaceholderPhoneRow() {
  return (
    <li className="video-list-phone-row" aria-hidden="true">
      <div className="video-list-phone-top">
        <div className="video-list-phone-title-wrap">
          <Placeholder shape="line" />
        </div>
        <div className="video-list-phone-sort-figure">
          <Placeholder shape="text" />
        </div>
      </div>
      <div className="video-list-phone-sub">
        <div className="video-list-phone-meta">
          <Placeholder shape="text" />
        </div>
      </div>
    </li>
  )
}

/**
 * The phone video list (stillstats#573): loaded lazily below 40rem when `release_phone_controls` is
 * on so desktop and flag-off screens pay zero initial JavaScript for it.
 */
export function PhoneVideoList({
  answer,
  body,
  route,
  switches,
  columnConditions,
  adsAndPremiumOnly = false,
  headingNotes,
  navigate,
  changeControl,
  markedVideoId,
  onRowHover,
  launchPositions,
  onTableRead,
  sortSelect,
  phoneList,
  restoreSortFocus,
}: {
  answer: VideoListAnswer | null
  body: Extract<VideoListShown['body'], { kind: 'videos' | 'placeholder-rows' }>
  route: Route
  switches: ColumnSwitches
  columnConditions: ColumnConditions
  adsAndPremiumOnly?: boolean
  headingNotes: ListHeadingNotes
  navigate: Navigate
  changeControl: (control: ListControl) => void
  markedVideoId: string | null
  onRowHover: (videoId: string | null) => void
  launchPositions: Map<string, number> | undefined
  onTableRead: () => void
  sortSelect: RefObject<HTMLSelectElement | null>
  phoneList: RefObject<HTMLUListElement | null>
  restoreSortFocus: RefObject<boolean>
}) {
  useLayoutEffect(() => {
    if (!restoreSortFocus.current) return
    restoreSortFocus.current = false
    sortSelect.current?.focus()
  }, [restoreSortFocus, sortSelect])

  return (
    <>
      <ListSelect
        className="video-list-sort"
        label={sortByLabel}
        value={route.sort}
        ref={sortSelect}
        options={phoneSortOptionsOf(
          phoneColumnsShownOf(switches, columnConditions, route.sort),
          route.window,
          route.sort,
          headingNotes,
        )}
        onChange={(sort) => {
          onTableRead()
          changeControl({ sort })
        }}
      />
      {/* Focused by a pager link only, so outside the Tab order. */}
      <ul
        ref={phoneList}
        tabIndex={-1}
        className="video-list-phone-rows"
        aria-label={answer ? listCaptionOf(route.page, answer.pageCount) : undefined}
      >
        {body.kind === 'videos'
          ? body.answer.videos.map((video) => (
              <PhoneVideoRow
                key={video.id}
                video={video}
                route={route}
                switches={switches}
                columnConditions={columnConditions}
                currency={listRevenueCurrencyOf(body.answer)}
                adsAndPremiumOnly={adsAndPremiumOnly}
                headingNotes={headingNotes}
                navigate={navigate}
                marked={markedVideoId}
                onHover={onRowHover}
                launchPosition={launchPositions?.get(video.id)}
              />
            ))
          : Array.from({ length: body.rows }, (_, index) => (
              <PlaceholderPhoneRow
                // biome-ignore lint/suspicious/noArrayIndexKey: the placeholder rows are alike and never reorder.
                key={index}
              />
            ))}
      </ul>
    </>
  )
}
