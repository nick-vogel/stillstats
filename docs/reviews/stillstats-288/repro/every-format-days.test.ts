// Adversarial repro for stillstats#288, Issue 1: on Lifetime with a format chosen,
// `everyFormatSubscribers` does not hold the days of `daily` once Google has processed a day
// between two of the summary's reads. Both tests fail at the branch head. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-288/repro/vitest.config.ts --root . every-format-days
// Limits: the fake Google server stands in for Google, so these runs cannot show when the real
// Analytics API starts answering a newly processed day, nor whether it answers it for one format
// and for every format in the same moment. Nick reading his own channel's Lifetime summary with a
// format chosen on the deployed product, across the hour Google publishes a new day, covers those.

import { describe, expect } from 'vitest'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import { channelOf, connectedCreator, daysOf, noonToday, readSummary } from './harness.ts'

describe("with a format chosen, the whole channel's subscribers hold exactly the days of the daily series", () => {
  test('on Lifetime, after every format was read and Google then processed another day', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(
      api,
      channelOf(['2026-10-04', '2026-10-05']),
    )
    // Every format on Lifetime caches the last processed day, 2026-10-04, and every format's series.
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'lifetime' })
    // Google processes 2026-10-05, inside both entries' cache window.
    api.google.setLastProcessedDay('2026-10-05')

    const shorts = await readSummary(browser, channelId, { window: 'lifetime', format: 'short' })

    expect(shorts.status).toBe(200)
    // The Shorts series is read now and runs to 2026-10-05; every format's comes from the cache.
    expect(daysOf(shorts.body.daily)?.at(-1)).toBe('2026-10-05')
    expect(daysOf(shorts.body.everyFormatSubscribers)).toEqual(daysOf(shorts.body.daily))
  })

  test('on Lifetime, after another window was read and Google then processed a day with no Shorts row', async ({
    web,
    clock,
  }) => {
    clock.set(noonToday)
    const api = await startApi(web)
    const { browser, channelId } = await connectedCreator(api, channelOf(['2026-10-04']))
    // The last 7 days cache the last processed day, 2026-10-04, and no Lifetime series.
    api.google.setLastProcessedDay('2026-10-04')
    await readSummary(browser, channelId, { window: 'last7' })
    // Google processes 2026-10-05, a day with no Shorts row.
    api.google.setLastProcessedDay('2026-10-05')

    const shorts = await readSummary(browser, channelId, { window: 'lifetime', format: 'short' })

    expect(shorts.status).toBe(200)
    // The Shorts series ends on the cached last processed day; every format's answers 2026-10-05.
    expect(daysOf(shorts.body.daily)?.at(-1)).toBe('2026-10-04')
    expect(daysOf(shorts.body.everyFormatSubscribers)).toEqual(daysOf(shorts.body.daily))
  })
})
