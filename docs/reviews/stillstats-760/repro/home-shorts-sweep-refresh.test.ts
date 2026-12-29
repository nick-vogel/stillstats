// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../../../../apps/extension/src/kept.ts'
import type { AskBackground, BackgroundRequest } from '../../../../apps/extension/src/messages.ts'
import { homeFeedIn } from '../../../../apps/extension/src/selectors/feed.ts'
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
  nick,
  studioChanges,
  videoIdsSentIn,
} from '../../../../apps/extension/src/surfaces/testing.ts'

const channelId = 'UCsampleOwnChannel00001x'

let asked: BackgroundRequest[] = []
let stop: () => void = () => {}

function load(name: YouTubePage): void {
  const savedAt = loadYouTubePage(name)
  history.replaceState(null, '', savedAt)
}

function holdUploads() {
  let releases: (() => void)[] = []
  let holding = false
  return {
    through: async (request: BackgroundRequest) => {
      if (request.type !== 'read-uploads' || !holding) return
      await new Promise<void>((resolve) => {
        releases.push(resolve)
      })
    },
    out: () => releases.length,
    hold() {
      holding = true
    },
    release() {
      holding = false
      for (const release of releases) release()
      releases = []
    },
  }
}

function pillsDrawnIn(root: Element): () => Element[] {
  const drawn: Element[] = []
  const observer = new MutationObserver((records) => {
    for (const { addedNodes } of records)
      for (const node of addedNodes)
        if (node instanceof Element && node.matches('[data-stillstats-surface="feed"]'))
          drawn.push(node)
  })
  observer.observe(root, { childList: true, subtree: true })
  return () => {
    for (const record of observer.takeRecords())
      for (const node of record.addedNodes)
        if (node instanceof Element && node.matches('[data-stillstats-surface="feed"]'))
          drawn.push(node)
    return drawn
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  asked = []
})

afterEach(() => {
  expect(videoIdsSentIn(asked)).toEqual([])
  stop()
  vi.useRealTimers()
})

test('a flag that expires and turns off while the home feed uploads read is out draws no Shorts pill and sends no shown event', async () => {
  let on = true
  const held = holdUploads()
  load('subscriptions')
  const bg = fakeYouTubeBackground({
    channels: [nick],
    uploads: { [channelId]: ['subsfeed001', 'homeshrt002', 'homeshrt004'] },
    morePagePills: () => on,
  })
  asked = bg.asked
  const ask = (async (request: BackgroundRequest) => {
    await held.through(request)
    return bg.ask(request)
  }) as AskBackground
  const watcher = watchPage({
    document,
    url: () => location.href,
    surfaces: [feed({ ask, origin: '', locale: 'en-US', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  stop = watcher.stop
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)

  // Flag answered at t=250ms; advance to 750ms before the 30s TTL expires and flip flag off.
  await vi.advanceTimersByTimeAsync(signedInReadKeptMs - giveUpAfterMs - 500)
  on = false

  held.hold()
  load('home-feed-shorts')
  watcher.navigated(location.href)
  await vi.advanceTimersByTimeAsync(passEveryMs)
  expect(asked.filter(({ type }) => type === 'more-page-pills')).toHaveLength(1)
  expect(held.out()).toBe(1)

  // TTL expires while the uploads read is in flight; YouTube mutates the home feed DOM.
  await vi.advanceTimersByTimeAsync(600)
  const drawn = pillsDrawnIn(homeFeedIn(document) as Element)
  studioChanges()
  await vi.advanceTimersByTimeAsync(passEveryMs)

  const asksBeforeRelease = asked.filter(({ type }) => type === 'more-page-pills').length
  held.release()
  await vi.advanceTimersByTimeAsync(passEveryMs)

  expect({
    asksBeforeRelease,
    drawnDuringRead: drawn().length,
    eventsCount: eventsIn(asked).length,
  }).toEqual({
    asksBeforeRelease: 2,
    drawnDuringRead: 0,
    eventsCount: 1,
  })
})
