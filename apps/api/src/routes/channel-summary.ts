import {
  type ChannelSummaryAnswer,
  type ErrorAnswer,
  type ErrorCode,
  type SummaryRequest,
  type SummaryWindow,
  videoWindows,
  visibilities,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import type { Hono } from 'hono'
import { recordActivityDay } from '../activity-days.ts'
import type { ApiDependencies } from '../app.ts'
import { summariseChannel } from '../channel-summary.ts'
import type { Flags } from '../flags.ts'
import { isOneOf } from '../one-of.ts'
import {
  answerFailedRead,
  type ChannelReading,
  channelIdOf,
  refuse,
  type SignedIn,
} from '../signed-in.ts'
import { singleQueryOf } from '../single-query.ts'
import { allowedWindowsOf, channelQueryOf, repeatedChannelQueryRefusals } from '../window-query.ts'

const summaryWindows = videoWindows.filter(
  (window): window is SummaryWindow => !isOneOf(windowsAfterPublish, window),
)

// The summary's own parameter, visibility, is read after the channel-wide ones, so a query with a
// repeat or a bad value of two is refused for the first the checks read. The Audience answer shows
// no uploads, so it does not take it.
const repeatedSummaryRefusals = {
  ...repeatedChannelQueryRefusals,
  visibility: 'invalid_visibility',
} satisfies Record<string, ErrorCode>

/**
 * The summary's request: the channel-wide window, range and format (`channelQueryOf`), then a
 * visibility not among `visibilities` is `invalid_visibility`. Without one, `public`.
 */
function summaryRequestOf(
  query: Partial<Record<keyof typeof repeatedSummaryRefusals, string>>,
  windows: readonly SummaryWindow[],
): { ok: true; request: SummaryRequest } | { ok: false; error: ErrorCode } {
  const parsed = channelQueryOf(windows, query)
  if (!parsed.ok) return parsed
  const { visibility = 'public' } = query
  if (!isOneOf(visibilities, visibility)) return { ok: false, error: 'invalid_visibility' }
  return { ok: true, request: { ...parsed.query, visibility } }
}

/**
 * GET /api/channels/:channelId/summary. It reads the earlier range only with
 * `release_card_comparison` on (stillstats#248). It reads the earlier range's days for the charts'
 * earlier line only with that on and `release_chart_grouping` and `release_chart_toggles` too, since the line draws only in the chart layout of the toggles
 * (stillstats#281), so no flag-off deploy spends a query on a line no one sees. With
 * `release_date_range_picker` on, the earlier range matches the selection (stillstats#533).
 */
export function channelSummaryRoute(
  signedIn: Hono<SignedIn>,
  { database, gateway, reporter }: ChannelReading & Pick<ApiDependencies, 'reporter'>,
  flags: Pick<Flags, 'read'>,
): void {
  const compare = flags.read('release_card_comparison')
  const compareCharts =
    compare && flags.read('release_chart_grouping') && flags.read('release_chart_toggles')
  // With the picker on, the earlier range matches the selection (stillstats#533).
  const matching = flags.read('release_date_range_picker')
  const allowedWindows = allowedWindowsOf(summaryWindows, matching)
  signedIn.get('/channels/:channelId/summary', recordActivityDay(database), async (c) => {
    const single = singleQueryOf(c.req.queries(), repeatedSummaryRefusals)
    if (!single.ok) {
      return c.json({ error: single.error } satisfies ErrorAnswer, 400)
    }
    const parsed = summaryRequestOf(single.query, allowedWindows)
    if (!parsed.ok) return c.json({ error: parsed.error } satisfies ErrorAnswer, 400)
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const userId = c.get('user').id
    const summary = await summariseChannel(
      gateway,
      (work) => database.asUser(userId, work),
      channelId,
      parsed.request,
      { compare, compareCharts, matching, reporter },
    )
    if (!summary.ok) return answerFailedRead(c, summary)
    return c.json(summary.answer satisfies ChannelSummaryAnswer)
  })
}
