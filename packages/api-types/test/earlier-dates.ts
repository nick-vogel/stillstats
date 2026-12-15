import type { CustomRange } from '../src/videos.ts'

/**
 * One window's **Earlier range** as both sides give it (stillstats#497): the channel summary query
 * and the channel's bounds, the earlier range the API reads for it, and the dates the Change
 * switch gives under its name in en-GB. The API's tests hold its earlier read to `earlier`, and the
 * web app's tests hold the switch's description to `enGB`, so the two read one table and the text
 * and the figures cannot drift apart unseen.
 */
export interface EarlierDatesExample {
  /** What the row shows, for the test's title. */
  name: string
  /** The summary's query, as the address carries it. */
  query: { window: string; from?: string; to?: string }
  lastProcessedDay: string
  /** The channel's creation day, in Pacific Time. */
  creationDay: string
  earlier: CustomRange
  /** Whether the earlier range starts before the channel's creation day. */
  tooNew: boolean
  /** The switch's description in en-GB. */
  enGB: string
}

/**
 * The epic's examples (stillstats#493, Decisions, items 1 and 3, and the research's "What November
 * compares to"), with the data through 12 December 2026, and the other windows beside them.
 */
export const earlierDatesExamples: readonly EarlierDatesExample[] = [
  {
    name: 'November 2026',
    query: { window: 'custom', from: '2026-11-01', to: '2026-11-30' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2026-10-02', to: '2026-10-31' },
    tooNew: false,
    enGB: '2 to 31 October 2026',
  },
  {
    name: '1 to 12 December 2026',
    query: { window: 'custom', from: '2026-12-01', to: '2026-12-12' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2026-11-19', to: '2026-11-30' },
    tooNew: false,
    enGB: '19 to 30 November 2026',
  },
  {
    name: '2024',
    query: { window: 'custom', from: '2024-01-01', to: '2024-12-31' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2022-12-31', to: '2023-12-31' },
    tooNew: false,
    enGB: '31 December 2022 to 31 December 2023',
  },
  {
    name: 'one day',
    query: { window: 'custom', from: '2026-12-12', to: '2026-12-12' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2026-12-11', to: '2026-12-11' },
    tooNew: false,
    enGB: '11 December 2026',
  },
  {
    name: 'Last 7 days',
    query: { window: 'last7' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2026-11-29', to: '2026-12-05' },
    tooNew: false,
    enGB: '29 November to 5 December 2026',
  },
  {
    name: 'Last 28 days',
    query: { window: 'last28' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2026-10-18', to: '2026-11-14' },
    tooNew: false,
    enGB: '18 October to 14 November 2026',
  },
  {
    name: 'Last 90 days',
    query: { window: 'last90' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2026-06-16', to: '2026-09-13' },
    tooNew: false,
    enGB: '16 June to 13 September 2026',
  },
  {
    name: 'Last 12 months',
    query: { window: 'last12months' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2024-12-13', to: '2025-12-12' },
    tooNew: false,
    enGB: '13 December 2024 to 12 December 2025',
  },
  {
    name: 'Last 24 months',
    query: { window: 'last24months' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2019-02-28',
    earlier: { from: '2022-12-14', to: '2024-12-12' },
    tooNew: false,
    enGB: '14 December 2022 to 12 December 2024',
  },
  {
    name: 'Last 12 months on a channel created on 3 May 2026',
    query: { window: 'last12months' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2026-05-03',
    earlier: { from: '2025-09-21', to: '2026-05-02' },
    tooNew: true,
    enGB: '21 September 2025 to 2 May 2026',
  },
  {
    name: '1 to 12 December 2026 on a channel created on 25 November 2026',
    query: { window: 'custom', from: '2026-12-01', to: '2026-12-12' },
    lastProcessedDay: '2026-12-12',
    creationDay: '2026-11-25',
    earlier: { from: '2026-11-19', to: '2026-11-30' },
    tooNew: true,
    enGB: '19 to 30 November 2026',
  },
]
