import type {
  RevenueCurrency,
  VideoRow,
  VideoSort,
  VideoWindow,
} from '@creator-analytics/api-types'
import { cn } from '@/lib/utils'
import type { ToggletipNote } from './card-notes.ts'
import { historyText } from './history.ts'
import type { Option } from './ListSelect.tsx'
import type { ColumnSwitches } from './preferences.ts'
import { notProcessedText } from './processing.ts'
import { canSortBy, type Route, sortPartsOf } from './route.ts'
import { sortAnnouncementOf } from './tables.ts'
import {
  type Column,
  type ColumnConditions,
  type DetailColumn,
  detailColumns,
  type ListHeadingNotes,
  listHeadingOf,
  metricColumnsOf,
  noDataLabel,
  shownOf,
  sortLabelOf,
} from './video-list.ts'

// Draft for Nick's word for word approval on stillstats#573.
export const sortByLabel = 'Sort by'

// Draft for Nick's word for word approval on stillstats#573.
/** Spoken name of a phone video row's disclosure button, naming the video by title. */
export function phoneRowDisclosureNameOf(title: string): string {
  return `More figures for ${title}`
}

const publishedDetailColumn = detailColumns.find((column) => column.sortKey === 'publishedAt')
const detailColumnSet: ReadonlySet<Column> = new Set(detailColumns)

function isDetailColumn(column: Column): column is DetailColumn {
  return detailColumnSet.has(column)
}

/**
 * The columns the phone list shows for its switches and conditions, honouring the Views switch at
 * narrow widths unless the address actively sorts by views (so a resize across 40rem never loses
 * the active sort).
 */
export function phoneColumnsOf(
  switches: ColumnSwitches,
  columnConditions: ColumnConditions,
  activeSort: VideoSort,
  currency?: RevenueCurrency | undefined,
  adsAndPremiumOnly = false,
): Column[] {
  const all: Column[] = [...detailColumns, ...metricColumnsOf(currency, adsAndPremiumOnly)]
  const activeKey = sortPartsOf(activeSort).key
  return shownOf(all, switches, columnConditions)
    .filter(({ column, narrowOnly }) => !narrowOnly || column.sortKey === activeKey)
    .map(({ column }) => column)
}

/**
 * The "Sort by" options for the phone video list: each visible sortable column in descending then
 * ascending order, using the approved heading and sort-direction wording. When the active sort is
 * valid for the window but its column is not in `shownColumns` yet (for example while loading an
 * address sorted by impressions before the first answer lands), it stays selectable so the select
 * never flashes a different sort.
 */
export function phoneSortOptionsOf(
  shownColumns: readonly Column[],
  window: VideoWindow,
  activeSort: VideoSort,
  headingNotes: ListHeadingNotes = {},
): Option<VideoSort>[] {
  const notes: ListHeadingNotes = { ...headingNotes, otherSources: true }
  const options: Option<VideoSort>[] = []
  for (const column of shownColumns) {
    const { sortKey } = column
    if (!sortKey || !canSortBy(window, sortKey)) continue
    const { label } = listHeadingOf(column, notes)
    const ofDays = sortKey === 'publishedAt'
    options.push(
      { value: `-${sortKey}`, label: sortAnnouncementOf(label, true, ofDays) },
      { value: sortKey, label: sortAnnouncementOf(label, false, ofDays) },
    )
  }
  if (!options.some((option) => option.value === activeSort)) {
    const fallbackLabel = sortLabelOf(window, activeSort)
    if (fallbackLabel) options.push({ value: activeSort, label: fallbackLabel })
  }
  return options
}

/** One figure shown on a phone video row, beside the title or inside its expanded disclosure. */
export interface PhoneRowFigure {
  label: string
  text: string
  partial?: string
  noData?: true
  notProcessed?: true
  note?: ToggletipNote
}

/** The CSS class for a phone row figure cell, applying muted body styling for missing/unprocessed values. */
export function phoneFigureClassOf(
  figure: Pick<PhoneRowFigure, 'notProcessed' | 'noData'>,
  base?: string,
): string | undefined {
  const classes = cn(
    base,
    figure.notProcessed && 'video-list-not-processed',
    !figure.notProcessed && figure.noData && 'video-list-no-data',
  )
  return classes || undefined
}

