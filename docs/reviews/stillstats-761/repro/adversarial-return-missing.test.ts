// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
import type { ListedChannel } from '@creator-analytics/api-types'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../../../../apps/extension/src/kept.ts'
import { feed } from '../../../../apps/extension/src/surfaces/feed.ts'
import { lineClicks } from '../../../../apps/extension/src/surfaces/line-clicks.ts'
import {
  giveUpAfterMs,
  passEveryMs,
  reportThrough,
  watchPage,
} from '../../../../apps/extension/src/surfaces/page-watcher.ts'
import {
  loadYouTubePage,
  type YouTubePage,
} from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import {
  eventsIn,
  fakeYouTubeBackground,
  shownOn,
} from '../../../../apps/extension/src/surfaces/testing.ts'

const channelId = 'UCsampleOwnChannel00001x'
const nick: ListedChannel = {
  id: 'channel-1',
  youtubeChannelId: channelId,
  title: 'Sample Creator',
  handle: '@sample_creator',
  revenueConsentedAt: null,
}

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="feed"]')]

function load(name: YouTubePage, url?: string): string {
  const savedAt = loadYouTubePage(name)
  history.replaceState(null, '', url ?? savedAt)
  return location.href
}

function heldRefresh() {
  let asks = 0
  let answer: ((on: boolean) => void) | undefined
  return {
    morePagePills: () => {
      asks += 1
      if (asks === 1) return true
      return new Promise<boolean>((resolve) => {
        answer = resolve
      })
    },
    async answered(on: boolean) {
      if (!answer) throw new Error('No ask for the flag is out')
      answer(on)
      answer = undefined
      await vi.advanceTimersByTimeAsync(passEveryMs)
    },
    asks: () => asks,
  }
}

let stop: () => void = () => {}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  stop()
  stop = () => {}
  vi.useRealTimers()
})

test.each([
  {
    name: 'playlist' as const,
    ids: ['playlist001', 'playlist010', 'playlist029'],
    grid: 'ytd-browse[page-subtype="playlist"] yt-section-list-renderer',
    leave: () => {
      load('watch')
    },
  },
  {
    name: 'hashtag' as const,
    ids: ['hashtagv002', 'hashtagv011', 'hashtagv029'],
    grid: 'ytd-browse[page-subtype="hashtag-landing-page"] ytd-rich-grid-renderer',
    leave: () => {
      history.pushState(null, '', '/hashtag/sample/shorts')
    },
  },
])(
  'returning to a previously opened $name page after keptMs sends no missing event while refresh is out and answers false',
  async ({ name, ids, grid, leave }) => {
    const startUrl = load(name)
    const flag = heldRefresh()
    const { ask, asked } = fakeYouTubeBackground({
      channels: [nick],
      uploads: { [channelId]: ids },
      morePagePills: flag.morePagePills,
    })
    const watcher = watchPage({
      document,
      url: () => location.href,
      surfaces: [feed({ ask, origin: '', locale: 'en-US', lineClicks: lineClicks(ask) })],
      report: reportThrough(ask),
    })
    stop = watcher.stop
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)
    expect(hosts()).toHaveLength(ids.length)
    expect(eventsIn(asked)).toEqual([shownOn('feed', { fromCache: false })])

    leave()
    watcher.navigated(location.href)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)
    expect(hosts()).toEqual([])

    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

    load(name, startUrl)
    document.querySelector(grid)?.remove()
    watcher.navigated(location.href)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)
    await flag.answered(false)

    expect(flag.asks()).toBe(2)
    expect(eventsIn(asked)).toEqual([shownOn('feed', { fromCache: false })])
  },
)
