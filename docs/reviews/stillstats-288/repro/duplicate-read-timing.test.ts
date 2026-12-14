// Adversarial repro for stillstats#288, Issue 2: a cold summary of every format asks Google for the
// day by day series once, and its `Server-Timing` header lists that read twice, each with the
// Google time of the one query. Fails at the branch head. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-288/repro/vitest.config.ts --root . duplicate-read-timing
// Limits: the fake Google server stands in for Google, so this run cannot show the real Analytics
// API's latency or quota accounting. Nick running `pnpm cold-cache-walk` against staging covers
// those.

import { describe, expect } from 'vitest'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import {
  channelOf,
  connectedCreator,
  everyFormatDayQueriesOf,
  noonToday,
  readSummary,
} from './harness.ts'

describe("a request's Server-Timing lists a read once for each query Google answered", () => {
  test('a cold summary of every format lists the daily series once', async ({ web, clock }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, channelOf(['2026-10-04']))

    const summary = await readSummary(browser, channelId, { window: 'last7' })

    expect(summary.status).toBe(200)
    expect(everyFormatDayQueriesOf(api)).toHaveLength(1)
    const listed = summary.serverTiming
      .split(', ')
      .filter((entry) => entry.includes('desc="channelDailySeries miss Google"'))
    expect(listed).toHaveLength(1)
  })
})
