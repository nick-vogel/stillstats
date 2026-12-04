// Limits: this stands in for Google with packages/fake-google, so it counts the Data API requests
// a read sends and never the quota units Google charges for them. An Analytics outage on the
// deployed product, with Nick reading his own channel's summary, shows the real spend.
//
// Pre-PR review 1, finding 2. Run from the repository root:
//   ./node_modules/.bin/vitest run --config docs/reviews/stillstats-217/repro/review-1.vitest.config.ts finding-2

import { expect } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'

const creator = { sub: '3217201', email: 'review-217-gate@example.com', name: 'Review Gate' }
const noonToday = new Date('2026-10-07T19:00:00Z')
const hourMs = 60 * 60 * 1000

test('a failed gate read spends no Data API request on an uploads list past its 6 hours', async ({
  web,
  clock,
}) => {
  clock.set(noonToday)
  const api = await startApi(web)
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-review-217-gate')
  api.google.setChannel('UC-review-217-gate', { createdAt: '2020-01-01T00:00:00Z', uploads: [] })
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('expected a connected channel')
  const userId = await userIdOf(web, creator.email)
  const runScope = <T>(work: Parameters<typeof web.asUser<T>>[1]) => web.asUser(userId, work)
  await api.gateway.readScoped(runScope, channelId, 'uploads', {})

  clock.advance(7 * hourMs)
  api.google.failAnalytics(500)
  const before = api.google.dataApiRequests.length
  const [totals] = await api.gateway.readManyScoped(
    runScope,
    channelId,
    [
      { name: 'channelTotals', request: { startDate: '2026-09-10', endDate: '2026-10-03' } },
      { name: 'uploads', request: {} },
    ] as const,
    { gateMiss: 'channelTotals' },
  )
  await api.gateway.refreshesSettled()

  expect(totals).toEqual({ ok: false, refusal: 'google_failed' })
  expect(api.google.dataApiRequests.length - before).toBe(0)
})
