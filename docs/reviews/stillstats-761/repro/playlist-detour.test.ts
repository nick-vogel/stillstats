// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
// Limits: saved pages cannot show how often a quick round trip escapes a location report.
// Check a quick return from a playlist in a signed-in browser with a slow flag refresh.
import { expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../../../../apps/extension/src/kept.ts'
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
  studioChanges,
  videoIdsSentIn,
} from '../../../../apps/extension/src/surfaces/testing.ts'
import { youtubeSurfaces } from '../../../../apps/extension/src/surfaces/youtube-surfaces.ts'

test.each(['present', 'absent'])(
  'a new playlist visit waits for release after a missed return, list %s',
  async (list) => {
    vi.useFakeTimers()
    const from = loadYouTubePage('subscriptions')
    const to = '/playlist?list=PLsample00000000000000000000000001'
    history.replaceState(null, '', from)
    const subs = document.querySelector('ytd-browse') as Element
    const playlist = savedYouTubeElement('playlist-signed-in', 'ytd-browse')
    playlist.setAttribute('hidden', '')
    document.body.append(playlist)
    const hosts = () => playlist.querySelectorAll('[data-stillstats-surface="feed"]').length
    let asks = 0
    const { ask, asked } = fakeYouTubeBackground({
      channels: [nick],
      uploads: { [nick.youtubeChannelId]: ['subsfeed001', 'ownplayl001', 'ownplayl003'] },
      morePagePills: () => {
        if (++asks === 1) return true
        return new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), giveUpAfterMs + 500),
        )
      },
    })
    const watch = watchPage({
      document,
      url: () => location.href,
      surfaces: youtubeSurfaces({ ask, origin: '', locale: 'en-US' }),
      report: reportThrough(ask),
    })
    try {
      await vi.advanceTimersByTimeAsync(giveUpAfterMs)
      subs.setAttribute('hidden', '')
      playlist.removeAttribute('hidden')
      history.pushState(null, '', to)
      studioChanges()
      await vi.advanceTimersByTimeAsync(750)
      expect(hosts()).toBe(2)

      // Only visibility changes on the way back. Neither move reaches the location listener.
      playlist.setAttribute('hidden', '')
      subs.removeAttribute('hidden')
      history.replaceState(null, '', from)
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      subs.setAttribute('hidden', '')
      playlist.removeAttribute('hidden')
      if (list === 'absent') playlist.querySelector('ytd-playlist-video-list-renderer')?.remove()
      history.pushState(null, '', to)
      watch.navigated(location.href)
      await vi.advanceTimersByTimeAsync(passEveryMs)
      expect(asks).toBe(2)
      const duringRefresh = hosts()
      await vi.advanceTimersByTimeAsync(giveUpAfterMs + 1_000)
      expect(videoIdsSentIn(asked)).toEqual([])
      expect(hosts()).toBe(0)
      expect(duringRefresh).toBe(0)
      expect(eventsIn(asked).filter((event) => event.name === 'extension_surface_missing')).toEqual(
        [],
      )
    } finally {
      watch.stop()
      vi.useRealTimers()
    }
  },
)
