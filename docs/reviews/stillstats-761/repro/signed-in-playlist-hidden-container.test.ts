// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { feed } from '../../../../apps/extension/src/surfaces/feed.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import { loadYouTubePage } from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import { fakeYouTubeBackground, nick } from '../../../../apps/extension/src/surfaces/testing.ts'

const ids = ['ownplayl001', 'ownplayl003', 'ownplayl005']

let stop: () => void = () => {}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  stop()
  stop = () => {}
  vi.useRealTimers()
})

test('a hidden yt-section-list-renderer before ytd-playlist-video-list-renderer inside ytd-browse shadows all signed-in playlist rows', async () => {
  const url = loadYouTubePage('playlist-signed-in')
  history.replaceState(null, '', url)
  const browse = document.querySelector('ytd-browse[page-subtype="playlist"]') as Element
  const hiddenContainer = document.createElement('yt-section-list-renderer')
  hiddenContainer.setAttribute('hidden', '')
  browse.prepend(hiddenContainer)

  const { ask } = fakeYouTubeBackground({
    channels: [nick],
    uploads: { [nick.youtubeChannelId]: ids },
    morePagePills: true,
  })
  const watcher = watchPage({
    document,
    url: () => location.href,
    surfaces: [feed({ ask, origin: '', locale: 'en-US', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  stop = watcher.stop
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)

  expect(document.querySelectorAll('[data-stillstats-surface="feed"]')).toHaveLength(3)
})
