// Adversarial repro for stillstats#496, Issue 1, the API's side. Red at d515888a, green once the
// Change switch names the one day the API compares. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-496/repro/vitest.config.ts --root .
// Limits: the fake Google server stands in for Google, so this run cannot show Google's real last
// processed day or what it answers for a channel a few days old. Nick reading a new channel on
// staging covers those.

import { describe, expect } from 'vitest'
import { channelsOf, connect, signIn } from '../../../../apps/api/test/flows.ts'
import { productionWithFlags, startApi } from '../../../../apps/api/test/start-api.ts'
import { changeSwitchNameOf } from '../../../../apps/web/src/card-change.ts'
import { defaultRoute } from '../../../../apps/web/src/route.ts'
import type { ChannelSummaryAnswer } from '../../../../packages/api-types/src/index.ts'
import { test } from '../../../../packages/database/test/harness.ts'

const creator = { sub: '496001', email: 'breaker-496@example.com', name: 'A Breaker' }
const totals = {
  engagedViews: 1200,
  views: 3400,
  estimatedMinutesWatched: 4500,
  subscribersGained: 46,
  averageViewDuration: 212,
}

describe('a channel created after the last processed day (stillstats#496, Issue 1)', () => {
  test.for(['last12months', 'last24months'] as const)(
    'on %s the API compares to one earlier day, and the switch names that day',
    async (window, { web, clock }) => {
      // Noon on 2026-12-16 in Pacific Time. The channel was created on 2026-12-14, two days after
      // the last processed day.
      clock.set(new Date('2026-12-16T19:00:00Z'))
      const api = await startApi(web, {
        clientSettings: productionWithFlags({
          release_card_comparison: true,
          release_date_range_picker: true,
        }),
      })
      const browser = await signIn(api, creator)
      api.google.pickChannel('UC-breaker-496')
      api.google.setChannel('UC-breaker-496', {
        createdAt: '2026-12-14T20:00:00Z',
        uploads: [],
        totals,
      })
      await connect(browser)
      const channelId = (await channelsOf(browser)).channels[0]?.id
      api.google.setLastProcessedDay('2026-12-12')

      const response = await browser.fetch(`/api/channels/${channelId}/summary?window=${window}`)
      const summary = (await response.json()) as ChannelSummaryAnswer

      expect(response.status).toBe(200)
      expect([summary.lastProcessedDay, summary.creationDay]).toEqual(['2026-12-12', '2026-12-14'])
      // The API reads the creation day alone, so the earlier range is the one day before it.
      expect(summary.earlier).toMatchObject({ from: '2026-12-13', to: '2026-12-13' })
      expect(
        changeSwitchNameOf(
          { ...defaultRoute, window },
          { lastProcessedDay: summary.lastProcessedDay, creationDay: summary.creationDay },
          'en-US',
        ),
      ).toBe('Compare to the previous day')
    },
  )
})
