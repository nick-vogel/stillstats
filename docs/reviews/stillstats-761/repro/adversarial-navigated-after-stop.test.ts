// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
import type { ListedChannel } from '@creator-analytics/api-types'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { feed } from '../../../../apps/extension/src/surfaces/feed.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadYouTubePage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { eventsIn, fakeYouTubeBackground } from '../../../../apps/extension/src/surfaces/testing.ts'

const channelId = 'UCsampleOwnChannel00001x'
const nick: ListedChannel = {
  id: 'channel-1',
  youtubeChannelId: channelId,
  title: 'Sample Creator',
  handle: '@sample_creator',
  revenueConsentedAt: null,
}
const playlistIds = ['playlist001', 'playlist010', 'playlist029']
const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="feed"]')]

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

test('calling watchPage.navigated() after stop() still schedules giveUp and draws pills', async () => {
  history.replaceState(null, '', loadYouTubePage('playlist'))
  const { ask, asked } = fakeYouTubeBackground({
    channels: [nick],
    uploads: { [channelId]: playlistIds },
    morePagePills: true,
  })
  const watcher = watchPage({
    document,
    url: () => location.href,
    surfaces: [feed({ ask, origin: '', locale: 'en-US', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
  expect(hosts()).toHaveLength(playlistIds.length)

  watcher.stop()
  expect(hosts()).toEqual([])

  const eventsBefore = eventsIn(asked).length
  history.pushState(
    null,
    '',
    'https://www.youtube.com/playlist?list=PLsample00000000000000000000000002',
  )
  watcher.navigated(location.href)
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)

  expect(hosts()).toEqual([])
  expect(eventsIn(asked)).toHaveLength(eventsBefore)
})
