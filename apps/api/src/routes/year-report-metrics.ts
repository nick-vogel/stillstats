import {
  type ErrorAnswer,
  type YearReportMetricsAnswer,
  type YearReportMetricsSavedAnswer,
  yearReportChoiceOf,
} from '@creator-analytics/api-types'
import type { Scoped } from '@creator-analytics/database'
import { heldChannelsOf } from '@creator-analytics/entitlements'
import type { Hono } from 'hono'
import type { ApiDependencies } from '../app.ts'
import { channelIdOf, refuse, type SignedIn } from '../signed-in.ts'
import { readYearReportChoice, saveYearReportChoice } from '../year-report-choice.ts'

// Parsed here rather than by c.req.json(), whose error on malformed JSON would reach onError and
// answer 500 where the body is the client's mistake.
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const holdsChannel = async (tx: Scoped<'user'>, channelId: string): Promise<boolean> =>
  (await heldChannelsOf(tx)).some((held) => held.channelId === channelId)

/**
 * GET and PUT /api/channels/:channelId/year-report-metrics: the channel's stored choice of Year
 * report metrics, which any member of the channel reads and writes. A channel with none stored
 * answers `metrics: null`, so a user outside the channel, whose scope reads no row either, is
 * refused before the read rather than told the channel has no choice.
 */
export function yearReportMetricsRoute(
  signedIn: Hono<SignedIn>,
  { database }: Pick<ApiDependencies, 'database'>,
): void {
  signedIn.get('/channels/:channelId/year-report-metrics', async (c) => {
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const answer = await database.asUser(c.get('user').id, async (tx) =>
      (await holdsChannel(tx, channelId))
        ? { metrics: (await readYearReportChoice(tx, channelId)) ?? null }
        : undefined,
    )
    if (!answer) return refuse(c, 'not_connected')
    return c.json(answer satisfies YearReportMetricsAnswer)
  })
  signedIn.put('/channels/:channelId/year-report-metrics', async (c) => {
    const channelId = channelIdOf(c)
    if (!channelId) return refuse(c, 'not_connected')
    const metrics = yearReportChoiceOf(jsonOf(await c.req.text()))
    if (!metrics) return c.json({ error: 'invalid_metric' } satisfies ErrorAnswer, 400)
    const saved = await database.asUser(c.get('user').id, async (tx) => {
      const held = await holdsChannel(tx, channelId)
      if (held) await saveYearReportChoice(tx, channelId, metrics)
      return held
    })
    if (!saved) return refuse(c, 'not_connected')
    return c.json({ metrics } satisfies YearReportMetricsSavedAnswer)
  })
}
