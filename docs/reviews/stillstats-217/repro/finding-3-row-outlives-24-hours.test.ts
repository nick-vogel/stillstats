// Limits: this runs the sweep by hand at the time its schedule would (`cacheSweep`, '0 * * * *' in
// packages/database/src/jobs.ts), so it shows what one hourly run leaves in the table and never
// how late pg-boss starts a run on main-box. Reading the staging table 24 hours after a walk shows
// the real row.
//
// Pre-PR review 1, finding 3. Run from the repository root:
//   ./node_modules/.bin/vitest run --config docs/reviews/stillstats-217/repro/review-1.vitest.config.ts finding-3

import { expect } from 'vitest'
import { channelsOf, connect, signIn, userIdOf } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { readCache } from '../../../../packages/database/src/index.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import { sweepExpiredCache } from '../../../../packages/youtube-gateway/src/index.ts'

const creator = { sub: '3217301', email: 'review-217-kept@example.com', name: 'Review Kept' }
const tenPastNoon = new Date('2026-10-07T19:10:00Z')
const hourMs = 60 * 60 * 1000
const minuteMs = 60 * 1000

test('an uploads list that no read replaces has left the database 24 hours after its read, with the sweep run on the hour', async ({
  web,
  worker,
  clock,
}) => {
  clock.set(tenPastNoon)
  const api = await startApi(web)
  const browser = await signIn(api, creator)
  api.google.pickChannel('UC-review-217-kept')
  api.google.setChannel('UC-review-217-kept', { createdAt: '2020-01-01T00:00:00Z', uploads: [] })
  await connect(browser)
  const { channels } = await channelsOf(browser)
  const channelId = channels[0]?.id
  if (!channelId) throw new Error('expected a connected channel')
  const userId = await userIdOf(web, creator.email)
  await api.gateway.readScoped((work) => web.asUser(userId, work), channelId, 'uploads', {})

  // The last run on the hour inside the 24 hours: 23 hours 50 minutes after the read.
  clock.set(new Date(tenPastNoon.getTime() + 24 * hourMs - 10 * minuteMs))
  await worker.asSystem((tx) => sweepExpiredCache(tx))
  clock.set(new Date(tenPastNoon.getTime() + 24 * hourMs))
  const rows = await web.asUser(userId, (tx) => tx.sql.select().from(readCache))

  expect(
    rows
      .filter((row) => row.channelId === channelId && row.key.startsWith('uploads'))
      .map(({ key, fetchedAt, expiresAt }) => ({ key, fetchedAt, expiresAt })),
  ).toEqual([])
})