/** The structured pieces of one phone video row (stillstats#573). */
export interface PhoneRowView {
  /** The active sort figure shown beside the video's title. */
  sortFigure: PhoneRowFigure
  /** Publish date under the title, or null when already shown as the sort figure or empty. */
  published: string | null
  /** Impressions under the title, or null when hidden, missing, unprocessed or the sort figure. */
  impressions: { label: string; text: string; partial?: string } | null
  /** Whether "Not processed yet" shows under the title (sorted by Published on an unprocessed video). */
  notProcessedUnderTitle: boolean
  /** Remaining figures revealed by the row's disclosure, in column order. */
  remaining: PhoneRowFigure[]
}

/** Shared display context passed to `phoneRowViewOf` and `PhoneVideoRow`. */
export interface PhoneRowContext {
  route: Pick<Route, 'sort'>
  switches: ColumnSwitches
  columnConditions?: ColumnConditions
  currency?: RevenueCurrency | undefined
  adsAndPremiumOnly?: boolean
  headingNotes?: ListHeadingNotes
  locale?: string
}

/**
 * Splits a video row into its collapsed phone layout (sort figure beside the title, publish date
 * and impressions under the title without duplicating either) and its expanded remaining figures.
 */
export function phoneRowViewOf(
  video: VideoRow,
  {
    route,
    switches,
    columnConditions = {},
    currency,
    adsAndPremiumOnly = false,
    headingNotes = {},
    locale,
  }: PhoneRowContext,
): PhoneRowView {
  const sortKey = sortPartsOf(route.sort).key
  const allColumns: Column[] = [...detailColumns, ...metricColumnsOf(currency, adsAndPremiumOnly)]
  const shown = phoneColumnsOf(switches, columnConditions, route.sort, currency, adsAndPremiumOnly)

  function figureOf(column: Column, includeNote: boolean): PhoneRowFigure {
    const { label, note } = listHeadingOf(column, headingNotes)
    const noteField = includeNote && note ? { note } : {}
    if (isDetailColumn(column)) {
      const raw = column.textOf(video, locale)
      const missing = column.hasNoData?.(video) || raw === ''
      return {
        label,
        text: raw || noDataLabel,
        ...(missing ? { noData: true as const } : {}),
        ...noteField,
      }
    }
    if (video.awaitingProcessing) {
      return { label, text: notProcessedText, notProcessed: true as const, ...noteField }
    }
    const raw = column.textOf(video, locale)
    const partial = column.partialOf?.(video) ?? undefined
    return {
      label,
      text: raw || noDataLabel,
      ...(partial ? { partial } : {}),
      ...(raw === '' ? { noData: true as const } : {}),
      ...noteField,
    }
  }

  const sortColumn =
    shown.find((column) => column.sortKey === sortKey) ??
    allColumns.find((column) => column.sortKey === sortKey) ??
    publishedDetailColumn
  const sortFigure = sortColumn
    ? figureOf(sortColumn, false)
    : { label: 'Published', text: noDataLabel, noData: true as const }

  const publishedColumn = shown.find((column) => column.sortKey === 'publishedAt')
  const publishedText = publishedColumn ? publishedColumn.textOf(video, locale) : ''
  const published = sortKey !== 'publishedAt' && publishedText !== '' ? publishedText : null

  const impressionsColumn = shown.find((column) => column.sortKey === 'impressions')
  const impressionsRaw =
    !video.awaitingProcessing && impressionsColumn ? impressionsColumn.textOf(video, locale) : ''
  const impressionsPartial = impressionsColumn?.partialOf?.(video) ?? undefined
  const impressions =
    sortKey !== 'impressions' && impressionsRaw !== ''
      ? {
          label: historyText.impressions,
          text: impressionsRaw,
          ...(impressionsPartial ? { partial: impressionsPartial } : {}),
        }
      : null

  const notProcessedUnderTitle = video.awaitingProcessing && sortKey === 'publishedAt'

  const remaining: PhoneRowFigure[] = []
  for (const column of shown) {
    if (column.sortKey === sortKey) continue
    if (column.sortKey === 'publishedAt' && published !== null) continue
    if (column.sortKey === 'impressions' && impressions !== null) continue
    if (video.awaitingProcessing && !isDetailColumn(column)) continue
    remaining.push(figureOf(column, true))
  }

  return { sortFigure, published, impressions, notProcessedUnderTitle, remaining }
}
