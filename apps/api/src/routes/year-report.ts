import type {
  ErrorAnswer,
  ErrorCode,
  YearReportAnswer,
  YearReportQuery,
} from '@creator-analytics/api-types'
import type { Hono } from 'hono'
import { recordActivityDay } from '../activity-days.ts'
import type { ApiDependencies } from '../app.ts'
import { type ChannelReading, channelIdOf, refuse, type SignedIn } from '../signed-in.ts'
import { singleQueryOf } from '../single-query.ts'
import { reportYear } from '../year-report.ts'

const queryRefusals = {
  year: 'invalid_query',
} satisfies Record<keyof YearReportQuery, ErrorCode>

/**
 * GET /api/channels/:channelId/year-report. A `year` that is not four digits is refused before any
 * read, and one the channel does not have answers the year the report opens on (`reportYear`).
 */
export function yearReportRoute(
  signedIn: Hono<SignedIn>,
  { database, gateway, reporter }: ChannelReading & Pick<ApiDependencies, 'reporter'>,
): void {
  signedIn.get('/channels/:channelId/year-report', recordActivityDay(database), async (c) => {
    const single = singleQueryOf(c.req.queries(), queryRefusals)
    if (!single.ok) return c.json({ error: single.error } satisfies ErrorAnswer, 400)
    const { year } = single.query
    if (year !== undefined && !/^\d{4}$/.test(year)) {
      return c.json({ error: queryRefusals.year } satisfies ErrorAnswer, 400)
    }
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const userId = c.get('user').id
    const report = await reportYear(
      gateway,
      (work) => database.asUser(userId, work),
      channelId,
      year === undefined ? undefined : Number(year),
      { reporter },
    )
    if (!report.ok) return refuse(c, report.refusal)
    return c.json(report.answer satisfies YearReportAnswer)
  })
}
