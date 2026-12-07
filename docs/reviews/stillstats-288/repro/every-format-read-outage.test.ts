// Adversarial repro for stillstats#288, Issue 3: a format's summary whose own reads are all in the
// cache is refused while Google's Analytics API fails, because the every-format daily series, which
// no screen draws yet, left the cache first. Fails at the branch head and passes on the base. Run
// from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-288/repro/vitest.config.ts --root . every-format-read-outage
// Limits: the fake Google server stands in for Google, so this run cannot show how often the real
// Analytics API fails one query, nor its real quota accounting. Nick reading his own channel's
// summary with a format chosen on the deployed product covers those.

import { describe, expect } from 'vitest'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import { channelOf, connectedCreator, readSummary } from './harness.ts'

describe("a format's summary answers from its own cached reads while Google's Analytics API fails", () => {
  test('after every format was read hours before the format, and the reporting day turned', async ({
    web,
    clock,
  }) => {
    // 19:00 on 2026-10-07 in Pacific Time: every format's last 7 days, cached for six hours.
    clock.set(new Date('2026-10-08T02:00:00Z'))
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, channelOf(['2026-10-04']))
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'last7' })
    // 23:00: the Shorts summary caches its own reads, and reads every format's series from the cache.
    clock.set(new Date('2026-10-08T06:00:00Z'))
    const cold = await readSummary(browser, channelId, { window: 'last7', format: 'short' })
    // 00:30 on 2026-10-08: a new reporting day, so the last processed day is read again. It is
    // still 2026-10-04, so the last 7 days keep their range and their cache keys.
    clock.set(new Date('2026-10-08T07:30:00Z'))
    const warm = await readSummary(browser, channelId, { window: 'last7', format: 'short' })
    // 01:30: every format's series left the cache at 01:00, and the Shorts reads stay until 05:00.
    clock.set(new Date('2026-10-08T08:30:00Z'))
    api.google.failAnalytics(500)

    const duringOutage = await readSummary(browser, channelId, { window: 'last7', format: 'short' })

    expect([cold.status, warm.status]).toEqual([200, 200])
    expect(duringOutage.status).toBe(200)
    expect(duringOutage.body.daily).toEqual(warm.body.daily)
  })
})
