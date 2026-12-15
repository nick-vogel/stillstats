import {
  type AudienceAnswer,
  type AudienceWindow,
  type ErrorAnswer,
  videoWindows,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import type { Hono } from 'hono'
import { recordActivityDay } from '../activity-days.ts'
import { audienceOf } from '../audience.ts'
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

const audienceWindows = videoWindows.filter(
  (window): window is AudienceWindow =>
    window !== 'lifetime' && !isOneOf(windowsAfterPublish, window),
)

/** GET /api/channels/:channelId/audience. */
export function audienceRoute(
  signedIn: Hono<SignedIn>,
  { database, gateway }: ChannelReading,
  flags: Pick<Flags, 'read'>,
): void {
  const allowedWindows = allowedWindowsOf(audienceWindows, flags.read('release_date_range_picker'))
  signedIn.get('/channels/:channelId/audience', recordActivityDay(database), async (c) => {
    const single = singleQueryOf(c.req.queries(), repeatedChannelQueryRefusals)
    if (!single.ok) return c.json({ error: single.error } satisfies ErrorAnswer, 400)
    const parsed = channelQueryOf(allowedWindows, single.query)
    if (!parsed.ok) return c.json({ error: parsed.error } satisfies ErrorAnswer, 400)
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const userId = c.get('user').id
    const audience = await audienceOf(
      gateway,
      (work) => database.asUser(userId, work),
      channelId,
      parsed.query,
    )
    if (!audience.ok) return answerFailedRead(c, audience)
    return c.json(audience.answer satisfies AudienceAnswer)
  })
}
