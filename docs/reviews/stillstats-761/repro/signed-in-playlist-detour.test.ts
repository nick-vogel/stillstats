// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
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
  savedYouTubeElement,
} from '../../../../apps/extension/src/surfaces/saved-pages.ts'
import {
  eventsIn,
  fakeYouTubeBackground,
  nick,
  shownOn,
} from '../../../../apps/extension/src/surfaces/testing.ts'

const ids = ['ownplayl001', 'ownplayl003', 'ownplayl005']
const url2 = 'https://www.youtube.com/playlist?list=PLsample00000000000000000000000002'

let stop: () => void = () => {}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  stop()
  stop = () => {}
  vi.useRealTimers()
})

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

async function setupPostSettleDetour() {
  const url1 = loadYouTubePage('playlist-signed-in')
  history.replaceState(null, '', url1)
  const browse1 = document.querySelector('ytd-browse[page-subtype="playlist"]') as Element
  const flag = heldRefresh()
  const { ask, asked } = fakeYouTubeBackground({
    channels: [nick],
    uploads: { [nick.youtubeChannelId]: ids },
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

  browse1.setAttribute('hidden', '')
  const browse2 = savedYouTubeElement('playlist-signed-in', 'ytd-browse[page-subtype="playlist"]')
  browse1.parentElement?.append(browse2)
  history.pushState(null, '', url2)
  await vi.advanceTimersByTimeAsync(passEveryMs * 2)

  browse2.setAttribute('hidden', '')
  browse1.removeAttribute('hidden')
  history.replaceState(null, '', url1)

  await vi.advanceTimersByTimeAsync(signedInReadKeptMs + 1_000)
  return { asked, browse1, browse2, flag, navigated: watcher.navigated }
}

test('a post-settle detour returned via hidden toggle leaves stale pills on the signed-in playlist during flag refresh', async () => {
  const { asked, browse1, browse2, navigated } = await setupPostSettleDetour()

  browse1.setAttribute('hidden', '')
  browse2.removeAttribute('hidden')
  history.pushState(null, '', url2)
  navigated(url2)
  await vi.advanceTimersByTimeAsync(passEveryMs)

  expect(asked.filter((request) => request.type === 'more-page-pills')).toHaveLength(2)
  expect(browse2.querySelectorAll('[data-stillstats-surface="feed"]')).toHaveLength(0)
})

test('a post-settle detour returned via hidden toggle emits a false extension_surface_missing while flag refresh is pending and then off', async () => {
  const { asked, browse1, browse2, flag, navigated } = await setupPostSettleDetour()

  browse1.setAttribute('hidden', '')
  browse2.removeAttribute('hidden')
  browse2.querySelector('ytd-playlist-video-list-renderer')?.remove()
  history.pushState(null, '', url2)
  navigated(url2)
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
  await flag.answered(false)

  expect(eventsIn(asked)).toEqual([shownOn('feed', { fromCache: false })])
})
