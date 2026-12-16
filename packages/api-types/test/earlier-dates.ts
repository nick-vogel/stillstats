import type { EarlierMatch } from '../src/earlier-range.ts'
import type { CalendarWindow, CustomRange } from '../src/videos.ts'

/**
 * One window's **Earlier range** as both sides give it (stillstats#497): the channel summary query
 * and the last processed day, the earlier range the API reads for it, and the dates the Change
 * switch gives under its name in en-GB. The API's tests hold its earlier read to `earlier`, and the
 * web app's tests hold the switch's description to `enGB`, so the two read one table and the text
 * and the figures cannot drift apart unseen.
 */
export interface EarlierDatesExample {
  /** What the row shows, for the web test's title. */
  name: string
  /** The summary's query, as the address carries it. */
  query: { window: string; from?: string; to?: string }
  lastProcessedDay: string
  earlier: CustomRange
  /** The switch's description in en-GB. */
  enGB: string
}

/**
 * The creation day, in Pacific Time, of the channel the API's tests connect for these rows
 * (`channel` in `apps/api/src/channel-summary.test.ts`, created at 06:00 UTC on 1 March 2019), so no
 * row's earlier range starts before it.
 */
export const earlierDatesCreationDay = '2019-02-28'

/**
 * The earlier range of each window with the data through 4 October 2026: the rows of stillstats#248's
 * test of the channel summary's earlier range ("seam 1: the earlier range of the channel summary").
 */
export const earlierRangeExamples: readonly EarlierDatesExample[] = [
  {
    name: 'Last 7 days through 4 October 2026',
    query: { window: 'last7' },
    lastProcessedDay: '2026-10-04',
    earlier: { from: '2026-09-21', to: '2026-09-27' },
    enGB: '21 to 27 September 2026',
  },
  {
    name: 'Last 28 days through 4 October 2026',
    query: { window: 'last28' },
    lastProcessedDay: '2026-10-04',
    earlier: { from: '2026-08-10', to: '2026-09-06' },
    enGB: '10 August to 6 September 2026',
  },
  {
    name: 'Last 90 days through 4 October 2026',
    query: { window: 'last90' },
    lastProcessedDay: '2026-10-04',
    earlier: { from: '2026-04-08', to: '2026-07-06' },
    enGB: '8 April to 6 July 2026',
  },
  {
    name: 'Last 365 days through 4 October 2026',
    query: { window: 'last365' },
    lastProcessedDay: '2026-10-04',
    earlier: { from: '2024-10-05', to: '2025-10-04' },
    enGB: '5 October 2024 to 4 October 2025',
  },
  {
    name: '10 to 19 September 2026',
    query: { window: 'custom', from: '2026-09-10', to: '2026-09-19' },
    lastProcessedDay: '2026-10-04',
    earlier: { from: '2026-08-31', to: '2026-09-09' },
    enGB: '31 August to 9 September 2026',
  },
]

/** A calendar month window's row, with the time it is read at and the days it resolves to. */
export interface MonthWindowExample extends EarlierDatesExample {
  query: { window: 'last12months' | 'last24months' }
  /** The time the summary is read at, past the last processed day. */
  now: string
  /** The days the window resolves to. */
  range: CustomRange
  /** How many days `range` holds. */
  days: number
}

/**
 * The earlier range of the calendar month windows, across a leap day and through 12 December 2026,
 * the months before the selected start (stillstats#533): the rows of stillstats#496's test
 * ("last12months and last24months on the channel summary").
 */
export const monthWindowExamples: readonly MonthWindowExample[] = [
  {
    name: 'Last 12 months through 29 February 2024',
    query: { window: 'last12months' },
    now: '2024-03-04T19:00:00Z',
    lastProcessedDay: '2024-02-29',
    range: { from: '2023-03-01', to: '2024-02-29' },
    days: 366,
    earlier: { from: '2022-03-01', to: '2023-02-28' },
    enGB: '1 March 2022 to 28 February 2023',
  },
  {
    name: 'Last 24 months through 29 February 2024',
    query: { window: 'last24months' },
    now: '2024-03-04T19:00:00Z',
    lastProcessedDay: '2024-02-29',
    range: { from: '2022-03-01', to: '2024-02-29' },
    days: 731,
    earlier: { from: '2020-02-29', to: '2022-02-28' },
    enGB: '29 February 2020 to 28 February 2022',
  },
  {
    name: 'Last 12 months through 12 December 2026',
    query: { window: 'last12months' },
    now: '2026-12-16T19:00:00Z',
    lastProcessedDay: '2026-12-12',
    range: { from: '2025-12-13', to: '2026-12-12' },
    days: 365,
    earlier: { from: '2024-12-13', to: '2025-12-12' },
    enGB: '13 December 2024 to 12 December 2025',
  },
  {
    name: 'Last 24 months through 12 December 2026',
    query: { window: 'last24months' },
    now: '2026-12-16T19:00:00Z',
    lastProcessedDay: '2026-12-12',
    range: { from: '2024-12-13', to: '2026-12-12' },
    days: 730,
    earlier: { from: '2022-12-13', to: '2024-12-12' },
    enGB: '13 December 2022 to 12 December 2024',
  },
]

