import {
  type ChannelSummaryAnswer,
  type ErrorAnswer,
  type ErrorCode,
  type SummaryRequest,
  type SummaryWindow,
  summaryUploadsChoices,
  videoWindows,
  visibilities,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import type { Hono } from 'hono'
import { recordActivityDay } from '../activity-days.ts'
import type { ApiDependencies } from '../app.ts'
import { summariseChannel } from '../channel-summary.ts'
import { isOneOf } from '../one-of.ts'
import {
  answerFailedRead,
  type ChannelReading,
  channelIdOf,
  refuse,
  type SignedIn,
} from '../signed-in.ts'
import { singleQueryOf } from '../single-query.ts'
import { channelQueryOf, repeatedChannelQueryRefusals } from '../window-query.ts'

const summaryWindows = videoWindows.filter(
  (window): window is SummaryWindow => !isOneOf(windowsAfterPublish, window),
)

// The summary's own parameters, visibility and uploads, are read after the channel-wide ones, so a
// query with a repeat or a bad value of two is refused for the first the checks read. The Audience
// answer shows no uploads, so it does not take them.
const repeatedSummaryRefusals = {
  ...repeatedChannelQueryRefusals,
  visibility: 'invalid_visibility',
  uploads: 'invalid_uploads',
} satisfies Record<string, ErrorCode>

/**
 * The summary's request: the channel-wide window, range and format (`channelQueryOf`), then a
 * visibility not among `visibilities` is `invalid_visibility`. Without one, `public`. Then an
 * `uploads` not among `summaryUploadsChoices` is `invalid_uploads`. Without one, the answer waits
 * for its uploads.
 */
function summaryRequestOf(
  query: Partial<Record<keyof typeof repeatedSummaryRefusals, string>>,
):
  | { ok: true; request: SummaryRequest; uploadsWhenCached: boolean }
  | { ok: false; error: ErrorCode } {
  const parsed = channelQueryOf(summaryWindows, query)
  if (!parsed.ok) return parsed
  const { visibility = 'public', uploads } = query
  if (!isOneOf(visibilities, visibility)) return { ok: false, error: 'invalid_visibility' }
  if (uploads !== undefined && !isOneOf(summaryUploadsChoices, uploads)) {
    return { ok: false, error: 'invalid_uploads' }
  }
  return {
    ok: true,
    request: { ...parsed.query, visibility },
    uploadsWhenCached: uploads === 'when-cached',
  }
}

/**
 * GET /api/channels/:channelId/summary. It reads the earlier range (stillstats#248) where the
 * user's `compareToEarlierRange` preference is on, matching the selection (stillstats#533), with
 * its every day for the charts' earlier line (stillstats#281).
 */
export function channelSummaryRoute(
  signedIn: Hono<SignedIn>,
  { database, gateway, reporter }: ChannelReading & Pick<ApiDependencies, 'reporter'>,
): void {
  signedIn.get('/channels/:channelId/summary', recordActivityDay(database), async (c) => {
    const single = singleQueryOf(c.req.queries(), repeatedSummaryRefusals)
    if (!single.ok) {
      return c.json({ error: single.error } satisfies ErrorAnswer, 400)
    }
    const parsed = summaryRequestOf(single.query)
    if (!parsed.ok) return c.json({ error: parsed.error } satisfies ErrorAnswer, 400)
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const userId = c.get('user').id
    const summary = await summariseChannel(
      gateway,
      (work) => database.asUser(userId, work),
      channelId,
      parsed.request,
      { reporter, uploadsWhenCached: parsed.uploadsWhenCached },
    )
    if (!summary.ok) return answerFailedRead(c, summary)
    return c.json(summary.answer satisfies ChannelSummaryAnswer)
  })
}
