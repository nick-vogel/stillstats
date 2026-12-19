import type { VideoListAnswer, VideoRow, VideoSort } from '@creator-analytics/api-types'
import { ChevronDownIcon } from 'lucide-react'
import { type KeyboardEvent, type RefObject, useId, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { LaunchSwatch } from './LaunchSwatch.tsx'
import { ListSelect } from './ListSelect.tsx'
import { Placeholder } from './Placeholder.tsx'
import {
  type PhoneRowContext,
  phoneColumnsOf,
  phoneFigureClassOf,
  phoneListNotesOf,
  phoneRowDisclosureNameOf,
  phoneRowViewOf,
  phoneSortOptionsOf,
  sortByLabel,
} from './phone-video-list.ts'
import { notProcessedText, partialLabelOf } from './processing.ts'
import { RouteLink } from './RouteLink.tsx'
import { type Navigate, type Route, routeToVideo } from './route.ts'
import { Toggletip } from './Toggletip.tsx'
import {
  listCaptionOf,
  listRevenueCurrencyOf,
  privacyMarkerOf,
  type VideoListShown,
} from './video-list.ts'

/**
 * One expandable phone video row (stillstats#573): the whole collapsed summary opens the video via
 * a stretched link on the title (`card-is-one-link.md`), while the disclosure button sits above it
 * and expands the remaining figures.
 */
function PhoneVideoRow({
  video,
  route,
  context,
  navigate,
  marked,
  onHover,
  launchPosition,
}: {
  video: VideoRow
  route: Route
  context: Omit<PhoneRowContext, 'route'>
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
  const view = phoneRowViewOf(video, { route, ...context })
  const hasRemaining = view.remaining.length > 0

  function collapseOnEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || !expanded) return
    event.preventDefault()
    setExpanded(false)
    disclosureRef.current?.focus()
  }

  return (
    <li
      className={cn('video-list-phone-row', video.id === marked && 'video-list-row-marked')}
      onPointerEnter={() => onHover(video.id)}
      onPointerLeave={() => onHover(null)}
    >
      <div className="video-list-phone-summary">
        <div className="video-list-phone-top">
          <div className="video-list-phone-title-wrap">
            {launchPosition !== undefined && <LaunchSwatch position={launchPosition} />}
            <RouteLink route={videoRoute} navigate={navigate} className="video-list-phone-title">
              {video.title}
            </RouteLink>
            {marker && <span className="video-list-privacy">{marker}</span>}
            {partial && <span className="video-list-partial">{partial}</span>}
          </div>
          <div className={phoneFigureClassOf(view.sortFigure, 'video-list-phone-sort-figure')}>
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
                aria-controls={expanded ? detailsId : undefined}
                aria-label={phoneRowDisclosureNameOf(video.title)}
                onClick={() => setExpanded((was) => !was)}
                onKeyDown={collapseOnEscape}
              >
                <ChevronDownIcon aria-hidden="true" className="video-list-phone-chevron" />
              </button>
            )}
          </div>
        )}
      </div>
      {expanded && hasRemaining && (
        <dl id={detailsId} className="video-list-phone-details" onKeyDown={collapseOnEscape}>
          {view.remaining.map((figure) => (
            <div key={figure.label} className="video-list-phone-figure">
              <dt>{figure.label}</dt>
              <dd className={phoneFigureClassOf(figure)}>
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
  context,
  navigate,
  onSort,
  markedVideoId,
  onRowHover,
  launchPositions,
  sortSelect,
  phoneList,
  restoreSortFocus,
}: {
  answer: VideoListAnswer | null
  body: Extract<VideoListShown['body'], { kind: 'videos' | 'placeholder-rows' }>
  route: Route
  context: Omit<PhoneRowContext, 'route' | 'currency'>
  navigate: Navigate
  onSort: (sort: VideoSort) => void
  markedVideoId: string | null
  onRowHover: (videoId: string | null) => void
  launchPositions: Map<string, number> | undefined
  sortSelect: RefObject<HTMLSelectElement | null>
  phoneList: RefObject<HTMLUListElement | null>
  restoreSortFocus: RefObject<boolean>
}) {
  useLayoutEffect(() => {
    if (!restoreSortFocus.current) return
    restoreSortFocus.current = false
    sortSelect.current?.focus()
  }, [restoreSortFocus, sortSelect])

  const shownColumns = phoneColumnsOf(context.switches, context.columnConditions ?? {}, route.sort)
  const listNotes = phoneListNotesOf(shownColumns, context.headingNotes)
  const rowContext = {
    ...context,
    currency: body.kind === 'videos' ? listRevenueCurrencyOf(body.answer) : undefined,
  }

  return (
    <>
      <div className="video-list-phone-toolbar">
        <ListSelect
          className="video-list-sort"
          label={sortByLabel}
          value={route.sort}
          ref={sortSelect}
          options={phoneSortOptionsOf(shownColumns, route.window, route.sort, context.headingNotes)}
          onChange={onSort}
        />
        {listNotes.length > 0 && (
          <div className="video-list-phone-notes">
            {listNotes.map((note) => (
              <Toggletip key={note.name} note={note} />
            ))}
          </div>
        )}
      </div>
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
                context={rowContext}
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
