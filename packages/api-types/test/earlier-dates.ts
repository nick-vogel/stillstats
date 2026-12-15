import type { CustomRange } from '../src/videos.ts'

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
 * The earlier range of the calendar month windows, across a leap day and through 12 December 2026:
 * the rows of stillstats#496's test ("last12months and last24months on the channel summary").
 */
export const monthWindowExamples: readonly MonthWindowExample[] = [
  {
    name: 'Last 12 months through 29 February 2024',
    query: { window: 'last12months' },
    now: '2024-03-04T19:00:00Z',
    lastProcessedDay: '2024-02-29',
    range: { from: '2023-03-01', to: '2024-02-29' },
    days: 366,
    earlier: { from: '2022-02-28', to: '2023-02-28' },
    enGB: '28 February 2022 to 28 February 2023',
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
    earlier: { from: '2022-12-14', to: '2024-12-12' },
    enGB: '14 December 2022 to 12 December 2024',
  },
]
