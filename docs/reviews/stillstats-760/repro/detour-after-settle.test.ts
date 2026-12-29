// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../../../../apps/extension/src/kept.ts'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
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
  savedYouTubeElement,
  type YouTubePage,
} from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import {
  eventsIn,
  fakeYouTubeBackground,
  nick,
  studioChanges,
  videoIdsSentIn,
} from '../../../../apps/extension/src/surfaces/testing.ts'

const channelId = 'UCsampleOwnChannel00001x'

let asked: BackgroundRequest[] = []
let navigated: (to: string) => void = () => {}
let stop: () => void = () => {}

function load(name: YouTubePage): void {
  const savedAt = loadYouTubePage(name)
  history.replaceState(null, '', savedAt)
}

function heldRefresh() {
  let asks = 0
  let answer: ((on: boolean | Error) => void) | undefined
  return {
    asks: () => asks,
    morePagePills: () => {
      asks += 1
      if (asks === 1) return true
      return new Promise<boolean>((resolve, reject) => {
        answer = (on) => (on instanceof Error ? reject(on) : resolve(on))
      })
    },
    async answered(on: boolean | Error) {
      if (!answer) throw new Error('No ask for the flag is out')
      answer(on)
      answer = undefined
      await vi.advanceTimersByTimeAsync(passEveryMs)
    },
  }
}

async function startFeed(
  uploads: Record<string, readonly string[]>,
  morePagePills: Parameters<typeof fakeYouTubeBackground>[0]['morePagePills'],
) {
  const bg = fakeYouTubeBackground({ channels: [nick], uploads, morePagePills })
  asked = bg.asked
  const ask = bg.ask as AskBackground
  const watcher = watchPage({
    document,
    url: () => location.href,
    surfaces: [feed({ ask, origin: '', locale: 'en-US', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  stop = watcher.stop
  navigated = watcher.navigated
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
}

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface="feed"]')]

beforeEach(() => {
  vi.useFakeTimers()
  asked = []
})

afterEach(() => {
  expect(videoIdsSentIn(asked)).toEqual([])
  stop()
  vi.useRealTimers()
})

test('an unreported detour after the page settled leaves stale pills up on a later move while the flag refreshes', async () => {
  const flag = heldRefresh()
  load('subscriptions')
  const historyBrowse = savedYouTubeElement('history', 'ytd-browse[page-subtype="history"]')
  historyBrowse.setAttribute('hidden', '')
  document.body.append(historyBrowse)

  await startFeed(
    { [channelId]: ['subsfeed001', 'historyv001', 'historyv003'] },
    flag.morePagePills,
  )
  const subsBrowse = document.querySelector('ytd-browse[page-subtype="subscriptions"]') as Element

  // Unreported detour to /feed/history after /feed/subscriptions has settled (> 5 s).
  subsBrowse.setAttribute('hidden', '')
  historyBrowse.removeAttribute('hidden')
  history.pushState(null, '', '/feed/history')
  studioChanges()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(hosts()).toHaveLength(2)

  // Return to /feed/subscriptions before WXT's 1 s poll: YouTube toggles `hidden` back.
  historyBrowse.setAttribute('hidden', '')
  subsBrowse.removeAttribute('hidden')
  history.replaceState(null, '', '/feed/subscriptions')
  await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

  // Later, creator moves to /feed/history while the refresh is held.
  subsBrowse.setAttribute('hidden', '')
  historyBrowse.removeAttribute('hidden')
  history.pushState(null, '', '/feed/history')
  navigated(location.href)
  await vi.advanceTimersByTimeAsync(passEveryMs)

  expect(flag.asks()).toBe(2)
  expect(hosts()).toEqual([])
})

test('the same detour after settle emits extension_surface_missing while the refresh is out when the container is absent', async () => {
  const flag = heldRefresh()
  load('subscriptions')
  const historyBrowse = savedYouTubeElement('history', 'ytd-browse[page-subtype="history"]')
  historyBrowse.setAttribute('hidden', '')
  document.body.append(historyBrowse)

  await startFeed({ [channelId]: ['subsfeed001', 'historyv001'] }, flag.morePagePills)
  const subsBrowse = document.querySelector('ytd-browse[page-subtype="subscriptions"]') as Element

  subsBrowse.setAttribute('hidden', '')
  historyBrowse.removeAttribute('hidden')
  history.pushState(null, '', '/feed/history')
  studioChanges()
  await vi.advanceTimersByTimeAsync(1_000)

  historyBrowse.setAttribute('hidden', '')
  subsBrowse.removeAttribute('hidden')
  history.replaceState(null, '', '/feed/subscriptions')
  await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

  subsBrowse.setAttribute('hidden', '')
  historyBrowse.removeAttribute('hidden')
  historyBrowse.querySelector('ytd-section-list-renderer')?.remove()
  history.pushState(null, '', '/feed/history')
  navigated(location.href)
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
  await flag.answered(false)

  expect(eventsIn(asked).filter((e) => e.name === 'extension_surface_missing')).toEqual([])
})
