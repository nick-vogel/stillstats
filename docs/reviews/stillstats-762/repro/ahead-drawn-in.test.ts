// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
import type { ListedChannel } from '@creator-analytics/api-types'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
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

const searchList = () =>
  document.querySelector('ytd-search:not([hidden]) ytd-section-list-renderer')
const shelfTiles = () => [...(searchList()?.querySelectorAll('ytm-shorts-lockup-view-model') ?? [])]
const shortId = (tile: Element) =>
  /^\/shorts\/([\w-]{11})/.exec(
    tile.querySelector('a[href^="/shorts/"]')?.getAttribute('href') ?? '',
  )?.[1]
const pillHostsIn = (tile: Element) => [
  ...tile.querySelectorAll('[data-stillstats-surface="feed"]'),
]
const pilledShorts = () =>
  shelfTiles()
    .filter((tile) => pillHostsIn(tile).length > 0)
    .map(shortId)

async function youtubeChanges() {
  studioChanges()
  await vi.advanceTimersByTimeAsync(passEveryMs)
}

let stop: () => void = () => {}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-26T12:00:00Z'))
  const savedUrl = loadYouTubePage('search')
  history.replaceState(null, '', savedUrl)
})

afterEach(() => {
  stop()
  stop = () => {}
  vi.useRealTimers()
})

describe('ahead pass on an unreported URL corrupts feed drawnIn', () => {
  test('a new search during flag refresh inherits drawnIn from an unreported ahead pass, keeps stale Shorts pills, and reports shown after the flag is off', async () => {
    const initialUrl = location.href
    let flagCall = 0
    let resolveRefresh: ((on: boolean) => void) | undefined
    const background = fakeYouTubeBackground({
      channels: [nick],
      uploads: { [channelId]: shelfMine },
      morePagePills: () => {
        flagCall += 1
        if (flagCall === 1) return true
        return new Promise<boolean>((resolve) => {
          resolveRefresh = resolve
        })
      },
    })
    const watcher = watchPage({
      document,
      url: () => location.href,
      surfaces: [
        feed({
          ask: background.ask,
          origin: '',
          locale: 'en-US',
          lineClicks: lineClicks(background.ask),
        }),
      ],
      report: reportThrough(background.ask),
    })
    stop = watcher.stop

    await vi.advanceTimersByTimeAsync(giveUpAfterMs)
    expect(pilledShorts()).toEqual(shelfMine)
    expect(eventsIn(background.asked)).toEqual([shownOn('feed', { fromCache: false })])

    // URL detours to another search and returns before WXT's 1 s poll reports it.
    history.pushState(null, '', '/results?search_query=brief+detour')
    await youtubeChanges()
    history.replaceState(null, '', initialUrl)

    // Tab flag expires; creator starts a new search while the refresh is out and about to answer off.
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
    history.pushState(null, '', '/results?search_query=brand+new+search')
    watcher.navigated(location.href)
    await vi.advanceTimersByTimeAsync(passEveryMs)

    const shortsDuringRefresh = pilledShorts()
    resolveRefresh?.(false)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(shortsDuringRefresh).toEqual([])
    expect(eventsIn(background.asked)).toEqual([shownOn('feed', { fromCache: false })])
  })

  test('the original search page loses its standing Shorts pills during a refresh after an unreported ahead pass', async () => {
    const initialUrl = location.href
    let flagCall = 0
    let resolveRefresh: ((on: boolean) => void) | undefined
    const background = fakeYouTubeBackground({
      channels: [nick],
      uploads: { [channelId]: shelfMine },
      morePagePills: () => {
        flagCall += 1
        if (flagCall === 1) return true
        return new Promise<boolean>((resolve) => {
          resolveRefresh = resolve
        })
      },
    })
    const watcher = watchPage({
      document,
      url: () => location.href,
      surfaces: [
        feed({
          ask: background.ask,
          origin: '',
          locale: 'en-US',
          lineClicks: lineClicks(background.ask),
        }),
      ],
      report: reportThrough(background.ask),
    })
    stop = watcher.stop

    await vi.advanceTimersByTimeAsync(giveUpAfterMs)
    expect(pilledShorts()).toEqual(shelfMine)

    history.pushState(null, '', '/results?search_query=brief+detour')
    await youtubeChanges()
    history.replaceState(null, '', initialUrl)

    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
    await youtubeChanges()

    const shortsDuringRefresh = pilledShorts()
    resolveRefresh?.(true)
    await vi.advanceTimersByTimeAsync(passEveryMs)

    expect(shortsDuringRefresh).toEqual(shelfMine)
  })
})
