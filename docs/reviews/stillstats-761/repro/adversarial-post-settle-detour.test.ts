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
  savedVideoIds,
  type YouTubePage,
} from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import {
  eventsIn,
  fakeYouTubeBackground,
  shownOn,
  studioChanges,
} from '../../../../apps/extension/src/surfaces/testing.ts'

const channelId = 'UCsampleOwnChannel00001x'
const nick: ListedChannel = {
  id: 'channel-1',
  youtubeChannelId: channelId,
  title: 'Sample Creator',
  handle: '@sample_creator',
  revenueConsentedAt: null,
}

const onShortsTab = new Set(savedVideoIds('channel-shorts'))
const shelfMine = savedVideoIds('search').filter((id) => onShortsTab.has(id))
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
    detour: 'https://www.youtube.com/playlist?list=PLsample00000000000000000000000002',
  },
  {
    name: 'hashtag' as const,
    ids: ['hashtagv002', 'hashtagv011', 'hashtagv029'],
    detour: 'https://www.youtube.com/hashtag/detour',
  },
  {
    name: 'search' as const,
    ids: shelfMine,
    detour: 'https://www.youtube.com/results?search_query=detour',
  },
])(
  '$name: a detour ahead of WXT after giveUpAfterMs, followed by navigating to the detour URL once the flag expires and turns off, keeps pills and reports shown',
  async ({ name, ids, detour }) => {
    const fromUrl = load(name)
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

    history.pushState(null, '', detour)
    studioChanges()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(hosts()).toHaveLength(ids.length)

    history.replaceState(null, '', fromUrl)
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

    history.pushState(null, '', detour)
    watcher.navigated(location.href)
    await vi.advanceTimersByTimeAsync(passEveryMs)
    const hostsDuringRefresh = hosts().length
    await flag.answered(false)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(hostsDuringRefresh).toBe(0)
    expect(eventsIn(asked)).toEqual([shownOn('feed', { fromCache: false })])
  },
)