/**
 * One row of the research doc's "Which days count" table and its leap-day and short-month cases
 * (`docs/research/filters-and-controls.md`, stillstats#533), with `release_date_range_picker` on:
 * the window and the days it resolves to, the earlier range the API reads for it, how the earlier
 * days match the selected ones (`match`, none for the equal-days rule), and the switch's name and
 * the dates under it in en-GB. The API's tests hold its earlier read to `earlier`, the shared
 * rule's tests hold `earlierRangeOf` to the whole row, and the web app's tests hold the switch to
 * `enGBName` and `enGB`, so the read, the words and the dates are one table's.
 */
export interface MatchingEarlierExample {
  name: string
  /** The summary's query, as the address carries it. */
  query: { window: CalendarWindow | 'custom'; from?: string; to?: string }
  lastProcessedDay: string
  /** The days the query resolves to with `lastProcessedDay`, on a channel older than both. */
  selected: CustomRange
  earlier: CustomRange
  match?: EarlierMatch
  /** The switch's name in en-GB. */
  enGBName: string
  /** The dates under the switch in en-GB. */
  enGB: string
}

function custom(from: string, to: string) {
  return { query: { window: 'custom' as const, from, to }, selected: { from, to } }
}

export const matchingEarlierExamples: readonly MatchingEarlierExample[] = [
  {
    name: '2025',
    ...custom('2025-01-01', '2025-12-31'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2024-01-01', to: '2024-12-31' },
    match: { by: 'year' },
    enGBName: 'Compare to 2024',
    enGB: '1 January to 31 December 2024',
  },
  {
    name: '2024',
    ...custom('2024-01-01', '2024-12-31'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2023-01-01', to: '2023-12-31' },
    match: { by: 'year' },
    enGBName: 'Compare to 2023',
    enGB: '1 January to 31 December 2023',
  },
  {
    name: 'November 2026',
    ...custom('2026-11-01', '2026-11-30'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-10-01', to: '2026-10-31' },
    match: { by: 'month' },
    enGBName: 'Compare to October 2026',
    enGB: '1 to 31 October 2026',
  },
  {
    name: '2026 to date, through 12 December',
    ...custom('2026-01-01', '2026-12-12'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2025-01-01', to: '2025-12-12' },
    match: { by: 'yearToDate' },
    enGBName: 'Compare to 2025 through 12 Dec',
    enGB: '1 January to 12 December 2025',
  },
  {
    name: '1 to 12 December 2026',
    ...custom('2026-12-01', '2026-12-12'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-11-01', to: '2026-11-12' },
    match: { by: 'monthStart' },
    enGBName: 'Compare to November’s first 12 days',
    enGB: '1 to 12 November 2026',
  },
  {
    name: 'Last 7 days',
    query: { window: 'last7' },
    lastProcessedDay: '2026-12-12',
    selected: { from: '2026-12-06', to: '2026-12-12' },
    earlier: { from: '2026-11-29', to: '2026-12-05' },
    enGBName: 'Compare to the previous 7 days',
    enGB: '29 November to 5 December 2026',
  },
  {
    name: 'Last 28 days',
    query: { window: 'last28' },
    lastProcessedDay: '2026-12-12',
    selected: { from: '2026-11-15', to: '2026-12-12' },
    earlier: { from: '2026-10-18', to: '2026-11-14' },
    enGBName: 'Compare to the previous 28 days',
    enGB: '18 October to 14 November 2026',
  },
  {
    name: 'Last 90 days',
    query: { window: 'last90' },
    lastProcessedDay: '2026-12-12',
    selected: { from: '2026-09-14', to: '2026-12-12' },
    earlier: { from: '2026-06-16', to: '2026-09-13' },
    enGBName: 'Compare to the previous 90 days',
    enGB: '16 June to 13 September 2026',
  },
  {
    name: 'Last 365 days, an old link',
    query: { window: 'last365' },
    lastProcessedDay: '2026-12-12',
    selected: { from: '2025-12-13', to: '2026-12-12' },
    earlier: { from: '2024-12-13', to: '2025-12-12' },
    enGBName: 'Compare to the previous 365 days',
    enGB: '13 December 2024 to 12 December 2025',
  },
  {
    name: 'Last 12 months',
    query: { window: 'last12months' },
    lastProcessedDay: '2026-12-12',
    selected: { from: '2025-12-13', to: '2026-12-12' },
    earlier: { from: '2024-12-13', to: '2025-12-12' },
    match: { by: 'months', months: 12 },
    enGBName: 'Compare to the previous 12 months',
    enGB: '13 December 2024 to 12 December 2025',
  },
  {
    name: 'Last 24 months',
    query: { window: 'last24months' },
    lastProcessedDay: '2026-12-12',
    selected: { from: '2024-12-13', to: '2026-12-12' },
    earlier: { from: '2022-12-13', to: '2024-12-12' },
    match: { by: 'months', months: 24 },
    enGBName: 'Compare to the previous 24 months',
    enGB: '13 December 2022 to 12 December 2024',
  },
  {
    name: 'custom, 26 October to 4 November 2026',
    ...custom('2026-10-26', '2026-11-04'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-10-16', to: '2026-10-25' },
    enGBName: 'Compare to the previous 10 days',
    enGB: '16 to 25 October 2026',
  },
  {
    name: 'custom, 8 November 2026',
    ...custom('2026-11-08', '2026-11-08'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-11-07', to: '2026-11-07' },
    enGBName: 'Compare to the previous day',
    enGB: '7 November 2026',
  },
  {
    name: 'custom, 1 December 2026 alone',
    ...custom('2026-12-01', '2026-12-01'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-11-01', to: '2026-11-01' },
    match: { by: 'monthStart' },
    enGBName: 'Compare to November’s first day',
    enGB: '1 November 2026',
  },
  {
    name: 'custom across a month boundary, 15 October to 14 November 2026',
    ...custom('2026-10-15', '2026-11-14'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-09-14', to: '2026-10-14' },
    enGBName: 'Compare to the previous 31 days',
    enGB: '14 September to 14 October 2026',
  },
  {
    name: 'two whole months, October and November 2026',
    ...custom('2026-10-01', '2026-11-30'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2026-08-01', to: '2026-09-30' },
    enGBName: 'Compare to the previous 61 days',
    enGB: '1 August to 30 September 2026',
  },
  {
    name: 'a short February, February 2025',
    ...custom('2025-02-01', '2025-02-28'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2025-01-01', to: '2025-01-31' },
    match: { by: 'month' },
    enGBName: 'Compare to January 2025',
    enGB: '1 to 31 January 2025',
  },
  {
    name: 'March 2025 through the 30th, after a short February',
    ...custom('2025-03-01', '2025-03-30'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2025-02-01', to: '2025-02-28' },
    match: { by: 'monthStart' },
    enGBName: 'Compare to February’s first 28 days',
    enGB: '1 to 28 February 2025',
  },
  {
    name: 'March 2024 through the 30th, after a leap February',
    ...custom('2024-03-01', '2024-03-30'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2024-02-01', to: '2024-02-29' },
    match: { by: 'monthStart' },
    enGBName: 'Compare to February’s first 29 days',
    enGB: '1 to 29 February 2024',
  },
  {
    name: '2024 through 29 February',
    ...custom('2024-01-01', '2024-02-29'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2023-01-01', to: '2023-02-28' },
    match: { by: 'yearToDate' },
    enGBName: 'Compare to 2023 through 28 Feb',
    enGB: '1 January to 28 February 2023',
  },
  {
    name: '2025 through 1 March, a year to date across a leap day',
    ...custom('2025-01-01', '2025-03-01'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2024-01-01', to: '2024-03-01' },
    match: { by: 'yearToDate' },
    enGBName: 'Compare to 2024 through 1 Mar',
    enGB: '1 January to 1 March 2024',
  },
  {
    name: '2026 through 30 November',
    ...custom('2026-01-01', '2026-11-30'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2025-01-01', to: '2025-11-30' },
    match: { by: 'yearToDate' },
    enGBName: 'Compare to 2025 through 30 Nov',
    enGB: '1 January to 30 November 2025',
  },
  {
    name: 'January 2026, a month and not a year to date',
    ...custom('2026-01-01', '2026-01-31'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2025-12-01', to: '2025-12-31' },
    match: { by: 'month' },
    enGBName: 'Compare to December 2025',
    enGB: '1 to 31 December 2025',
  },
  {
    name: '1 to 15 January 2026',
    ...custom('2026-01-01', '2026-01-15'),
    lastProcessedDay: '2026-12-12',
    earlier: { from: '2025-12-01', to: '2025-12-15' },
    match: { by: 'monthStart' },
    enGBName: 'Compare to December’s first 15 days',
    enGB: '1 to 15 December 2025',
  },
  {
    name: 'Last 12 months through 28 February 2025',
    query: { window: 'last12months' },
    lastProcessedDay: '2025-02-28',
    selected: { from: '2024-02-29', to: '2025-02-28' },
    earlier: { from: '2023-03-01', to: '2024-02-28' },
    match: { by: 'months', months: 12 },
    enGBName: 'Compare to the previous 12 months',
    enGB: '1 March 2023 to 28 February 2024',
  },
  {
    name: 'Last 12 months through 29 February 2024',
    query: { window: 'last12months' },
    lastProcessedDay: '2024-02-29',
    selected: { from: '2023-03-01', to: '2024-02-29' },
    earlier: { from: '2022-03-01', to: '2023-02-28' },
    match: { by: 'months', months: 12 },
    enGBName: 'Compare to the previous 12 months',
    enGB: '1 March 2022 to 28 February 2023',
  },
  {
    name: 'Last 24 months through 29 February 2024',
    query: { window: 'last24months' },
    lastProcessedDay: '2024-02-29',
    selected: { from: '2022-03-01', to: '2024-02-29' },
    earlier: { from: '2020-02-29', to: '2022-02-28' },
    match: { by: 'months', months: 24 },
    enGBName: 'Compare to the previous 24 months',
    enGB: '29 February 2020 to 28 February 2022',
  },
]
