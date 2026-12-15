// Adversarial repro for stillstats#496, Issue 2. Red at d515888a, green once the walk leaves out
// the windows its target refuses. Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-496/repro/vitest.config.ts --root .
// Limits: the walk here reads from the fake Google server on this machine, so it shows each
// request's status, never how long Google or the real Postgres takes.

import { describe, expect } from 'vitest'
import { walk } from '../../../../apps/api/src/cold-cache-walk.ts'
import { channelsOf, connect, signIn } from '../../../../apps/api/test/flows.ts'
import { startApi } from '../../../../apps/api/test/start-api.ts'
import { test } from '../../../../packages/database/test/harness.ts'
import type { FakeUpload } from '../../../../packages/fake-google/src/index.ts'

const creator = { sub: '496002', email: 'walker-496@example.com', name: 'A Walker' }
const uploads: FakeUpload[] = [
  {
    videoId: 'breaker4961',
    title: 'An upload',
    publishedAt: '2026-06-01T15:00:00Z',
    duration: 'PT4M30S',
    metrics: {
      engagedViews: 10,
      views: 20,
      averageViewPercentage: 41,
      subscribersGained: 1,
      estimatedMinutesWatched: 30,
    },
  },
]

describe('the cold cache walk against an API with release_date_range_picker off (stillstats#496, Issue 2)', () => {
  test('no request of the walk is refused with 400', { timeout: 120_000 }, async ({
    web,
    clock,
  }) => {
    clock.set(new Date('2026-10-07T19:00:00Z'))
    const api = await startApi(web, {
      clientSettings: {
        environment: 'production',
        version: null,
        commit: null,
        releasePath: null,
        openPanelClientId: null,
        flags: { release_date_range_picker: false },
      },
    })
    const browser = await signIn(api, creator)
    api.google.pickChannel('UC-walker-496')
    api.google.setChannel('UC-walker-496', { createdAt: '2019-03-01T06:00:00Z', uploads })
    await connect(browser)
    const channelId = (await channelsOf(browser)).channels[0]?.id
    if (!channelId) throw new Error('The creator has no connected channel')

    const file = await walk({
      target: api.origin,
      channelId,
      credentials: { cookie: browser.cookieHeader },
      // The option Issue 2's fix adds. The walk at d515888a ignores it.
      ...({ dateRangePicker: false } as object),
      prepareCache: async () => {},
      log: () => {},
    })

    const refused = file.timings
      .filter(({ pass, status }) => pass === 'cold' && status === 400)
      .map(({ read, window }) => `${read} ${window}`)
    expect(refused).toEqual([])
  })
})
